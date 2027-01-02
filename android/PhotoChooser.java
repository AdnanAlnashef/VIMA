package me.adnanalnashef.vima.preview;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.os.Handler;
import android.os.Looper;

final class PhotoChooser extends WebChromeClient {
    static final int REQUEST = 70;
    private static final int GRANTS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private final Activity activity;
    private ValueCallback<Uri[]> pending;
    private boolean capturing;
    private final Handler timer = new Handler(Looper.getMainLooper());
    private final Runnable expire = this::clearCapture;

    PhotoChooser(Activity activity) {
        this.activity = activity;
        clearCapture();
    }

    private void clearCapture() {
        timer.removeCallbacks(expire);
        activity.revokeUriPermission(CaptureProvider.PHOTO, GRANTS);
        activity.getContentResolver().delete(CaptureProvider.PHOTO, null, null);
    }

    @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                               FileChooserParams params) {
        if (pending != null || params.getMode() != FileChooserParams.MODE_OPEN) {
            callback.onReceiveValue(null);
            return true;
        }
        pending = callback;
        capturing = params.isCaptureEnabled();
        Intent intent;
        if (capturing) {
            clearCapture();
            intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            intent.putExtra(MediaStore.EXTRA_OUTPUT, CaptureProvider.PHOTO);
            intent.setClipData(ClipData.newRawUri("VIMA", CaptureProvider.PHOTO));
            intent.addFlags(GRANTS);
        } else if (java.util.Arrays.asList(params.getAcceptTypes()).contains("application/octet-stream")) {
            intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .putExtra(Intent.EXTRA_LOCAL_ONLY, true).setType("*/*");
        } else if (Build.VERSION.SDK_INT >= 33) {
            intent = new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*");
        } else {
            intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*");
        }
        try {
            activity.startActivityForResult(intent, REQUEST);
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            finish(Activity.RESULT_CANCELED, null);
        }
        return true;
    }

    void finish(int result, Intent data) {
        if (pending == null) return;
        Uri uri = null;
        if (capturing) {
            activity.revokeUriPermission(CaptureProvider.PHOTO, GRANTS);
            if (result == Activity.RESULT_OK && CaptureProvider.file(activity).length() > 0) {
                uri = CaptureProvider.PHOTO;
                // Give WebView time to read its selection, then discard the camera original.
                timer.postDelayed(expire, 60_000);
            } else clearCapture();
        } else if (result == Activity.RESULT_OK && data != null && data.getData() != null) {
            Uri selected = data.getData();
            if ("content".equals(selected.getScheme()) &&
                    !CaptureProvider.PHOTO.getAuthority().equals(selected.getAuthority())) {
                uri = selected;
            }
        }
        ValueCallback<Uri[]> callback = pending;
        pending = null;
        callback.onReceiveValue(uri == null ? null : new Uri[]{uri});
    }

    void dispose() {
        finish(Activity.RESULT_CANCELED, null);
        clearCapture();
    }
}
