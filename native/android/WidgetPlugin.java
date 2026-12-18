package pl.forge.trening;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Most do JS dla widżetów.
 * sizes(): postawione widżety z rodzajem i rozmiarem w dp oraz gęstość ekranu.
 * render({items:[{id,a,b}], sw}): obrazki WebP (base64) na teraz i od poniedziałku (sw, ms), widżety odświeżają się od razu.
 * take(): czy aplikację otworzył przycisk widżetu (np. "start"); to samo przychodzi zdarzeniem "action".
 */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    private String pending = null;

    @Override
    public void load() {
        Intent i = getActivity() != null ? getActivity().getIntent() : null;
        grab(i);
    }

    @Override
    protected void handleOnNewIntent(Intent i) {
        super.handleOnNewIntent(i);
        if (grab(i)) {
            JSObject r = new JSObject();
            r.put("a", pending);
            notifyListeners("action", r);
            pending = null;
        }
    }

    private boolean grab(Intent i) {
        if (i == null) return false;
        String a = i.getStringExtra(WgCore.EXTRA);
        if (a == null) return false;
        i.removeExtra(WgCore.EXTRA);
        pending = a;
        return true;
    }

    @PluginMethod
    public void take(PluginCall call) {
        JSObject r = new JSObject();
        r.put("a", pending);
        pending = null;
        call.resolve(r);
    }

    @PluginMethod
    public void sizes(PluginCall call) {
        Context c = getContext();
        JSArray items = new JSArray();
        for (int id : WgCore.allIds(c)) {
            String k = WgCore.kindOf(c, id);
            int[] s = WgCore.size(c, id, k);
            JSObject o = new JSObject();
            o.put("id", id);
            o.put("kind", k);
            o.put("w", s[0]);
            o.put("h", s[1]);
            items.put(o);
        }
        JSObject r = new JSObject();
        r.put("items", items);
        r.put("density", c.getResources().getDisplayMetrics().density);
        call.resolve(r);
    }

    @PluginMethod
    public void render(PluginCall call) {
        Context c = getContext();
        try {
            JSONArray items = call.getArray("items");
            long sw = call.getLong("sw", Long.MAX_VALUE);
            android.content.SharedPreferences.Editor e = c.getSharedPreferences(WgCore.PREFS, Context.MODE_PRIVATE).edit();
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            for (int n = 0; items != null && n < items.length(); n++) {
                JSONObject it = items.getJSONObject(n);
                int id = it.getInt("id");
                write(WgCore.file(c, id, "a"), it.optString("a", ""));
                write(WgCore.file(c, id, "b"), it.optString("b", ""));
                e.putLong("sw_" + id, sw).commit();
                WgCore.update(c, m, id);
            }
            call.resolve();
        } catch (Exception ex) {
            call.reject("render", ex);
        }
    }

    private static void write(File f, String b64) throws Exception {
        if (b64 == null || b64.isEmpty()) { f.delete(); return; }
        File t = new File(f.getPath() + ".tmp");
        try (FileOutputStream o = new FileOutputStream(t)) { o.write(Base64.decode(b64, Base64.DEFAULT)); }
        if (!t.renameTo(f)) { f.delete(); t.renameTo(f); }
    }

    /** Dawny widżet tekstowy (do 4.14). Zostaje dla zgodności, nic już nie robi poza odświeżeniem. */
    @PluginMethod
    public void set(PluginCall call) {
        WgCore.updateAll(getContext());
        call.resolve();
    }
}
