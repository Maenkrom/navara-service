package gr.navara.service;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.TimeZone;

/** Εβδομαδιαία υπενθύμιση χιλιομέτρων. Δουλεύει χωρίς internet, και ξαναμπαίνει μετά από επανεκκίνηση ή αναβάθμιση. */
public class Remind extends BroadcastReceiver {
    private static final String TICK = "gr.navara.service.TICK", CHANNEL = "km";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("remind", Context.MODE_PRIVATE); }

    static boolean allowed(Context c) { return c.getSystemService(NotificationManager.class).areNotificationsEnabled(); }

    static void set(Context c, int day, int hour, String last) {
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e = p.edit().putInt("day", day).putInt("hour", hour).putString("last", last);
        if (day != p.getInt("day", -1) || hour != p.getInt("hour", 10)) e.remove("due");
        e.commit();
        check(c);
    }

    /** Δείχνει την υπενθύμιση αν πέρασε η ώρα της (και όταν το κινητό ήταν κλειστό), και βάζει την επόμενη. */
    static synchronized void check(Context c) {
        SharedPreferences p = prefs(c);
        int day = p.getInt("day", -1);
        long now = System.currentTimeMillis(), due = p.getLong("due", 0);
        if (day >= 0 && due > 0 && now >= due) {
            int n = Week.since(p.getString("last", ""), now, TimeZone.getDefault());
            if (n < 0 || n >= 3) show(c, n);
        }
        PendingIntent i = PendingIntent.getBroadcast(c, 1, new Intent(c, Remind.class).setAction(TICK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager a = c.getSystemService(AlarmManager.class);
        a.cancel(i);
        if (day < 0) return;
        due = Week.next(now, day, p.getInt("hour", 10), TimeZone.getDefault());
        p.edit().putLong("due", due).commit();
        // Με δικό μας περιθώριο μισής ώρας. Αλλιώς το Android δίνει 75% του χρόνου αναμονής, δηλαδή μέχρι 5 ημέρες καθυστέρηση.
        a.setWindow(AlarmManager.RTC_WAKEUP, due, 30 * 60000L, i);
    }

    @Override public void onReceive(Context c, Intent in) { check(c); }

    private static void show(Context c, int n) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(CHANNEL, "Υπενθύμιση χιλιομέτρων", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, 2, new Intent(c, Main.class).setAction("odo").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        m.notify(1, new Notification.Builder(c, CHANNEL).setSmallIcon(R.ICON).setColor(0xff14222e).setContentTitle("Πόσα χιλιόμετρα γράφει το Navara;")
            .setContentText(n < 0 ? "Πάτα για να τα γράψεις." : "Η τελευταία ένδειξη είναι πριν από " + n + " ημέρες. Πάτα για να τα γράψεις.").setContentIntent(open).setAutoCancel(true).build());
    }

    /** Το εικονίδιο, με σταθερό αριθμό από το res/values/public.xml. */
    static final class R { static final int ICON = 0x7f050000; }
}
