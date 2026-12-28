package pl.forge.trening;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Most do JS: start/stop minutnika i odczyt końca przerwy (po +15 s albo Pomiń z ekranu blokady). */
@CapacitorPlugin(name = "RestTimer")
public class RestTimerPlugin extends Plugin {
    @PluginMethod
    public void start(PluginCall call) {
        Long end = call.getLong("end");
        if (end == null) { call.reject("brak end"); return; }
        RestTimer.prefs(getContext()).edit().putBoolean("quiet", Boolean.TRUE.equals(call.getBoolean("quiet", false))).apply();
        RestTimer.start(getContext(), end, call.getString("label", ""));
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        RestTimer.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void get(PluginCall call) {
        JSObject r = new JSObject();
        r.put("end", RestTimer.end(getContext()));
        r.put("skipped", RestTimer.prefs(getContext()).getLong("skipped", 0));
        call.resolve(r);
    }
}
