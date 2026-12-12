package com.cma.delivery;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * The web app's side of PaymentListenerService: is reading notifications
 * allowed, open the setting, take the captured payment notifications, and a
 * live "payment" event while the app is open. See src/utils/incomingPayments.js.
 */
@CapacitorPlugin(name = "PaymentListener")
public class PaymentListenerPlugin extends Plugin {

    private static volatile PaymentListenerPlugin active;
    private static volatile boolean foreground;

    @Override
    public void load() {
        active = this;
        foreground = true;
    }

    @Override
    protected void handleOnResume() {
        active = this;
        foreground = true;
    }

    @Override
    protected void handleOnPause() {
        foreground = false;
    }

    @Override
    protected void handleOnDestroy() {
        if (active == this) active = null;
        foreground = false;
    }

    /** Sends a captured notification to the open app. False when the app isn't on screen. */
    static boolean deliver(JSONObject item) {
        PaymentListenerPlugin plugin = active;
        if (plugin == null || !foreground) return false;
        try {
            plugin.notifyListeners("payment", JSObject.fromJSONObject(item), true);
            return true;
        } catch (JSONException e) {
            return false;
        }
    }

    private boolean enabled() {
        Context context = getContext();
        return NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.getPackageName());
    }

    @PluginMethod
    public void isEnabled(PluginCall call) {
        JSObject result = new JSObject();
        result.put("enabled", enabled());
        call.resolve(result);
    }

    /** Opens Android's "Notification access" setting for this app. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Context context = getContext();
        Intent intent;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
            intent.putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                new ComponentName(context, PaymentListenerService.class).flattenToString());
        } else {
            intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        try {
            context.startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(fallback);
        }
        call.resolve();
    }

    /** { items }: captured notifications not yet taken by the app. */
    @PluginMethod
    public void getQueue(PluginCall call) {
        call.resolve(listOf(PaymentListenerService.KEY_QUEUE));
    }

    /** { items }: the last few captured, for the "what does GPay send" screen. */
    @PluginMethod
    public void getRecent(PluginCall call) {
        call.resolve(listOf(PaymentListenerService.KEY_RECENT));
    }

    /** { ids }: the app has these now; drop them from the queue. */
    @PluginMethod
    public void ack(PluginCall call) {
        JSArray ids = call.getArray("ids");
        Set<String> drop = new HashSet<>();
        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) drop.add(ids.optString(i));
        }

        synchronized (PaymentListenerService.class) {
            SharedPreferences prefs = prefs();
            JSONArray queue = PaymentListenerService.array(prefs, PaymentListenerService.KEY_QUEUE);
            JSONArray kept = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject item = queue.optJSONObject(i);
                if (item != null && !drop.contains(item.optString("id"))) kept.put(item);
            }
            prefs.edit().putString(PaymentListenerService.KEY_QUEUE, kept.toString()).apply();
        }
        call.resolve();
    }

    @PluginMethod
    public void clearRecent(PluginCall call) {
        prefs().edit().remove(PaymentListenerService.KEY_RECENT).apply();
        call.resolve();
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PaymentListenerService.PREFS, Context.MODE_PRIVATE);
    }

    private JSObject listOf(String key) {
        JSObject result = new JSObject();
        try {
            result.put("items", new JSArray(PaymentListenerService.array(prefs(), key).toString()));
        } catch (JSONException e) {
            result.put("items", new JSArray());
        }
        return result;
    }
}
