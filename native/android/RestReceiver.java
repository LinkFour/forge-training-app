package pl.forge.trening;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Przyciski w powiadomieniu (+15 s, Pomiń) i alarm końca przerwy. Działa bez otwierania aplikacji. */
public class RestReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (a == null || RestTimer.end(c) == 0) return;
        if (RestTimer.A_ADD.equals(a)) RestTimer.add(c, 15000);
        else if (RestTimer.A_SKIP.equals(a)) { RestTimer.prefs(c).edit().putLong("end", System.currentTimeMillis() - 1).apply(); RestTimer.stop(c); RestTimer.prefs(c).edit().putLong("skipped", System.currentTimeMillis()).apply(); }
        else if (RestTimer.A_END.equals(a)) RestTimer.finish(c);
    }
}
