package me.adnanalnashef.vima.preview;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;

// One wakeup for the next batch. Only opaque tokens leave the app in intents.
public final class PlanAlerts extends BroadcastReceiver {
    static final String CHANNEL = "vima.sessions";
    private static final String FIRE = "vima.DUE";
    private static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("alerts", Context.MODE_PRIVATE);
    }
    static void channel(Context c, boolean ar) {
        NotificationChannel ch = new NotificationChannel(CHANNEL, ar?"مواعيد الخطوات":"Scheduled steps",
                NotificationManager.IMPORTANCE_DEFAULT);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
    }
    static final String ALARMS = "vima.alarms";
    static String alarmStatus(Context c, boolean ar) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=nm.getNotificationChannel(ALARMS);
        if(ch==null){
            ch=new NotificationChannel(ALARMS,ar?"منبّهات المواعيد":"Appointment alarms",
                    NotificationManager.IMPORTANCE_HIGH);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            ch.setSound(android.provider.Settings.System.DEFAULT_ALARM_ALERT_URI,
                    new android.media.AudioAttributes.Builder()
                        .setUsage(android.media.AudioAttributes.USAGE_ALARM)
                        .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            nm.createNotificationChannel(ch);
            ch=nm.getNotificationChannel(ALARMS);
        }
        if(ch==null || ch.getImportance()==NotificationManager.IMPORTANCE_NONE)return "blocked";
        if(ch.getImportance()<NotificationManager.IMPORTANCE_DEFAULT || ch.getSound()==null ||
                c.getSystemService(android.media.AudioManager.class).getStreamVolume(android.media.AudioManager.STREAM_ALARM)==0)
            return "muted";
        return "ready";
    }

    static String status(Context c) {
        if (!prefs(c).getBoolean("enabled",false)) return "off";
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        return nm.areNotificationsEnabled()?"on":"blocked";
    }
    static boolean regularEnabled(Context c) {
        NotificationChannel ch=c.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL);
        return ch!=null && ch.getImportance()!=NotificationManager.IMPORTANCE_NONE;
    }
    private static PendingIntent alarm(Context c) {
        return PendingIntent.getBroadcast(c,0,new Intent(c,PlanAlerts.class).setAction(FIRE),FLAGS);
    }
    static boolean exact(Context c) {
        return android.os.Build.VERSION.SDK_INT < 31 ||
                c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    private static void arm(Context c, JSONObject plan) throws JSONException {
        AlarmManager am=c.getSystemService(AlarmManager.class);
        long next=Long.MAX_VALUE;
        JSONArray items=plan.getJSONArray("items");
        for(int i=0;i<items.length();i++){
            JSONObject item=items.getJSONObject(i);
            if(!item.has("shown")) next=Math.min(next,item.getLong("at"));
        }
        PendingIntent pending=alarm(c);
        if(next==Long.MAX_VALUE) {
            am.cancel(pending);
            return;
        }
        if(exact(c)) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,pending);
                return;
            } catch(SecurityException revoked) {
                // Access can change between the check and the scheduling call.
            }
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,pending);
    }
    static synchronized void clear(Context c) {
        c.getSystemService(AlarmManager.class).cancel(alarm(c));
        c.getSystemService(NotificationManager.class).cancelAll();
        prefs(c).edit().remove("plan").commit();
    }
    static synchronized boolean sync(Context c,String payload) {
        try {
            SharedPreferences p=prefs(c);
            if(!"on".equals(status(c))) {clear(c);return false;}
            if(!"[]".equals(p.getString("events","[]"))) return false;
            JSONObject plan=new JSONObject(payload);
            JSONArray items=plan.getJSONArray("items");
            JSONObject old=new JSONObject(p.getString("plan","{\"items\":[]}"));
            JSONArray prior=old.getJSONArray("items");
            java.util.Map<String,JSONObject> byKey=new java.util.HashMap<>();
            for(int i=0;i<prior.length();i++){
                JSONObject item=prior.getJSONObject(i);
                byKey.put(item.getString("key"),item);
            }
            NotificationManager nm=c.getSystemService(NotificationManager.class);
            long now=System.currentTimeMillis();
            for(int i=0;i<items.length();i++){
                JSONObject item=items.getJSONObject(i);
                JSONObject before=byKey.get(item.getString("key"));
                if(before!=null && before.getLong("at")==item.getLong("at") &&
                        before.optBoolean("alarm")==item.optBoolean("alarm") &&
                        before.getBoolean("hidden")==item.getBoolean("hidden") &&
                        before.optString("title").equals(item.optString("title")) &&
                        before.optString("body").equals(item.optString("body"))){
                    byKey.remove(item.getString("key"));
                    item.put("token",before.getString("token"));
                    if(before.has("shown")) item.put("shown",true);
                }else{
                    item.put("token",UUID.randomUUID().toString());
                    // Enabling notifications should not replay old appointments.
                    if(item.getLong("at")<now-60000) item.put("shown",true);
                }
            }
            for(JSONObject removed:byKey.values()) nm.cancel(removed.getString("token"),1);
            if(!p.edit().putString("plan",plan.toString()).commit())return false;
            arm(c,plan);
            return true;
        }catch(JSONException | RuntimeException e){clear(c);return false;}
    }
    private static PendingIntent action(Context c,String token,String name) {
        boolean open="open".equals(name);
        boolean button="done".equals(name)||"later".equals(name);
        Class<?> target=open?MainActivity.class:button?AlertAction.class:PlanAlerts.class;
        Intent intent=new Intent(c,target).setAction(name)
                .setData(new Uri.Builder().scheme("vima").authority("session").appendPath(token).build());
        if(button) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_NO_ANIMATION);
            return PendingIntent.getActivity(c,0,intent,FLAGS);
        }
        if(open) {
            intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            return PendingIntent.getActivity(c,0,intent,FLAGS);
        }
        return PendingIntent.getBroadcast(c,0,intent,FLAGS);
    }
    private static void post(Context c,JSONObject item,boolean ar) throws JSONException {
        String token=item.getString("token");
        boolean hidden=item.getBoolean("hidden");
        PendingIntent open=action(c,token,"open");
        boolean alarm=item.optBoolean("alarm") && !"blocked".equals(alarmStatus(c,ar));
        if(!alarm && !regularEnabled(c))return;
        Notification.Builder b=new Notification.Builder(c,alarm?ALARMS:CHANNEL)
                .setSmallIcon(c.getResources().getIdentifier("alert","drawable",c.getPackageName()))
                .setCategory(alarm?Notification.CATEGORY_ALARM:Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setOnlyAlertOnce(true).setAutoCancel(true)
                .setContentIntent(open).setDeleteIntent(action(c,token,"dismiss"))
                .setContentTitle(hidden?(ar?"تذكير خاص":"Private reminder"):item.getString("title"))
                .setContentText(hidden?(ar?"افتح VIMA لمراجعة الخطوة":"Open VIMA to review the step"):item.getString("body"));
        if(!hidden)b.addAction(new Notification.Action.Builder(null,ar?"أنجزت":"Done",action(c,token,"done")).build());
        b.addAction(new Notification.Action.Builder(null,ar?"ذكّرني لاحقًا":"Remind me later",action(c,token,"later")).build());
        b.addAction(new Notification.Action.Builder(null,ar?"فتح الخطوة":"Open step",open).build());
        c.getSystemService(NotificationManager.class).notify(token,1,b.build());
    }
    static synchronized String handle(Context c,Intent intent) {
        String feedback=null;
        String consumed=null;
        try {
            SharedPreferences p=prefs(c);
            if(!"on".equals(status(c))) {clear(c);return null;}
            String name=intent.getAction();
            JSONObject plan=new JSONObject(p.getString("plan","{\"items\":[]}"));
            JSONArray items=plan.getJSONArray("items");
            JSONArray events=new JSONArray(p.getString("events","[]"));
            long now=System.currentTimeMillis();
            for(int i=0;i<items.length();i++){
                JSONObject item=items.getJSONObject(i);
                String token=item.getString("token");
                if(FIRE.equals(name)){
                    if(!item.has("shown") && item.getLong("at")<=now){
                        post(c,item,plan.getBoolean("ar"));
                        item.put("shown",true);
                    }
                }else if(intent.getData()!=null && token.equals(intent.getData().getLastPathSegment()) && item.has("shown")){
                    if(!("open".equals(name)||"later".equals(name)||"dismiss".equals(name)||
                         ("done".equals(name)&&!item.getBoolean("hidden"))))return null;
                    JSONObject event=new JSONObject().put("key",item.getString("key")).put("type",name)
                            .put("when",now).put("hidden",item.getBoolean("hidden")).put("token",token);
                    events.put(event);
                    consumed=token;
                    boolean ar=plan.getBoolean("ar");
                    if("later".equals(name)) feedback=ar?"سنذكّرك بعد ١٥ دقيقة":"Snoozed for 15 minutes";
                    if("done".equals(name)) feedback=ar?"تم تسجيل الإنجاز":"Completion recorded";

                    item.put("token",UUID.randomUUID().toString());
                    if("later".equals(name)){
                        item.remove("shown");
                        item.put("at",now+900000L);
                    }
                    break;
                }
            }
            if(p.edit().putString("plan",plan.toString()).putString("events",events.toString()).commit()){
                if(consumed!=null)
                    c.getSystemService(NotificationManager.class).cancel(consumed,1);
                arm(c,plan);
                if(events.length()>0) MainActivity.signalAlerts();
                return feedback;
            }
        }catch(JSONException | RuntimeException e){clear(c);}
        return null;
    }
    static synchronized void ack(Context c,String token){
        try {
            SharedPreferences p=prefs(c);
            JSONArray events=new JSONArray(p.getString("events","[]"));
            if(events.length()>0 && token.equals(events.getJSONObject(0).getString("token"))){
                events.remove(0);
                p.edit().putString("events",events.toString()).commit();
            }
        }catch(JSONException ignored){}
    }
    @Override public void onReceive(Context c,Intent intent){
        String action=intent.getAction();
        if(Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
                AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action)){
            // Re-evaluate the stored plan even when no WebView is running.
            handle(c,new Intent(FIRE));
        } else handle(c,intent);
    }
}