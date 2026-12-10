package pl.forge.trening;

import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** Grafika treningu: udostępnianie przez systemowe okno albo zapis w galerii (Obrazy/Forge). */
@CapacitorPlugin(name = "ShareImg")
public class ShareImgPlugin extends Plugin {
    private byte[] bytes(PluginCall call) {
        String d = call.getString("data", "");
        int i = d.indexOf(',');
        if (i >= 0) d = d.substring(i + 1);
        byte[] b = Base64.decode(d, Base64.DEFAULT);
        if (b.length < 100 || b.length > 15_000_000) throw new IllegalArgumentException("zły obraz");
        return b;
    }

    @PluginMethod
    public void share(PluginCall call) {
        try {
            byte[] b = bytes(call);
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (File o : old) o.delete();
            File f = new File(dir, "forge-trening.png");
            try (OutputStream os = new FileOutputStream(f)) { os.write(b); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("image/png");
            i.putExtra(Intent.EXTRA_STREAM, uri);
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent ch = Intent.createChooser(i, "Udostępnij trening");
            ch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getContext().startActivity(ch);
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        try {
            byte[] b = bytes(call);
            String name = "forge-" + System.currentTimeMillis() + ".png";
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) { call.reject("old_android"); return; }
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
            v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Forge");
            Uri uri = getContext().getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new Exception("brak miejsca");
            try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) { os.write(b); }
            JSObject r = new JSObject();
            r.put("ok", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }
}
