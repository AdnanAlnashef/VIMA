package me.adnanalnashef.vima.preview;

import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import java.util.Objects;
import org.json.JSONObject;

/** One audible output, with simultaneous appointments handled in order. */
public final class AlarmRinger extends Service {
    private static final String CHANNEL="vima.ringing";
    static final int ID=82;
    private static AlarmRinger running;
    private static String fallback;
    private MediaPlayer player;
    private String current;

    static boolean fullScreen(Context c){
        return Build.VERSION.SDK_INT<34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
    }
    static String label(JSONObject item){
        return AlarmOccurrence.label(item.optBoolean("hidden"),item.optString("title"),item.optBoolean("ar"));
    }
    static String time(Context c,JSONObject item){
        String formatted=android.text.format.DateFormat.getTimeFormat(c).format(new java.util.Date(item.optLong("at")));
        return AlarmOccurrence.latinDigits(formatted);
    }
    static Intent control(Context c,String token,boolean snooze){
        return new Intent(c,PlanAlerts.class).setAction(snooze?"later":"dismiss")
            .setData(new Uri.Builder().scheme("vima").authority("alarm").appendPath(token).build());
    }
    private static PendingIntent button(Context c,String token,boolean snooze){
        return PendingIntent.getBroadcast(c,0,control(c,token,snooze),PendingIntent.FLAG_IMMUTABLE);
    }
    private static Notification notification(Context c,JSONObject item,boolean systemSound){
        boolean ar=item.optBoolean("ar");
        String token=item.optString("token");
        Intent screen=new Intent(c,AlarmActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent open=PendingIntent.getActivity(c,0,screen,PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop=button(c,token,false);
        Notification.Builder b=new Notification.Builder(c,systemSound?PlanAlerts.ALARMS:CHANNEL)
            .setSmallIcon(c.getResources().getIdentifier("alert","drawable",c.getPackageName()))
            .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentTitle(label(item)).setContentText(time(c,item)).setContentIntent(open)
            .setOngoing(true).setDeleteIntent(stop)
            .addAction(new Notification.Action.Builder(null,ar?"إيقاف":"Stop",stop).build())
            .addAction(new Notification.Action.Builder(null,ar?"غفوة 15 دقيقة":"Snooze 15 min",button(c,token,true)).build());
        if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        if(fullScreen(c))b.setFullScreenIntent(open,true);
        Notification n=b.build();
        if(systemSound)n.flags|=Notification.FLAG_INSISTENT;
        return n;
    }

    // WebView sync may run off the main thread. Always read the committed plan
    // again so a removed or snoozed token cannot start a stale alarm.
    static void changed(Context context){
        Context c=context.getApplicationContext();
        if(Looper.myLooper()!=Looper.getMainLooper()){
            new Handler(Looper.getMainLooper()).post(()->changed(c));
            return;
        }
        JSONObject next=PlanAlerts.ringing(c);
        AlarmActivity.refresh(next);
        String token=next==null?null:next.optString("token");
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if(fallback!=null && !fallback.equals(token)){
            nm.cancel(fallback,ID);
            fallback=null;
        }
        if(running!=null){running.apply(next);return;}
        if(next==null || Objects.equals(token,fallback))return;
        try{
            NotificationChannel channel=new NotificationChannel(CHANNEL,next.optBoolean("ar")?"شاشة المنبّه":"Ringing alarms",
                    NotificationManager.IMPORTANCE_HIGH);
            // Audio is looped by the service, not played twice by the notification.
            channel.setSound(null,null);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            nm.createNotificationChannel(channel);
            if(nm.getNotificationChannel(CHANNEL).getImportance()==NotificationManager.IMPORTANCE_NONE){
                systemAlarm(c,next);return;
            }
            c.startForegroundService(new Intent(c,AlarmRinger.class));
        }catch(RuntimeException denied){systemAlarm(c,next);}
    }
    private static void systemAlarm(Context c,JSONObject item){
        try{
            fallback=item.optString("token");
            c.getSystemService(NotificationManager.class).notify(fallback,ID,notification(c,item,true));
        }catch(RuntimeException denied){fallback=null;}
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent intent,int flags,int id){
        running=this;
        apply(PlanAlerts.ringing(this));
        return START_NOT_STICKY;
    }
    private void apply(JSONObject item){
        if(item==null){end();return;}
        String token=item.optString("token");
        if(token.equals(current))return;
        current=token;
        release();
        try{
            startForeground(ID,notification(this,item,false));
            NotificationChannel source=getSystemService(NotificationManager.class).getNotificationChannel(PlanAlerts.ALARMS);
            if(source==null || source.getSound()==null || source.getImportance()<NotificationManager.IMPORTANCE_DEFAULT){
                end();systemAlarm(this,item);return;
            }
            player=new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            player.setDataSource(this,source.getSound());
            player.setLooping(true);
            player.setOnPreparedListener(p->{if(player==p)p.start();});
            player.setOnErrorListener((p,what,extra)->{
                if(player==p){end();systemAlarm(this,item);}
                return true;
            });
            player.prepareAsync();
        }catch(Exception unavailable){
            end();systemAlarm(this,item);
        }
    }
    private void release(){
        if(player!=null){player.release();player=null;}
    }
    private void end(){
        current=null;
        running=null;
        release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }
    @Override public void onDestroy(){
        if(running==this)running=null;
        release();
        super.onDestroy();
    }
}
