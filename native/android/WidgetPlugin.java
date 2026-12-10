package pl.forge.trening;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Most do JS: aplikacja przekazuje teksty widżetu, widżet odświeża się od razu. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void set(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(ForgeWidget.PREFS, Context.MODE_PRIVATE).edit()
            .putString("big", call.getString("big", ""))
            .putString("sub", call.getString("sub", ""))
            .apply();
        ForgeWidget.updateAll(c);
        call.resolve();
    }
}
