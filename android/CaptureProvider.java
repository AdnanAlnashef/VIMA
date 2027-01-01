package me.adnanalnashef.vima.preview;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

// Only the temporary capture is addressable. No URI is ever turned into a file path.
public final class CaptureProvider extends ContentProvider {
    static File file(android.content.Context context) {
        return new File(context.getCacheDir(), "capture.jpg");
    }
    static final Uri PHOTO = Uri.parse("content://me.adnanalnashef.vima.preview.capture/photo.jpg");
    private File output;

    @Override public boolean onCreate() {
        output = file(getContext());
        return true;
    }

    @Override public String getType(Uri uri) {
        return PHOTO.equals(uri) ? "image/jpeg" : null;
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!PHOTO.equals(uri)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(output, ParcelFileDescriptor.parseMode(mode));
    }

    @Override public Cursor query(Uri uri, String[] projection, String where, String[] args, String order) {
        if (!PHOTO.equals(uri)) return null;
        String[] columns = projection != null ? projection :
            new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns);
        MatrixCursor.RowBuilder row = cursor.newRow();
        for (String column : columns) {
            if (OpenableColumns.DISPLAY_NAME.equals(column)) row.add("photo.jpg");
            else if (OpenableColumns.SIZE.equals(column)) row.add(output.length());
            else row.add(null);
        }
        return cursor;
    }

    @Override public int delete(Uri uri, String where, String[] args) {
        return PHOTO.equals(uri) && output.delete() ? 1 : 0;
    }
    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String where, String[] args) { return 0; }
}
