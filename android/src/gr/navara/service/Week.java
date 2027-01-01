package gr.navara.service;

import java.util.Calendar;
import java.util.TimeZone;

/** Υπολογισμός εβδομαδιαίας υπενθύμισης. Χωρίς κλάσεις Android, για να δοκιμάζεται και σε υπολογιστή. */
final class Week {
    private Week() {}

    /** Η επόμενη φορά μετά το now. day: 0 Κυριακή έως 6 Σάββατο. Κρατά την ίδια τοπική ώρα και στην αλλαγή ώρας. */
    static long next(long now, int day, int hour, TimeZone tz) {
        Calendar c = Calendar.getInstance(tz);
        c.setTimeInMillis(now);
        c.set(Calendar.HOUR_OF_DAY, hour);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        c.add(Calendar.DAY_OF_MONTH, (day + 1 - c.get(Calendar.DAY_OF_WEEK) + 7) % 7);
        if (c.getTimeInMillis() <= now) c.add(Calendar.DAY_OF_MONTH, 7);
        return c.getTimeInMillis();
    }

    /** Ημέρες από την τελευταία ένδειξη (YYYY-MM-DD), ή -1 αν δεν υπάρχει. */
    static int since(String date, long now, TimeZone tz) {
        if (date == null || !date.matches("\\d{4}-\\d\\d-\\d\\d")) return -1;
        Calendar a = Calendar.getInstance(tz), b = Calendar.getInstance(tz);
        b.setTimeInMillis(now);
        a.set(Integer.parseInt(date.substring(0, 4)), Integer.parseInt(date.substring(5, 7)) - 1, Integer.parseInt(date.substring(8)), 12, 0, 0);
        b.set(Calendar.HOUR_OF_DAY, 12);
        return (int) Math.round((b.getTimeInMillis() - a.getTimeInMillis()) / 864e5);
    }
}
