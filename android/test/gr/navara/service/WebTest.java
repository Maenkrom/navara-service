package gr.navara.service;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.Map;

/** Δοκιμή λήψης έκδοσης: ό,τι δεν κατεβαίνει σωστά δεν αλλάζει τίποτα. */
public class WebTest {
    static void ok(boolean b, String m) { if (!b) throw new AssertionError(m); }
    interface Run { void run() throws Exception; }
    static void fails(Run r, String m) { try { r.run(); } catch (Exception e) { return; } throw new AssertionError("έπρεπε να αποτύχει: " + m); }

    public static void main(String[] x) throws Exception {
        final Map<String, byte[]> site = new HashMap<>();
        HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        s.createContext("/", q -> { byte[] b = site.get(q.getRequestURI().getPath().substring(1)); q.sendResponseHeaders(b == null ? 404 : 200, b == null ? -1 : b.length); if (b != null) q.getResponseBody().write(b); q.close(); });
        s.start();
        final String base = "http://127.0.0.1:" + s.getAddress().getPort() + "/";
        final File dir = new File(Files.createTempDirectory("web").toFile(), "web");
        Map<String, String> f = new HashMap<>();
        for (String n : new String[] { "index.html", "app.js", "icons/icon-192.png" }) { byte[] b = ("αρχείο " + n).getBytes("UTF-8"); site.put(n, b); f.put(n, Web.sha(b)); }

        ok(Web.current(dir, "1.1.0") == null, "χωρίς αναβάθμιση");
        Web.install(dir, base, "1.10.0", f);
        File c = Web.current(dir, "1.9.0");
        ok(c != null && c.getName().equals("1.10.0") && new File(c, "icons/icon-192.png").isFile(), "1.10.0 νεότερη από 1.9.0");
        ok(Web.current(dir, "1.10.0") == null && Web.current(dir, "2.0.0") == null, "κερδίζει το νεότερο APK");

        site.put("app.js", "αλλοιωμένο".getBytes("UTF-8"));
        fails(() -> Web.install(dir, base, "1.11.0", f), "λάθος αποτύπωμα");
        site.remove("app.js");
        fails(() -> Web.install(dir, base, "1.11.0", f), "404");
        ok(Web.current(dir, "1.1.0").getName().equals("1.10.0"), "μένει η προηγούμενη");
        for (String p : new String[] { "../x.js", "/etc/x", "a/../../x.js", "A.js", "a\\b.js", ".a.js", "" }) ok(!Web.okPath(p), p);
        for (String p : f.keySet()) ok(Web.okPath(p), p);
        Map<String, String> bad = new HashMap<>(f); bad.put("../x.js", f.get("index.html"));
        fails(() -> Web.install(dir, base, "1.11.0", bad), "διαδρομή εκτός φακέλου");
        fails(() -> Web.install(dir, base, "../1", f), "κακή έκδοση");
        fails(() -> Web.install(dir, base, "1.12.0", new HashMap<>()), "χωρίς αρχεία");

        Web.clean(dir, Web.current(dir, "1.1.0"));
        ok(Web.current(dir, "1.1.0") != null && dir.listFiles().length == 2, "καθάρισμα κρατά την τρέχουσα");
        Web.clean(dir, null);
        ok(dir.listFiles().length == 0, "καθάρισμα μετά από νέο APK");
        ok(Web.versionOf("{ \"version\": \"1.2.3\" }").equals("1.2.3") && Web.versionOf("x").equals("0.0.0"), "ανάγνωση έκδοσης");
        s.stop(0);
        System.out.println("OK");
    }
}
