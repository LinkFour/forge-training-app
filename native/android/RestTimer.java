package pl.forge.trening;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/** Minutnik przerwy na ekranie blokady: odliczanie w powiadomieniu, przyciski +15 s i Pomiń, alarm na koniec. */
public final class RestTimer {
    static final String PREFS = "forge_rest", RUN = "rest_run", END_CH = "rest", END_Q = "rest_quiet";
    static final int RUN_ID = 4243, END_ID = 4242;
    static final String A_ADD = "pl.forge.trening.REST_ADD", A_SKIP = "pl.forge.trening.REST_SKIP", A_END = "pl.forge.trening.REST_END";

    private RestTimer() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    static long end(Context c) { return prefs(c).getLong("end", 0); }
    static String label(Context c) { return prefs(c).getString("label", ""); }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(RUN) == null) {
            NotificationChannel ch = new NotificationChannel(RUN, "Odliczanie przerwy", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Odliczanie przerwy między seriami na ekranie blokady");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(END_CH) == null) {
            NotificationChannel ch = new NotificationChannel(END_CH, "Koniec przerwy", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Powiadomienie, gdy przerwa między seriami się kończy");
            ch.enableVibration(true);
            nm.createNotificationChannel(ch);
        }
        // wyciszone w aplikacji: ta sama informacja i wibracja, bez dźwięku
        if (nm.getNotificationChannel(END_Q) == null) {
            NotificationChannel ch = new NotificationChannel(END_Q, "Koniec przerwy bez dźwięku", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Używane, gdy dźwięki w Forge są wyłączone");
            ch.setSound(null, null);
            ch.enableVibration(true);
            nm.createNotificationChannel(ch);
        }
    }

    static PendingIntent broadcast(Context c, String action, int code) {
        Intent i = new Intent(c, RestReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent openApp(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent();
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void start(Context c, long end, String label) {
        prefs(c).edit().putLong("end", end).putString("label", label == null ? "" : label).apply();
        NotificationManagerCompat.from(c).cancel(END_ID);
        show(c);
        alarm(c, end);
    }

    static void add(Context c, long ms) {
        long now = System.currentTimeMillis(), e = Math.max(end(c), now) + ms;
        start(c, e, label(c));
    }

    static void stop(Context c) {
        prefs(c).edit().putLong("end", 0).apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.cancel(broadcast(c, A_END, 3));
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        nm.cancel(RUN_ID);
        nm.cancel(END_ID);
    }

    static void show(Context c) {
        channels(c);
        long e = end(c);
        String l = label(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, RUN)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("Przerwa")
            .setContentText(l.isEmpty() ? "Następna seria za chwilę" : "Następna: " + l)
            .setWhen(e).setShowWhen(true).setUsesChronometer(true)
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(c))
            .addAction(0, "+15 s", broadcast(c, A_ADD, 1))
            .addAction(0, "Pomiń", broadcast(c, A_SKIP, 2));
        if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true);
        long left = e - System.currentTimeMillis();
        if (left > 0) b.setTimeoutAfter(left + 1000);
        try { NotificationManagerCompat.from(c).notify(RUN_ID, b.build()); } catch (SecurityException ignored) {}
    }

    static void alarm(Context c, long at) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = broadcast(c, A_END, 3);
        am.cancel(pi);
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (SecurityException ex) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    static void finish(Context c) {
        channels(c);
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        nm.cancel(RUN_ID);
        String l = label(c);
        boolean quiet = prefs(c).getBoolean("quiet", false);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, quiet ? END_Q : END_CH)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("Przerwa skończona")
            .setContentText(l.isEmpty() ? "Czas na następną serię" : "Następna seria: " + l)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(quiet ? NotificationCompat.DEFAULT_VIBRATE | NotificationCompat.DEFAULT_LIGHTS : NotificationCompat.DEFAULT_ALL)
            .setAutoCancel(true)
            .setContentIntent(openApp(c));
        try { nm.notify(END_ID, b.build()); } catch (SecurityException ignored) {}
    }
}
