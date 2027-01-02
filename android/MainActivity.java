package me.adnanalnashef.vima.preview;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.io.ByteArrayInputStream;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net/";
    private WebView browser;
    private PhotoChooser photos;
    private static final int CREATE_PDF = 71;
    private String pendingId;
    private String pendingData;

    private void pdfResult(String id,String status){
        if(!isDestroyed()) browser.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('vima-pdf-"+id+"',{detail:'"+status+"'}))",null);
    }

    private final class PdfExport {
        @android.webkit.JavascriptInterface public void save(String name,String data,String id){
            if(id==null || !id.matches("[0-9a-f-]{36}"))return;
            runOnUiThread(()->{
                if(isDestroyed())return;
                boolean png="VIMA-card.png".equals(name);
                boolean backup="VIMA-backup.vima".equals(name);
                boolean excel=name!=null && name.matches("VIMA-(ar|en)-plan[.]xlsx");
                boolean word=name!=null && name.endsWith(".docx");
                if(pendingId!=null || !(ORIGIN+"index.html").equals(browser.getUrl()) ||
                    name==null || (!backup && !png && !excel && !name.matches("VIMA-(ar|en)-plan[.]pdf") && !name.matches("VIMA-(ar|en)-(visual|formal)[.](pdf|docx)")) ||
                    data==null || !data.startsWith(backup?"VklNQTAx":png?"iVBORw0KGgo":(word||excel)?"UEsDB":"JVBERi0") || data.length()>32000000){
                    pdfResult(id,"error");
                    return;
                }
                pendingId=id;
                pendingData=data;
                try{
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType(backup?"application/octet-stream":excel?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":png?"image/png":word?
                            "application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/pdf")
                        .putExtra(Intent.EXTRA_LOCAL_ONLY,true).putExtra(Intent.EXTRA_TITLE,name),CREATE_PDF);
                }catch(RuntimeException unavailable){
                    pendingId=pendingData=null;
                    pdfResult(id,"error");
                }
            });
        }
    }

    private void finishPdf(int result,Intent intent){
        String id=pendingId, data=pendingData;
        pendingId=pendingData=null;
        if(id==null)return;
        android.net.Uri uri=intent==null?null:intent.getData();
        if(result!=RESULT_OK || uri==null || !"content".equals(uri.getScheme())){
            pdfResult(id,result==RESULT_CANCELED?"cancel":"error");
            return;
        }
        new Thread(()->{
            try(java.io.OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                if(out==null)throw new IOException();
                out.write(android.util.Base64.decode(data,android.util.Base64.NO_WRAP));
            }catch(IOException | RuntimeException failure){
                runOnUiThread(()->pdfResult(id,"error"));
                return;
            }
            runOnUiThread(()->pdfResult(id,"saved"));
        },"cv-pdf").start();
    }


    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        browser = new WebView(this);
        browser.setBackgroundColor(0xff0c202a);
        WebSettings settings = browser.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        browser.setWebViewClient(new LocalPlan());
        browser.addJavascriptInterface(new PdfExport(),"VimaPdf");
        photos = new PhotoChooser(this);
        browser.setWebChromeClient(photos);
        FrameLayout root = new FrameLayout(this);
        root.addView(browser);
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        current = new java.lang.ref.WeakReference<>(this);
        browser.addJavascriptInterface(new Alerts(),"VimaAlerts");
        if("open".equals(getIntent().getAction())) PlanAlerts.handle(this,getIntent());
        browser.loadUrl(ORIGIN + "index.html");
    }

    private static java.lang.ref.WeakReference<MainActivity> current = new java.lang.ref.WeakReference<>(null);

    static void signalAlerts() {
        MainActivity activity=current.get();
        if(activity!=null) activity.runOnUiThread(() -> {
            if(!activity.isDestroyed()) activity.browser.evaluateJavascript("window.dispatchEvent(new Event('vima-alerts'))",null);
        });
    }

    private final class Alerts {
        @android.webkit.JavascriptInterface public String status(){return PlanAlerts.status(MainActivity.this);}
        @android.webkit.JavascriptInterface public String events(){return PlanAlerts.prefs(MainActivity.this).getString("events","[]");}
        @android.webkit.JavascriptInterface public void ack(String token){PlanAlerts.ack(MainActivity.this,token);}
        @android.webkit.JavascriptInterface public boolean sync(String payload){return PlanAlerts.sync(MainActivity.this,payload);}
        @android.webkit.JavascriptInterface public void enable(boolean ar){
            runOnUiThread(() -> {
                PlanAlerts.channel(MainActivity.this,ar);
                PlanAlerts.prefs(MainActivity.this).edit().putBoolean("enabled",true).apply();
                if(android.os.Build.VERSION.SDK_INT>=33 && !"on".equals(status()))
                    requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},27);
                else signalAlerts();
            });
        }
        @android.webkit.JavascriptInterface public void disable(){
            PlanAlerts.prefs(MainActivity.this).edit().putBoolean("enabled",false).apply();
            PlanAlerts.clear(MainActivity.this);
            signalAlerts();
        }
        @android.webkit.JavascriptInterface public boolean regularEnabled(){
            return PlanAlerts.regularEnabled(MainActivity.this);
        }
        @android.webkit.JavascriptInterface public String alarmStatus(boolean ar){
            return PlanAlerts.alarmStatus(MainActivity.this,ar);
        }
        @android.webkit.JavascriptInterface public void alarmSettings(){
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                            .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName())
                            .putExtra(android.provider.Settings.EXTRA_CHANNEL_ID,PlanAlerts.ALARMS));
                } catch(ActivityNotFoundException unavailable){settings();}
            });
        }

        private Intent startupIntent(){
            return new Intent("com.cyin.himgr.applicationmanager.view.activities.AUTO_START_ACTIVITY")
                    .setPackage("com.transsion.phonemaster");
        }
        @android.webkit.JavascriptInterface public boolean hasStartupSettings(){
            return startupIntent().resolveActivity(getPackageManager())!=null;
        }
        @android.webkit.JavascriptInterface public void startup(){
            runOnUiThread(() -> {
                try {
                    startActivity(startupIntent());
                } catch(ActivityNotFoundException | SecurityException unavailable){
                    startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            android.net.Uri.parse("package:"+getPackageName())));
                }
            });
        }
        @android.webkit.JavascriptInterface public boolean fullScreenAllowed(){return AlarmRinger.fullScreen(MainActivity.this);}
        @android.webkit.JavascriptInterface public void fullScreenSettings(){
            if(android.os.Build.VERSION.SDK_INT<34)return;
            runOnUiThread(()->{
                try{
                    startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                            android.net.Uri.parse("package:"+getPackageName())));
                }catch(ActivityNotFoundException unavailable){settings();}
            });
        }
        @android.webkit.JavascriptInterface public boolean exact(){return PlanAlerts.exact(MainActivity.this);}
        @android.webkit.JavascriptInterface public void timing(){
            if(android.os.Build.VERSION.SDK_INT<31 || exact()) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                            android.net.Uri.parse("package:"+getPackageName())));
                } catch(ActivityNotFoundException unavailable){signalAlerts();}
            });
        }
        @android.webkit.JavascriptInterface public void settings(){
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                            .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()));
                } catch(ActivityNotFoundException unavailable){signalAlerts();}
            });
        }
    }

    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==27) signalAlerts();
    }
    @Override protected void onResume(){
        super.onResume();
        if("blocked".equals(PlanAlerts.status(this))) PlanAlerts.clear(this);
        signalAlerts();
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        if("open".equals(intent.getAction())) PlanAlerts.handle(this,intent);
    }

    private final class LocalPlan extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (request.isForMainFrame() && request.hasGesture() &&
                    "https".equals(request.getUrl().getScheme()) && request.getUrl().getHost() != null &&
                    request.getUrl().getUserInfo() == null && !"appassets.androidplatform.net".equals(request.getUrl().getHost())) {
                ConnectivityManager network = getSystemService(ConnectivityManager.class);
                NetworkCapabilities caps = network.getNetworkCapabilities(network.getActiveNetwork());
                if (caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                        return true;
                    } catch (ActivityNotFoundException noBrowser) {
                        // Keep the editor open if Android cannot hand the link to a browser.
                    }
                }
                String event = "document.querySelector('[data-opening]') ? 'job-site-unavailable' : 'external-unavailable'";
                view.evaluateJavascript("window.dispatchEvent(new Event(" + event + "))", null);
            }
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            if (url.startsWith(ORIGIN) && request.getMethod().equals("GET")) {
                String name = request.getUrl().getPath().substring(1);
                if (name.matches("(assets/)?[a-zA-Z0-9._-]+")) {
                    try {
                        return new WebResourceResponse(type(name), null, getAssets().open(name));
                    } catch (IOException missing) {
                        // Fail closed. Never fall through to a network load.
                    }
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                null, new ByteArrayInputStream(new byte[0]));
        }

        private String type(String name) {
            if (name.endsWith(".js")) return "text/javascript";
            if (name.endsWith(".css")) return "text/css";
            if (name.endsWith(".svg")) return "image/svg+xml";
            if (name.endsWith(".woff2")) return "font/woff2";
            if (name.endsWith(".png")) return "image/png";
            if (name.endsWith(".webmanifest")) return "application/manifest+json";
            return "text/html";
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == CREATE_PDF) finishPdf(resultCode,data);
        if (requestCode == PhotoChooser.REQUEST) photos.finish(resultCode, data);
    }

    @Override protected void onDestroy() {
        if(current.get()==this) current.clear();
        photos.dispose();
        browser.destroy();
        super.onDestroy();
    }
}
