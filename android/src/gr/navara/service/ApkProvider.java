package gr.navara.service;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;

/** Δύο αρχεία και τίποτα άλλο: το νέο APK προς τον εγκαταστάτη του Android, και η φωτογραφία που γράφει η κάμερα. */
public class ApkProvider extends ContentProvider {
    static final String NAME = "navara-service.apk";
    static final Uri URI = Uri.parse("content://gr.navara.service.apk/" + NAME);

    static final Uri PHOTO = Uri.parse("content://gr.navara.service.apk/photo.jpg");

    static File photo(android.content.Context c) { return new File(c.getNoBackupFilesDir(), "photo.jpg"); }
    private File file(Uri u) { return PHOTO.equals(u) ? photo(getContext()) : new File(getContext().getCacheDir(), NAME); }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return PHOTO.equals(u) ? "image/jpeg" : "application/vnd.android.package-archive"; }

    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (!PHOTO.equals(u) && !(URI.equals(u) && "r".equals(mode))) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.parseMode(mode));
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        if (!PHOTO.equals(u) && !URI.equals(u)) return null;
        MatrixCursor c = new MatrixCursor(new String[] { "_display_name", "_size" });
        c.addRow(new Object[] { u.getLastPathSegment(), file(u).length() });
        return c;
    }

    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
