package gr.navara.service;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.TimeZone;

public class WeekTest {
    static final ZoneId Z = ZoneId.of("Europe/Athens");
    static void next(String now, int day, int hour, String want) {
        String got = java.time.Instant.ofEpochMilli(Week.next(at(now), day, hour, TimeZone.getTimeZone(Z))).atZone(Z).toLocalDateTime().toString();
        if (!got.equals(want)) throw new AssertionError(now + ": " + got + " αντί " + want);
    }
    static long at(String s) { return ZonedDateTime.of(java.time.LocalDateTime.parse(s), Z).toInstant().toEpochMilli(); }
    static void since(String d, String now, int want) { int g = Week.since(d, at(now), TimeZone.getTimeZone(Z)); if (g != want) throw new AssertionError(d + " " + g); }
    public static void main(String[] a) {
        next("2027-01-01T12:00", 6, 10, "2027-01-02T10:00");
        next("2027-01-02T09:59", 6, 10, "2027-01-02T10:00");
        next("2027-01-02T10:00", 6, 10, "2027-01-09T10:00");
        next("2027-01-01T12:00", 0, 19, "2027-01-03T19:00");
        next("2027-12-31T23:00", 5, 8, "2028-01-07T08:00");
        next("2027-03-27T11:00", 6, 10, "2027-04-03T10:00"); // αλλαγή ώρας στις 28/3
        since("2027-01-01", "2027-01-09T00:30", 8);
        since("2027-01-09", "2027-01-09T23:30", 0);
        since("", "2027-01-09T23:30", -1);
        System.out.println("OK");
    }
}
