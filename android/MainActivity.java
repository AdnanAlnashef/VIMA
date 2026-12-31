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
        browser.loadUrl(ORIGIN + "index.html");
    }

    private final class LocalPlan extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (request.isForMainFrame() && request.hasGesture() &&
                    request.getUrl().toString().equals("https://github.com/AdnanAlnashef/VIMA")) {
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
                view.evaluateJavascript("window.dispatchEvent(new Event('external-unavailable'))", null);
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
        if (requestCode == PhotoChooser.REQUEST) photos.finish(resultCode, data);
    }

    @Override protected void onDestroy() {
        photos.dispose();
        browser.destroy();
        super.onDestroy();
    }
}
