package com.cma.delivery;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

/**
 * Sends a file straight to one WhatsApp chat: opens the chat for `phone`
 * (country code + number, digits only) with the file attached.
 * Uses WhatsApp's "jid" extra (widely used, not officially documented).
 * Tries WhatsApp, then WhatsApp Business; rejects with NOT_INSTALLED if neither opens.
 */
@CapacitorPlugin(name = "WhatsAppShare")
public class WhatsAppSharePlugin extends Plugin {

    private static final String[] PACKAGES = { "com.whatsapp", "com.whatsapp.w4b" };

    @PluginMethod
    public void shareFile(PluginCall call) {
        String path = call.getString("path");
        String phone = call.getString("phone", "").replaceAll("[^0-9]", "");
        String mimeType = call.getString("mimeType", "application/pdf");

        if (path == null || path.isEmpty() || phone.isEmpty()) {
            call.reject("path and phone are required", "BAD_INPUT");
            return;
        }

        Uri fileUri = Uri.parse(path);
        File file = new File(fileUri.getPath() != null ? fileUri.getPath() : path);

        if (!file.exists()) {
            call.reject("File not found", "NO_FILE");
            return;
        }

        Uri contentUri;
        try {
            contentUri = FileProvider.getUriForFile(
                getContext(), getContext().getPackageName() + ".fileprovider", file);
        } catch (IllegalArgumentException error) {
            call.reject("File can't be shared", "NO_FILE", error);
            return;
        }

        for (String pkg : PACKAGES) {
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType(mimeType);
            intent.setPackage(pkg);
            intent.putExtra(Intent.EXTRA_STREAM, contentUri);
            intent.putExtra("jid", phone + "@s.whatsapp.net");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

            try {
                getActivity().startActivity(intent);
                JSObject result = new JSObject();
                result.put("app", pkg);
                call.resolve(result);
                return;
            } catch (ActivityNotFoundException ignored) {
                // Not installed: try the next WhatsApp app.
            }
        }

        call.reject("WhatsApp is not installed", "NOT_INSTALLED");
    }
}
