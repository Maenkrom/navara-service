package gr.navara.service;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import org.json.JSONObject;

/**
 * Ανοίγει την ίδια σελίδα με τον υπολογιστή, με τα αρχεία της από τη συσκευή.
 * Η διεύθυνση μένει σταθερή, γιατί με αυτήν είναι δεμένα τα δεδομένα.
 */
public class Main extends Activity {
    private static final String HOST = "maenkrom.github.io", ROOT = "/navara-service/", HOME = "https://" + HOST + ROOT;
    private static final int PICK = 1, CAMERA = 2, NOTIFY = 3;
    private volatile String launch = "";
    private WebView web;
    private ValueCallback<Uri[]> picking;
    private volatile File root;
    private volatile boolean working, lost;
    private File dir;
    private SharedPreferences prefs;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("app", MODE_PRIVATE);
        dir = new File(getNoBackupFilesDir(), "web");
        int tries = prefs.getInt("boot", 0);
        // Αν μια ληφθείσα έκδοση δεν άνοιξε δύο φορές, γυρίζει σε αυτήν του APK
        if (tries >= 2) Web.wipe(dir);
        root = Web.current(dir, bundled());
        Web.clean(dir, root);
        prefs.edit().putInt("boot", root == null ? 0 : tries + 1).apply();
        if (state == null && "odo".equals(getIntent().getAction())) launch = "odo";
        open();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if ("odo".equals(i.getAction())) js("window.NavaraOdo&&NavaraOdo()");
    }

    @Override public void onRequestPermissionsResult(int req, String[] p, int[] r) {
        super.onRequestPermissionsResult(req, p, r);
        if (req == NOTIFY) js("window.NavaraNotify&&NavaraNotify(" + Remind.allowed(this) + ")");
    }

    private String bundled() {
        try { return Web.versionOf(new String(Web.read(getAssets().open("www/version.json")), "UTF-8")); } catch (IOException e) { return "0.0.0"; }
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web.addJavascriptInterface(new Bridge(), "NavaraApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        setContentView(web);
        web.loadUrl(HOME);
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(code, null); } });
    }

    private void done(String fn, String err) { js("window." + fn + "&&" + fn + "(" + JSONObject.quote(err) + ")"); }

    private boolean launch(Intent i) {
        try { startActivity(i); return true; } catch (RuntimeException e) { return false; }
    }

    private static boolean ours(Uri u) { return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(ROOT); }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!ours(u)) return null;
            String p = u.getPath().substring(ROOT.length());
            if (p.equals("version.json")) return null; // μόνο αυτό έρχεται από το GitHub
            if (p.isEmpty()) p = "index.html";
            File d = root;
            try {
                if (!Web.okPath(p)) throw new IOException();
                InputStream in = d != null ? new FileInputStream(new File(d, p)) : getAssets().open("www/" + p);
                String m = Web.mime(p);
                return new WebResourceResponse(m, m.startsWith("text/") || m.contains("json") ? "utf-8" : null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (ours(u)) return false;
            if ("https".equals(u.getScheme()) && !launch(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE))) js("window.NavaraToast&&NavaraToast('Δεν βρέθηκε browser για τον σύνδεσμο.')");
            return true;
        }

        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v == web) { web = null; v.destroy(); open(); }
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picking != null) picking.onReceiveValue(null);
            picking = cb;
            String want = java.util.Arrays.toString(p.getAcceptTypes());
            if (p.isCaptureEnabled()) {
                ApkProvider.photo(Main.this).delete();
                Intent c = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, ApkProvider.PHOTO).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                c.setClipData(ClipData.newRawUri("", ApkProvider.PHOTO));
                try { startActivityForResult(c, CAMERA); return true; } catch (RuntimeException e) { /* χωρίς εφαρμογή κάμερας ανοίγει η επιλογή αρχείου */ }
            }
            // Τα .json δεν έχουν σταθερό τύπο σε όλα τα κινητά, γι' αυτό δεν φιλτράρονται
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            if (want.contains("image/")) i.putExtra(Intent.EXTRA_MIME_TYPES, want.contains("pdf") ? new String[] { "image/*", "application/pdf" } : new String[] { "image/*" });
            if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { startActivityForResult(i, PICK); } catch (RuntimeException e) { picking = null; cb.onReceiveValue(null); return true; }
            return true;
        }
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == CAMERA) {
            boolean ok = res == RESULT_OK && ApkProvider.photo(this).length() > 0;
            if (!ok) ApkProvider.photo(this).delete();
            if (picking != null) picking.onReceiveValue(ok ? new Uri[] { ApkProvider.PHOTO } : null);
            else lost = ok; // το Android έκλεισε την εφαρμογή όσο ήταν ανοιχτή η κάμερα
            picking = null;
            return;
        }
        if (req != PICK || picking == null) return;
        Uri[] l = null;
        if (res == RESULT_OK && data != null) {
            ClipData c = data.getClipData();
            if (c != null && c.getItemCount() > 0) { l = new Uri[c.getItemCount()]; for (int i = 0; i < l.length; i++) l[i] = c.getItemAt(i).getUri(); }
            else if (data.getData() != null) l = new Uri[] { data.getData() };
        }
        picking.onReceiveValue(l);
        picking = null;
    }

    @Override public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("!!(window.NavaraBack&&NavaraBack())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String r) { if (!"true".equals(r)) moveTaskToBack(true); }
        });
    }

    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() { if (web != null) { WebView w = web; web = null; w.destroy(); } super.onDestroy(); }

    /** Όσα δεν κάνει μόνη της η σελίδα μέσα σε εφαρμογή Android. */
    public final class Bridge {
        @JavascriptInterface public int code() {
            try { return (int) getPackageManager().getPackageInfo(getPackageName(), 0).getLongVersionCode(); } catch (Exception e) { return 0; }
        }

        /** Η σελίδα άνοιξε κανονικά. */
        @JavascriptInterface public void ready() { prefs.edit().putInt("boot", 0).apply(); }

        /** Αποθήκευση στις Λήψεις, φάκελος Navara. Επιστρέφει κενό αν πέτυχε. */
        @JavascriptInterface public String save(String name, String text, String type, boolean show) {
            try { return store(name, text.getBytes("UTF-8"), type, show); } catch (java.io.UnsupportedEncodingException e) { return "UTF-8"; }
        }

        /** Το ίδιο για φωτογραφία ή PDF, σε base64. */
        @JavascriptInterface public String saveBytes(String name, String data, String type, boolean show) {
            try { return store(name, Base64.decode(data, Base64.DEFAULT), type, show); } catch (IllegalArgumentException e) { return "Το αρχείο δεν διαβάζεται."; }
        }

        /** Ρυθμίζει την υπενθύμιση, day -1 την κλείνει. Επιστρέφει αν επιτρέπονται ειδοποιήσεις. */
        @JavascriptInterface public boolean remind(int day, int hour, String last) {
            Remind.set(Main.this, day < -1 || day > 6 ? -1 : day, Math.max(0, Math.min(23, hour)), last);
            return Remind.allowed(Main.this);
        }

        @JavascriptInterface public void askNotify() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    String p = "android.permission.POST_NOTIFICATIONS";
                    boolean asked = prefs.getBoolean("asked", false);
                    if (Build.VERSION.SDK_INT >= 33 && (!asked || shouldShowRequestPermissionRationale(p))) { prefs.edit().putBoolean("asked", true).apply(); requestPermissions(new String[] { p }, NOTIFY); }
                    else Main.this.launch(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
                }
            });
        }

        /** «odo» όταν η εφαρμογή άνοιξε από την υπενθύμιση. Μία φορά. */
        @JavascriptInterface public String launch() { String l = launch; launch = ""; return l; }

        /** Φωτογραφία που τραβήχτηκε ενώ το Android έκλεισε την εφαρμογή. Μία φορά, σε base64. */
        @JavascriptInterface public String lostPhoto() {
            if (!lost) return "";
            lost = false;
            try { return Base64.encodeToString(Web.read(new FileInputStream(ApkProvider.photo(Main.this))), Base64.NO_WRAP); } catch (IOException e) { return ""; }
        }

        private String store(String name, byte[] data, String type, boolean show) {
            Uri u = null;
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name.replaceAll("[\\\\/:*?\"<>|]", "-"));
                v.put(MediaStore.MediaColumns.MIME_TYPE, type);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Navara");
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                OutputStream o = getContentResolver().openOutputStream(u);
                try { o.write(data); } finally { o.close(); }
                v = new ContentValues();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                getContentResolver().update(u, v, null, null);
                if (show) Main.this.launch(new Intent(Intent.ACTION_VIEW).setDataAndType(u, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                return "";
            } catch (Exception e) {
                if (u != null) try { getContentResolver().delete(u, null, null); } catch (RuntimeException x) { /* μένει μισό αρχείο, δεν πειράζει κάτι άλλο */ }
                return "Δεν αποθηκεύτηκε στις Λήψεις. Έλεγξε τον ελεύθερο χώρο.";
            }
        }

        @JavascriptInterface public boolean copy(String text) {
            try { getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Navara", text)); return true; } catch (RuntimeException e) { return false; }
        }

        @JavascriptInterface public void print(final String title) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try { getSystemService(PrintManager.class).print(title, web.createPrintDocumentAdapter(title), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()); }
                    catch (RuntimeException e) { js("window.NavaraToast&&NavaraToast('Το κινητό δεν άνοιξε την εκτύπωση.')"); }
                }
            });
        }

        /** Νέα έκδοση της σελίδας από το GitHub, χωρίς νέο APK. */
        @JavascriptInterface public void update(final String version, final String files) {
            if (working) return;
            working = true;
            new Thread() {
                @Override public void run() {
                    String err = "";
                    try {
                        JSONObject j = new JSONObject(files);
                        Map<String, String> m = new HashMap<String, String>();
                        for (Iterator<String> i = j.keys(); i.hasNext(); ) { String k = i.next(); m.put(k, j.getString(k)); }
                        Web.install(dir, HOME, version, m);
                        root = Web.current(dir, bundled());
                        prefs.edit().putInt("boot", 1).apply();
                    } catch (Exception e) { err = "Η νέα έκδοση δεν κατέβηκε ολόκληρη και δεν άλλαξε τίποτα. Δοκίμασε ξανά σε λίγα λεπτά."; }
                    working = false;
                    done("NavaraUpdated", err);
                }
            }.start();
        }

        /** Νέο APK: το κατεβάζει, ελέγχει το αποτύπωμά του και ανοίγει την εγκατάσταση του Android. */
        @JavascriptInterface public void install(final String sha) {
            if (working) return;
            if (!getPackageManager().canRequestPackageInstalls()) {
                boolean ok = Main.this.launch(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                done("NavaraUpdated", ok ? "Επίτρεψε την εγκατάσταση από αυτή την εφαρμογή, γύρισε πίσω και πάτα ξανά Αναβάθμιση." : "Το κινητό δεν επιτρέπει εγκατάσταση από εδώ. Κατέβασε το APK από το GitHub.");
                return;
            }
            working = true;
            new Thread() {
                @Override public void run() {
                    String err = "";
                    try {
                        Web.write(new File(getCacheDir(), ApkProvider.NAME), Web.fetch(HOME + "apk/" + ApkProvider.NAME, sha));
                        if (!Main.this.launch(new Intent(Intent.ACTION_VIEW).setDataAndType(ApkProvider.URI, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))) err = "Δεν άνοιξε η εγκατάσταση του Android.";
                    } catch (Exception e) { err = "Το νέο APK δεν κατέβηκε. Δοκίμασε ξανά με internet."; }
                    working = false;
                    done("NavaraUpdated", err);
                }
            }.start();
        }
    }
}
