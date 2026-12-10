package pl.forge.trening;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** Widżet na ekranie głównym: plan na dziś i postęp tygodnia. Dane zapisuje aplikacja (WidgetPlugin), dotknięcie otwiera Forge. */
public class ForgeWidget extends AppWidgetProvider {
    static final String PREFS = "forge_widget";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(c));
    }

    static RemoteViews views(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.forge_widget);
        v.setTextViewText(R.id.fw_big, p.getString("big", "Otwórz Forge"));
        v.setTextViewText(R.id.fw_sub, p.getString("sub", "Tu zobaczysz plan na dziś i cel tygodnia"));
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent();
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.fw_root, PendingIntent.getActivity(c, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, ForgeWidget.class));
        for (int id : ids) m.updateAppWidget(id, views(c));
    }
}
