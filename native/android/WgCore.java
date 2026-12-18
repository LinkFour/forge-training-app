package pl.forge.trening;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;

/**
 * Wspólny kod trzech widżetów (mały, średni, duży). Obrazki rysuje aplikacja (wgDraw w index.html) w rozmiarze widżetu
 * i zapisuje przez WidgetPlugin.render: wersję na teraz (a) i od najbliższego poniedziałku (b).
 * Widżet sam wybiera wersję po godzinie, więc nowy tydzień nie pokazuje starego postępu, nawet gdy aplikacja jest zamknięta.
 */
public final class WgCore {
    static final String PREFS = "forge_widget";
    static final String EXTRA = "forge_wg";

    private WgCore() {}

    static String kindOf(Context c, int id) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        android.appwidget.AppWidgetProviderInfo i = m.getAppWidgetInfo(id);
        String cls = i != null && i.provider != null ? i.provider.getClassName() : "";
        if (cls.endsWith("ForgeWidgetS")) return "s";
        if (cls.endsWith("ForgeWidgetL")) return "l";
        return "m";
    }

    static File file(Context c, int id, String v) {
        return new File(c.getFilesDir(), "wg_" + id + "_" + v + ".webp");
    }

    static PendingIntent open(Context c, int req, String action) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent();
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (action != null) i.putExtra(EXTRA, action);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static RemoteViews views(Context c, int id, String kind) {
        int layout = "s".equals(kind) ? R.layout.fw_s : "l".equals(kind) ? R.layout.fw_l : R.layout.fw_m;
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long sw = p.getLong("sw_" + id, Long.MAX_VALUE);
        File f = file(c, id, System.currentTimeMillis() >= sw ? "b" : "a");
        if (!f.exists()) f = file(c, id, "a");
        Bitmap b = f.exists() ? BitmapFactory.decodeFile(f.getAbsolutePath()) : null;
        if (b != null) {
            v.setImageViewBitmap(R.id.fw_img, b);
            v.setViewVisibility(R.id.fw_img, View.VISIBLE);
            v.setViewVisibility(R.id.fw_empty, View.GONE);
        } else {
            v.setViewVisibility(R.id.fw_img, View.GONE);
            v.setViewVisibility(R.id.fw_empty, View.VISIBLE);
        }
        v.setOnClickPendingIntent(R.id.fw_root, open(c, 7000 + id % 1000, null));
        if (!"s".equals(kind) && b != null) v.setOnClickPendingIntent(R.id.fw_go, open(c, 8000 + id % 1000, "start"));
        return v;
    }

    static void update(Context c, AppWidgetManager m, int id) {
        m.updateAppWidget(id, views(c, id, kindOf(c, id)));
    }

    static int[] allIds(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] a = m.getAppWidgetIds(new ComponentName(c, ForgeWidgetS.class));
        int[] b = m.getAppWidgetIds(new ComponentName(c, ForgeWidget.class));
        int[] d = m.getAppWidgetIds(new ComponentName(c, ForgeWidgetL.class));
        int[] r = new int[a.length + b.length + d.length];
        System.arraycopy(a, 0, r, 0, a.length);
        System.arraycopy(b, 0, r, a.length, b.length);
        System.arraycopy(d, 0, r, a.length + b.length, d.length);
        return r;
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : allIds(c)) update(c, m, id);
    }

    /** Rozmiar widżetu w dp, w pionie telefonu: szerokość minimalna, wysokość maksymalna. */
    static int[] size(Context c, int id, String kind) {
        Bundle o = AppWidgetManager.getInstance(c).getAppWidgetOptions(id);
        int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        if (w <= 0 || h <= 0) {
            if ("s".equals(kind)) { w = 160; h = 160; }
            else if ("l".equals(kind)) { w = 330; h = 330; }
            else { w = 330; h = 160; }
        }
        return new int[] { w, h };
    }

    static void deleted(Context c, int[] ids) {
        SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        for (int id : ids) {
            file(c, id, "a").delete();
            file(c, id, "b").delete();
            e.remove("sw_" + id);
        }
        e.apply();
    }
}
