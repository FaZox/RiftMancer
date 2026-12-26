package com.riftmancer.app;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Envoie une image (planche de deck) à Discord : Discord s'ouvre sur son choix du salon.
 * Sans Discord, le menu de partage d'Android. Rien n'est envoyé sans l'utilisateur.
 */
@CapacitorPlugin(name = "RiftboundShare")
public class SharePlugin extends Plugin {
    private static final String DISCORD = "com.discord";

    @PluginMethod
    public void discord(PluginCall call) {
        String data = call.getString("data");
        String name = call.getString("name", "planche.png");
        if (data == null || data.isEmpty()) {
            call.reject("no-data");
            return;
        }
        try {
            File dir = new File(getContext().getCacheDir(), "partage");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("dossier de partage");
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete(); // un seul fichier gardé
            File file = new File(dir, new File(name).getName());
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(data, Base64.DEFAULT));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType("image/png")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(null, uri));
            boolean discord = true;
            try {
                getActivity().startActivity(new Intent(send).setPackage(DISCORD));
            } catch (ActivityNotFoundException e) {
                discord = false;
                getActivity().startActivity(Intent.createChooser(send, null));
            }
            JSObject o = new JSObject();
            o.put("discord", discord);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("share-failed", "share-failed", e);
        }
    }
}
