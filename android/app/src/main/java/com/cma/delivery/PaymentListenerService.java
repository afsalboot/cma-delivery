package com.cma.delivery;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Watches the notifications of GPay, GPay for Business, PhonePe, Paytm and the
 * SMS apps (bank SMS) for money coming in. Only notifications that say money
 * came in are kept; OTPs, debits, bills and offers are dropped before saving.
 *
 * It does not decide anything: it saves the text in a small queue on the phone
 * and hands it to the web app (PaymentListenerPlugin), which reads it and asks
 * who paid (src/lib/paymentNotice.js, src/utils/incomingPayments.js).
 * When the app is in the background it also shows "₹480 received · Tap to
 * choose who paid", which opens the Payments to check page.
 */
public class PaymentListenerService extends NotificationListenerService {

    static final String PREFS = "payment_listener";
    static final String KEY_QUEUE = "queue";
    static final String KEY_RECENT = "recent";
    static final String KEY_SEEN = "seen";
    static final int QUEUE_MAX = 40;
    static final int RECENT_MAX = 15;
    static final int SEEN_MAX = 60;

    static final String CHANNEL_ID = "incoming-payments";
    static final int NOTIFY_ID = 7003;

    static final Set<String> PAYMENT_APPS = new HashSet<>(Arrays.asList(
        "com.google.android.apps.nbu.paisa.user",      // GPay
        "com.google.android.apps.nbu.paisa.merchant",  // GPay for Business
        "com.phonepe.app",
        "net.one97.paytm"
    ));

    // Bank SMS arrive as notifications of the phone's SMS app.
    static final Set<String> SMS_APPS = new HashSet<>(Arrays.asList(
        "com.google.android.apps.messaging",
        "com.samsung.android.messaging",
        "com.android.mms",
        "com.android.messaging",
        "com.oneplus.mms",
        "com.coloros.mms",
        "com.miui.smsextra",
        "com.truecaller"
    ));

    static final Pattern AMOUNT = Pattern.compile("(?:₹|\\bRs\\.?|\\bINR)\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)", Pattern.CASE_INSENSITIVE);
    // Same words as INCOMING / NOT_INCOMING in src/lib/paymentNotice.js: keep the two in step.
    static final Pattern INCOMING = Pattern.compile(
        "\\b(received|credited|credit(?:ed)? (?:of|with)|paid you|sent you|has sent|deposited|added to your|money in)\\b",
        Pattern.CASE_INSENSITIVE);
    // Money out, OTPs, or not a payment at all: these are never stored.
    static final Pattern OUTGOING = Pattern.compile(
        "\\b(debited|debit(?:ed)? (?:of|with)|you paid|paid to|sent to|you sent|spent|withdrawn|withdrawal|requested|requesting|request(?:ed)? (?:money|₹|rs)|collect request|otp|one time password|failed|declined|unsuccessful|reversed|refund(?:ed)?|cashback|reward|offer|due on|bill (?:of|for)|recharge|emi|autopay|mandate|balance is|bal:?\\s|avl bal)\\b",
        Pattern.CASE_INSENSITIVE);
    // A bank code on its own ("123456 is your code", "verification code 4821").
    static final Pattern SECRET = Pattern.compile(
        "\\b(otp|one[ -]time|passcode|password|verification code|security code|auth(?:entication)? code)\\b",
        Pattern.CASE_INSENSITIVE);
    static final Pattern FROM_NAME = Pattern.compile("\\bfrom\\s+(?:(?:mr|mrs|ms|dr)\\.?\\s+)?([A-Za-z][A-Za-z .]{1,40}?)(?=\\s+(?:on|via|to|upi|ref|at)\\b|[.,(]|$)", Pattern.CASE_INSENSITIVE | Pattern.MULTILINE);
    // GPay: "MR Afsal Rahman C A paid you ₹1.00" (the body "Payment from slice" is only the app they used).
    static final Pattern PAID_YOU = Pattern.compile("^\\s*(?:(?:mr|mrs|ms|dr)\\.?\\s+)?([A-Za-z][A-Za-z .]{1,40}?)\\s+(?:paid you|sent you|has sent you|has paid you)\\b", Pattern.CASE_INSENSITIVE);

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            handle(sbn);
        } catch (Exception ignored) {
            // A bad notification must never crash the listener.
        }
    }

    private void handle(StatusBarNotification sbn) throws JSONException {
        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName())) return;
        if (!PAYMENT_APPS.contains(pkg) && !SMS_APPS.contains(pkg)) return;

        Notification notification = sbn.getNotification();
        if (notification == null) return;
        if ((notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

        Bundle extras = notification.extras;
        if (extras == null) return;

        String title = text(extras.getCharSequence(Notification.EXTRA_TITLE));
        String body = text(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
        if (body.isEmpty()) body = text(extras.getCharSequence(Notification.EXTRA_TEXT));
        CharSequence[] lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
        if (body.isEmpty() && lines != null && lines.length > 0) body = text(lines[lines.length - 1]);

        String all = title + "\n" + body;
        if (!AMOUNT.matcher(all).find()) return;
        // Only money coming in is kept. OTPs, debits, bills and offers are dropped
        // here, before anything is saved, so they never sit on the phone.
        if (!looksIncoming(all)) return;

        // The same notification is often posted again (updated, re-shown).
        String id = Integer.toHexString((pkg + "|" + title + "|" + body).hashCode());
        Context context = getApplicationContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS, MODE_PRIVATE);
        JSONArray seen = array(prefs, KEY_SEEN);
        for (int i = 0; i < seen.length(); i++) {
            if (id.equals(seen.optString(i))) return;
        }

        JSONObject item = new JSONObject();
        item.put("id", id + "-" + sbn.getPostTime());
        item.put("pkg", pkg);
        item.put("title", title);
        item.put("text", body);
        item.put("postTime", sbn.getPostTime());

        synchronized (PaymentListenerService.class) {
            seen.put(id);
            prefs.edit()
                .putString(KEY_SEEN, trim(seen, SEEN_MAX).toString())
                .putString(KEY_QUEUE, trim(array(prefs, KEY_QUEUE).put(item), QUEUE_MAX).toString())
                .putString(KEY_RECENT, trim(array(prefs, KEY_RECENT).put(item), RECENT_MAX).toString())
                .apply();
        }

        boolean delivered = PaymentListenerPlugin.deliver(item);
        if (!delivered) {
            notifyPayment(context, all);
        }
    }

    static boolean looksIncoming(String all) {
        return INCOMING.matcher(all).find()
            && !OUTGOING.matcher(all).find()
            && !SECRET.matcher(all).find();
    }

    /** Clears messages that older versions saved (OTPs, debits) from the phone. */
    @Override
    public void onListenerConnected() {
        try {
            SharedPreferences prefs = getApplicationContext().getSharedPreferences(PREFS, MODE_PRIVATE);
            synchronized (PaymentListenerService.class) {
                prefs.edit()
                    .putString(KEY_QUEUE, onlyIncoming(array(prefs, KEY_QUEUE)).toString())
                    .putString(KEY_RECENT, onlyIncoming(array(prefs, KEY_RECENT)).toString())
                    .apply();
            }
        } catch (Exception ignored) {
            // Never stop the listener over a cleanup.
        }
    }

    static JSONArray onlyIncoming(JSONArray items) {
        JSONArray kept = new JSONArray();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            String all = item.optString("title") + "\n" + item.optString("text");
            if (looksIncoming(all)) kept.put(item);
        }
        return kept;
    }

    /** "₹480 received from SHAFEEQ P · Tap to choose who paid". */
    private static void notifyPayment(Context context, String all) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Payments to check", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("When GPay money comes in, to mark who paid");
            manager.createNotificationChannel(channel);
        }

        Matcher amount = AMOUNT.matcher(all);
        String money = amount.find() ? "₹" + amount.group(1).replaceAll("\\.00$", "") : "Money";
        Matcher paidYou = PAID_YOU.matcher(all);
        Matcher from = FROM_NAME.matcher(all);
        String name = paidYou.find() ? paidYou.group(1).trim() : (from.find() ? from.group(1).trim() : "");
        String title = money + " received" + (name.isEmpty() ? "" : " from " + name);

        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("cmadelivery://open/payments"), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent open = PendingIntent.getActivity(context, NOTIFY_ID, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_notify)
            .setColor(0xFFE3262D)
            .setContentTitle(title)
            .setContentText("Tap to choose who paid")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setContentIntent(open);

        try {
            // Every payment gets its own notification, so none is lost.
            manager.notify("payment", (int) (System.currentTimeMillis() & 0x7fffffff), builder.build());
        } catch (SecurityException ignored) {
            // Notifications not allowed: the payment still waits in the app.
        }
    }

    static String text(CharSequence value) {
        return value == null ? "" : value.toString().trim();
    }

    static JSONArray array(SharedPreferences prefs, String key) {
        try {
            return new JSONArray(prefs.getString(key, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** Keeps the newest `max` items. */
    static JSONArray trim(JSONArray items, int max) {
        if (items.length() <= max) return items;
        JSONArray kept = new JSONArray();
        for (int i = items.length() - max; i < items.length(); i++) kept.put(items.opt(i));
        return kept;
    }
}
