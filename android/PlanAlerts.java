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
        boolean audible=false;
        JSONArray items=plan.getJSONArray("items");
        for(int i=0;i<items.length();i++){
            JSONObject item=items.getJSONObject(i);
            if(item.has("shown"))continue;
            long time=item.getLong("at");
            if(time<next){next=time;audible=false;}
            if(time==next && item.optBoolean("alarm"))audible=true;
        }
        PendingIntent pending=alarm(c);
        if(next==Long.MAX_VALUE) {
            am.cancel(pending);
            return;
        }
        if(exact(c)) {
            try {
                if(audible){
                    PendingIntent show=PendingIntent.getActivity(c,1,new Intent(c,MainActivity.class),FLAGS);
                    am.setAlarmClock(new AlarmManager.AlarmClockInfo(next,show),pending);
                    return;
                }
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
        AlarmRinger.changed(c);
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
            java.util.Set<String> changed=new java.util.HashSet<>();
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
                    if(before.optBoolean("ringing"))item.put("ringing",true);
                    if(before.has("batch")){
                        String tag=before.getString("batch");
                        item.put("batch",tag);
                        if(before.optInt("summary")!=item.optInt("summary"))changed.add(tag);
                    }
                }else{
                    item.put("token",UUID.randomUUID().toString());
                    // Enabling notifications should not replay old appointments.
                    if(item.getLong("at")<now-60000) item.put("shown",true);
                }
            }
            for(JSONObject removed:byKey.values()){
                if(removed.has("batch"))changed.add(removed.getString("batch"));
                else nm.cancel(removed.getString("token"),1);
                if(removed.optBoolean("ringing"))nm.cancel(removed.getString("token"),AlarmRinger.ID);
            }
            refreshDigests(c,plan,changed);
            if(!p.edit().putString("plan",plan.toString()).commit())return false;
            arm(c,plan);
            AlarmRinger.changed(c);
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
    // Check both the requested minute and delivery time: a late wakeup must not
    // ring inside quiet hours or replay a suppressed reminder after they end.
    static boolean quiet(JSONObject range,long instant) throws JSONException {
        if(range==null)return false;
        int start=range.getInt("start"),end=range.getInt("end");
        java.time.LocalTime time=java.time.Instant.ofEpochMilli(instant)
                .atZone(java.time.ZoneId.systemDefault()).toLocalTime();
        int minute=time.getHour()*60+time.getMinute();
        return start<end ? minute>=start && minute<end : minute>=start || minute<end;
    }

    private static AlarmOccurrence occurrence(JSONObject item){
        return new AlarmOccurrence(item.optString("token"),item.optLong("at"),item.optBoolean("alarm"),
                item.has("shown") && !item.optBoolean("ringing"));
    }
    static synchronized JSONObject ringing(Context c){
        if(!"on".equals(status(c)))return null;
        try{
            JSONObject plan=new JSONObject(prefs(c).getString("plan","{}"));
            JSONArray items=plan.getJSONArray("items");
            JSONObject first=null;
            for(int i=0;i<items.length();i++){
                JSONObject item=items.getJSONObject(i);
                if(item.optBoolean("ringing") && (first==null || item.optLong("at")<first.optLong("at")))first=item;
            }
            return first==null?null:first.put("ar",plan.optBoolean("ar"));
        }catch(JSONException unavailable){return null;}
    }

    private static void advanceSeries(JSONArray items,JSONObject item) throws JSONException {
        JSONObject rule=item.optJSONObject("roll");
        if(rule==null)return;
        // Consume once: snoozing this occurrence must not produce another successor.
        item.remove("roll");
        String[] parts=item.getString("key").split("\\|");
        java.util.Set<String> except=new java.util.HashSet<>();
        JSONArray weeks=rule.getJSONArray("except");
        for(int i=0;i<weeks.length();i++)except.add(weeks.getString(i));
        String date=AlarmOccurrence.nextDate(parts[1],rule.optString("until"),except);
        if(date==null)return;
        long at=java.time.LocalDateTime.parse(date+"T"+parts[2]).atZone(java.time.ZoneId.systemDefault())
                .toInstant().toEpochMilli();
        JSONObject next=new JSONObject().put("key",parts[0]+"|"+date+"|"+parts[2])
                .put("at",at).put("roll",rule).put("alarm",true)
                .put("token",UUID.randomUUID().toString()).put("hidden",item.getBoolean("hidden"));
        if(!item.getBoolean("hidden")){
            next.put("title",item.getString("title")).put("body",item.has("book")?item.getString("title"):item.getString("body"));
        }
        items.put(next);
    }

    private static void dispatch(Context c,JSONObject plan,long now) throws JSONException {
        JSONArray items=plan.getJSONArray("items");
        JSONObject range=plan.optJSONObject("quiet");
        boolean ar=plan.optBoolean("ar");
        boolean silent=quiet(range,now);
        boolean regular=regularEnabled(c);
        JSONObject summary=null;
        java.util.List<JSONObject> regularItems=new java.util.ArrayList<>();
        for(int i=0;i<items.length();i++){
            JSONObject item=items.getJSONObject(i);
            long at=item.getLong("at");
            if(item.has("shown") || at>now)continue;
            AlarmOccurrence occurrence=occurrence(item);
            item.put("shown",true);
            boolean restricted=silent || quiet(range,at);
            if(item.optBoolean("advance")){
                if(!restricted && regular && now<item.optLong("expires"))post(c,item,ar,false);
                continue;
            }
            if(occurrence.due(now)){
                advanceSeries(items,item);
                String status=alarmStatus(c,ar);
                if("ready".equals(status)){
                    item.put("ringing",true);
                    continue;
                }
                if(!"blocked".equals(status) && !restricted){
                    post(c,item,ar,true);
                    continue;
                }
            }
            if(restricted || !regular)continue;
            if(item.has("summary")){
                java.time.LocalDateTime local=java.time.Instant.ofEpochMilli(now)
                        .atZone(java.time.ZoneId.systemDefault()).toLocalDateTime();
                if(local.getHour()<12 && item.getString("key").equals("summary|"+local.toLocalDate())
                        && item.getInt("summary")>0)summary=item;
            }else{
                regularItems.add(item);
            }
        }
        // A digest never inherits a title or a single appointment's action buttons.
        int count=regularItems.size();
        if(summary!=null || count>1){
            String batch=UUID.randomUUID().toString();
            for(JSONObject member:regularItems)member.put("batch",batch);
            if(summary!=null)summary.put("batch",batch);
            digest(c,summary!=null?summary:regularItems.get(0),count,ar);
        }else if(count==1)post(c,regularItems.get(0),ar,false);
    }

    // The notification tag belongs to the batch. Opening it uses a current member,
    // so completing the first appointment does not cancel the remaining reminders.
    private static void refreshDigests(Context c,JSONObject plan,java.util.Set<String> changed)
            throws JSONException {
        if(changed.isEmpty())return;
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        JSONArray items=plan.getJSONArray("items");
        for(android.service.notification.StatusBarNotification active:nm.getActiveNotifications()){
            String tag=active.getTag();
            if(!changed.contains(tag))continue;
            JSONObject open=null;
            int count=0;
            for(int i=0;i<items.length();i++){
                JSONObject item=items.getJSONObject(i);
                if(!tag.equals(item.optString("batch")))continue;
                if(!item.has("summary"))count++;
                if(open==null || item.has("summary"))open=item;
            }
            if(open==null || !regularEnabled(c))nm.cancel(tag,1);
            else digest(c,open,count,plan.getBoolean("ar"));
        }
    }


    private static void digest(Context c,JSONObject item,int count,boolean ar) throws JSONException {
        String token=item.getString("token");
        boolean morning=item.has("summary");
        java.text.NumberFormat numbers=java.text.NumberFormat.getIntegerInstance(
                java.util.Locale.forLanguageTag(ar?"ar-u-nu-latn":"en"));
        String title=morning?(ar?"ملخص الصباح":"Morning summary"):(ar?"تذكيرات الآن":"Reminders now");
        String body=morning?(ar?"مواعيد اليوم المتبقية: ":"Pending today: ")+numbers.format(item.getInt("summary")):"";
        if(count>0)body+=(morning?" · ":"")+(ar?"تذكيرات الآن: ":"Due reminders: ")+numbers.format(count);
        Notification notification=new Notification.Builder(c,CHANNEL)
                .setSmallIcon(c.getResources().getIdentifier("alert","drawable",c.getPackageName()))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setContentTitle(title).setContentText(AlarmOccurrence.latinDigits(body))
                .setAutoCancel(true).setOnlyAlertOnce(true)
                .setContentIntent(action(c,token,"open")).build();
        c.getSystemService(NotificationManager.class).notify(item.getString("batch"),1,notification);
    }

    private static void removeFromSummary(JSONArray items,JSONObject done) throws JSONException {
        String date=done.getString("key").split("\\|")[1];
        for(int i=0;i<items.length();i++){
            JSONObject item=items.getJSONObject(i);
            if(("summary|"+date).equals(item.getString("key")) && !item.has("shown")){
                item.put("summary",Math.max(0,item.getInt("summary")-1));
                return;
            }
        }
    }


    private static void post(Context c,JSONObject item,boolean ar,boolean alarm) throws JSONException {
        String token=item.getString("token");
        boolean hidden=item.getBoolean("hidden");
        PendingIntent open=action(c,token,"open");

        if(!alarm && !regularEnabled(c))return;
        Notification.Builder b=new Notification.Builder(c,alarm?ALARMS:CHANNEL)
                .setSmallIcon(c.getResources().getIdentifier("alert","drawable",c.getPackageName()))
                .setCategory(alarm?Notification.CATEGORY_ALARM:Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setOnlyAlertOnce(true).setAutoCancel(true)
                .setContentIntent(open).setDeleteIntent(action(c,token,"dismiss"))
                .setContentTitle(hidden?(ar?"تذكير خاص":"Private reminder"):AlarmOccurrence.latinDigits(item.getString("title")))
                .setContentText(hidden?(ar?"افتح VIMA لمراجعة الخطوة":"Open VIMA to review the step"):AlarmOccurrence.latinDigits(item.getString("body")));
        if(item.optBoolean("advance")){
            b.setDeleteIntent(null).setTimeoutAfter(Math.max(1,item.optLong("expires")-System.currentTimeMillis()));
            if(!hidden)b.setStyle(new Notification.BigTextStyle().bigText(AlarmOccurrence.latinDigits(item.getString("body"))));
            c.getSystemService(NotificationManager.class).notify(token,1,b.build());
            return;
        }
        String done="submission".equals(item.optString("university"))?
                (ar?"تأكيد التسليم":"Confirm submission"):(ar?"أنجزت":"Done");
        if(!hidden)b.addAction(new Notification.Action.Builder(null,done,action(c,token,"done")).build());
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
            if(FIRE.equals(name))dispatch(c,plan,now);
            else for(int i=0;i<items.length();i++){
                JSONObject item=items.getJSONObject(i);
                String token=item.getString("token");
                if(intent.getData()!=null && token.equals(intent.getData().getLastPathSegment()) && item.has("shown")){
                    if(item.optBoolean("advance") && !"open".equals(name))return null;
                    if(item.optBoolean("ringing") && !occurrence(item).matches(intent.getData().getLastPathSegment()))return null;
                    if(!("open".equals(name)||"later".equals(name)||"dismiss".equals(name)||
                         ("done".equals(name)&&!item.getBoolean("hidden"))))return null;
                    JSONObject event=new JSONObject().put("key",item.getString("key")).put("type",name)
                            .put("when",now).put("hidden",item.getBoolean("hidden")).put("token",token);
                    if(item.has("university") && !item.getBoolean("hidden")){
                        event.put("university",item.getString("university")).put("subject",item.getString("title"));
                    }
                    if(item.has("book") && !item.getBoolean("hidden")){
                        event.put("book",item.getString("book")).put("minutes",item.getInt("minutes"));
                    }
                    if("done".equals(name))removeFromSummary(items,item);
                    events.put(event);
                    consumed=item.optString("batch",token);
                    boolean ar=plan.getBoolean("ar");
                    if("later".equals(name)) feedback=ar?"سنذكّرك بعد 15 دقيقة":"Snoozed for 15 minutes";
                    if("done".equals(name)){
                        feedback=item.has("book")?
                            (ar?"تأكّدت الجلسة. استكمل الصفحات لاحقًا":"Session confirmed. Update pages later"):
                            (ar?"تم تسجيل الإنجاز":"Completion recorded");
                    }

                    AlarmOccurrence previous=occurrence(item);
                    String fresh=UUID.randomUUID().toString();
                    AlarmOccurrence next="later".equals(name)?previous.snooze(now,fresh):previous.stop();
                    item.remove("ringing");
                    item.put("token",next.stopped?fresh:next.token);
                    if(!next.stopped){
                        item.remove("shown");
                        item.put("at",next.at);
                    }
                    break;
                }
            }
            if(p.edit().putString("plan",plan.toString()).putString("events",events.toString()).commit()){
                if(consumed!=null){
                    NotificationManager nm=c.getSystemService(NotificationManager.class);
                    nm.cancel(consumed,1);
                    nm.cancel(consumed,AlarmRinger.ID);
                }
                arm(c,plan);
                AlarmRinger.changed(c);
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
    // Android removes all AlarmManager wakeups at reboot. Restore only the last
    // committed projection after unlock. Never replay a missed or ringing item.
    static synchronized void afterBoot(Context c){
        try {
            SharedPreferences p=prefs(c);
            if(!"on".equals(status(c))){clear(c);return;}
            String saved=p.getString("plan",null);
            if(saved==null)return;
            JSONObject plan=new JSONObject(saved);
            JSONArray items=plan.getJSONArray("items");
            long now=System.currentTimeMillis();
            for(int i=0;i<items.length();i++){
                JSONObject item=items.getJSONObject(i);
                item.remove("ringing");
                if(!occurrence(item).pendingAfterBoot(now)){
                    item.put("shown",true);
                    if(item.has("roll"))advanceSeries(items,item);
                }
            }
            if(p.edit().putString("plan",plan.toString()).commit())arm(c,plan);
            else clear(c);
        }catch(JSONException | RuntimeException e){clear(c);}
    }
    @Override public void onReceive(Context c,Intent intent){
        String action=intent.getAction();
        if(Intent.ACTION_BOOT_COMPLETED.equals(action)){
            afterBoot(c);
        } else if(Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
                AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action)){
            // Re-evaluate the stored plan even when no WebView is running.
            handle(c,new Intent(FIRE));
        } else handle(c,intent);
    }
}