package pl.forge.trening;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

/** Mały widżet (2×2): seria tygodni z płomieniem i postęp tygodnia. */
public class ForgeWidgetS extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) WgCore.update(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        WgCore.update(c, m, id);
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        WgCore.deleted(c, ids);
    }

}
