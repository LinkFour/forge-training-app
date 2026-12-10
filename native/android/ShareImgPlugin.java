package pl.forge.trening;

import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/** Grafika treningu: udostępnianie przez systemowe okno albo zapis w galerii (Obrazy/Forge). */
@CapacitorPlugin(name = "ShareImg")
public class ShareImgPlugin extends Plugin {
    private ArrayList<byte[]> images(PluginCall call) throws Exception {
        ArrayList<byte[]> out = new ArrayList<>();
        JSArray items = call.getArray("items");
        if (items == null) throw new IllegalArgumentException("brak obrazów");
        for (int i = 0; i < items.length() && i < 10; i++) {
            String d = items.getString(i);
            int c = d.indexOf(',');
            if (c >= 0) d = d.substring(c + 1);
            byte[] b = Base64.decode(d, Base64.DEFAULT);
            if (b.length < 100 || b.length > 15_000_000) throw new IllegalArgumentException("zły obraz");
            out.add(b);
        }
        if (out.isEmpty()) throw new IllegalArgumentException("brak obrazów");
        return out;
    }

    @PluginMethod
    public void share(PluginCall call) {
        try {
            ArrayList<byte[]> imgs = images(call);
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (File o : old) o.delete();
            ArrayList<Uri> uris = new ArrayList<>();
            for (int i = 0; i < imgs.size(); i++) {
                File f = new File(dir, "forge-" + (i + 1) + ".png");
                try (OutputStream os = new FileOutputStream(f)) { os.write(imgs.get(i)); }
                uris.add(FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f));
            }
            Intent i;
            if (uris.size() == 1) {
                i = new Intent(Intent.ACTION_SEND);
                i.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            } else {
                i = new Intent(Intent.ACTION_SEND_MULTIPLE);
                i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            }
            i.setType("image/png");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent ch = Intent.createChooser(i, "Udostępnij");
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
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) { call.reject("old_android"); return; }
            ArrayList<byte[]> imgs = images(call);
            for (int k = 0; k < imgs.size(); k++) {
            byte[] b = imgs.get(k);
            String name = "forge-" + System.currentTimeMillis() + "-" + (k + 1) + ".png";
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
            v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Forge");
            Uri uri = getContext().getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new Exception("brak miejsca");
            try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) { os.write(b); }
            }
            JSObject r = new JSObject();
            r.put("ok", true);
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }
}
