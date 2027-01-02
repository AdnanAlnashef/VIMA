package me.adnanalnashef.vima.preview;

import android.app.Activity;
import android.os.Bundle;
import android.widget.Toast;

// Direct user action from System UI. No WebView or background service required.
public final class AlertAction extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            String action = getIntent().getAction();
            if (!"later".equals(action) && !"done".equals(action)) return;
            String message = PlanAlerts.handle(this, getIntent());
            if (message != null) Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
        } finally {
            finish();
        }
    }
}