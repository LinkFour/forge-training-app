package pl.forge.trening;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

/** Średni widżet (4×2): ten tydzień, seria i następny trening. Ta sama klasa co dawny widżet tekstowy, więc postawione widżety zostają. */
public class ForgeWidget extends AppWidgetProvider {
    static final String PREFS = WgCore.PREFS;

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

    static void updateAll(Context c) {
        WgCore.updateAll(c);
    }
}
