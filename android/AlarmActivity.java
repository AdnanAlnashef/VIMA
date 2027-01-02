package me.adnanalnashef.vima.preview;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import java.lang.ref.WeakReference;
import org.json.JSONObject;

public final class AlarmActivity extends Activity {
    private static WeakReference<AlarmActivity> visible=new WeakReference<>(null);
    private String current;

    static void refresh(JSONObject item){
        AlarmActivity activity=visible.get();
        if(activity!=null)activity.display(item);
    }
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE|WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if(Build.VERSION.SDK_INT>=27){
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
    }
    @Override protected void onResume(){
        super.onResume();
        visible=new WeakReference<>(this);
        display(PlanAlerts.ringing(this));
    }
    @Override protected void onDestroy(){
        if(visible.get()==this)visible.clear();
        super.onDestroy();
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView line(String text,int size,int color){
        TextView v=new TextView(this);
        v.setText(text);v.setTextSize(size);v.setTextColor(color);v.setGravity(Gravity.CENTER);
        v.setPadding(0,dp(8),0,dp(8));return v;
    }
    private Button action(String title,String token,boolean later){
        Button b=new Button(this);
        b.setText(title);b.setAllCaps(false);b.setTextSize(20);b.setMinHeight(dp(64));
        GradientDrawable bg=new GradientDrawable();
        bg.setCornerRadius(dp(28));bg.setColor(later?0xff234849:0xff9aebd8);
        b.setBackground(bg);b.setTextColor(later?Color.WHITE:0xff10292d);
        b.setOnClickListener(v->{
            if(!token.equals(current))return;
            PlanAlerts.handle(this,AlarmRinger.control(this,token,later));
        });
        return b;
    }
    private void display(JSONObject item){
        if(item==null){finishAndRemoveTask();return;}
        String token=item.optString("token");
        if(token.equals(current))return;
        current=token;
        boolean ar=item.optBoolean("ar");
        ScrollView scroll=new ScrollView(this);
        scroll.setFillViewport(true);scroll.setBackgroundColor(0xff10292d);
        scroll.setLayoutDirection(ar?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);
        LinearLayout layout=new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);layout.setGravity(Gravity.CENTER);
        layout.setPadding(dp(28),dp(60),dp(28),dp(60));
        layout.addView(line(ar?"منبّه VIMA":"VIMA alarm",18,0xff9aebd8));
        layout.addView(line(AlarmRinger.time(this,item),50,Color.WHITE));
        TextView name=line(AlarmRinger.label(item),26,Color.WHITE);
        name.setTypeface(Typeface.DEFAULT_BOLD);
        name.setPadding(0,dp(8),0,dp(40));
        layout.addView(name);
        layout.addView(action(ar?"إيقاف":"Stop",token,false));
        layout.addView(new Space(this),1,dp(16));
        layout.addView(action(ar?"غفوة ١٥ دقيقة":"Snooze 15 minutes",token,true));
        scroll.addView(layout);
        setContentView(scroll);
    }
}
