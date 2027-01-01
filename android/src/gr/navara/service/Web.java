package gr.navara.service;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Αρχεία της σελίδας: έλεγχος, λήψη και αλλαγή έκδοσης. Χωρίς κλάσεις Android, για να δοκιμάζεται και σε υπολογιστή. */
final class Web {
    private static final Pattern PATH = Pattern.compile("[a-z0-9-]+(/[a-z0-9-]+)*(\\.[a-z0-9]+)+");
    private static final Pattern VERSION = Pattern.compile("\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}");
    private static final Pattern VERSION_JSON = Pattern.compile("\"version\"\\s*:\\s*\"([^\"]*)\"");

    private Web() {}

    static boolean okPath(String p) { return p != null && PATH.matcher(p).matches(); }
    static boolean okVersion(String v) { return v != null && VERSION.matcher(v).matches(); }

    static String versionOf(String json) {
        Matcher m = VERSION_JSON.matcher(json);
        return m.find() && okVersion(m.group(1)) ? m.group(1) : "0.0.0";
    }

    /** Αριθμητική σύγκριση: 1.10.0 είναι νεότερη από 1.9.0. */
    static boolean newer(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < 3; i++) {
            int p = Integer.parseInt(x[i]), q = Integer.parseInt(y[i]);
            if (p != q) return p > q;
        }
        return false;
    }

    static String mime(String p) {
        String e = p.substring(p.lastIndexOf('.') + 1);
        switch (e) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "png": return "image/png";
            case "woff2": return "font/woff2";
            default: return "application/octet-stream";
        }
    }

    static byte[] read(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toByteArray();
        } finally { in.close(); }
    }

    static void write(File f, byte[] b) throws IOException {
        File d = f.getParentFile();
        if (!d.isDirectory() && !d.mkdirs()) throw new IOException("mkdir");
        FileOutputStream o = new FileOutputStream(f);
        try { o.write(b); o.getFD().sync(); } finally { o.close(); }
    }

    static String sha(byte[] b) {
        try {
            StringBuilder s = new StringBuilder();
            for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) s.append(Character.forDigit((x >> 4) & 15, 16)).append(Character.forDigit(x & 15, 16));
            return s.toString();
        } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    /** Κατεβάζει και δέχεται το αρχείο μόνο αν έχει το αναμενόμενο αποτύπωμα. */
    static byte[] fetch(String url, String sha) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url + "?v=" + sha.substring(0, 12)).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("http " + c.getResponseCode());
            byte[] b = read(c.getInputStream());
            if (!sha(b).equals(sha)) throw new IOException("sha");
            return b;
        } finally { c.disconnect(); }
    }

    static void wipe(File f) {
        File[] l = f.listFiles();
        if (l != null) for (File x : l) wipe(x);
        f.delete();
    }

    /** Η νέα έκδοση μπαίνει σε λειτουργία μόνο αφού κατέβουν σωστά όλα τα αρχεία της. */
    static void install(File dir, String base, String version, Map<String, String> files) throws IOException {
        if (!okVersion(version) || !files.containsKey("index.html") || !files.containsKey("app.js")) throw new IOException("files");
        for (Map.Entry<String, String> e : files.entrySet()) if (!okPath(e.getKey()) || !e.getValue().matches("[0-9a-f]{64}")) throw new IOException("files");
        File tmp = new File(dir, "tmp"), to = new File(dir, version);
        wipe(tmp);
        for (Map.Entry<String, String> e : files.entrySet()) write(new File(tmp, e.getKey()), fetch(base + e.getKey(), e.getValue()));
        wipe(to);
        if (!tmp.renameTo(to)) throw new IOException("rename");
        File p = new File(dir, "current.tmp");
        write(p, version.getBytes("UTF-8"));
        if (!p.renameTo(new File(dir, "current"))) throw new IOException("rename");
    }

    /** Ο φάκελος της ληφθείσας έκδοσης, ή null όταν ισχύει αυτή που έχει μέσα το APK. */
    static File current(File dir, String bundled) {
        try {
            String v = new String(read(new FileInputStream(new File(dir, "current"))), "UTF-8").trim();
            File d = new File(dir, v);
            if (okVersion(v) && newer(v, bundled) && new File(d, "index.html").isFile()) return d;
        } catch (IOException e) { /* δεν έχει γίνει αναβάθμιση */ }
        return null;
    }

    static void clean(File dir, File keep) {
        File[] l = dir.listFiles();
        if (l != null) for (File x : l) if (!x.equals(keep) && !(keep != null && x.getName().equals("current"))) wipe(x);
    }
}
