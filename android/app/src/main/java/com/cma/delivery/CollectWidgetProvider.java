package com.cma.delivery;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.text.format.DateUtils;
import android.view.View;
import android.widget.RemoteViews;

import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Home screen widget "Who owes you": what customers owe in total, how many are
 * late, and the three who owe the most. Tapping a customer opens them in the
 * app; tapping anywhere else opens Dues by area. The title, links and text
 * all come from the app (src/service/homeWidget.js).
 *
 * It shows the last summary the app saved (HomeWidgetPlugin), so it is as
 * fresh as the last time the app was open. No network, no login here.
 */
public class CollectWidgetProvider extends AppWidgetProvider {

    private static final String PREFS = "cma_home_widget";
    private static final String KEY = "collect";

    private static final int[] ROWS = { R.id.widget_row_1, R.id.widget_row_2, R.id.widget_row_3 };
    private static final int[] NAMES = { R.id.widget_name_1, R.id.widget_name_2, R.id.widget_name_3 };
    private static final int[] DAYS = { R.id.widget_days_1, R.id.widget_days_2, R.id.widget_days_3 };
    private static final int[] AMOUNTS = { R.id.widget_amount_1, R.id.widget_amount_2, R.id.widget_amount_3 };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        RemoteViews views = build(context);
        for (int id : widgetIds) {
            manager.updateAppWidget(id, views);
        }
    }

    /** Stores the summary (null clears it) and redraws every placed widget. */
    static void save(Context context, String json) {
        SharedPreferences.Editor editor = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        if (json == null) {
            editor.remove(KEY);
        } else {
            editor.putString(KEY, json);
        }
        editor.apply();

        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, CollectWidgetProvider.class));
        if (ids.length > 0) {
            RemoteViews views = build(context);
            for (int id : ids) {
                manager.updateAppWidget(id, views);
            }
        }
    }

    private static JSONObject load(Context context) {
        String raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null);
        if (raw == null) return null;
        try {
            return new JSONObject(raw);
        } catch (Exception error) {
            return null;
        }
    }

    private static RemoteViews build(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_collect);
        JSONObject data = load(context);
        String rootPath = data != null ? data.optString("path", "/dues") : "/dues";
        views.setOnClickPendingIntent(R.id.widget_root, open(context, rootPath, 0));
        views.setTextViewText(R.id.widget_title,
            data != null ? data.optString("title", context.getString(R.string.widget_title)) : context.getString(R.string.widget_title));

        if (data == null) {
            views.setViewVisibility(R.id.widget_total, View.GONE);
            views.setViewVisibility(R.id.widget_summary, View.GONE);
            views.setViewVisibility(R.id.widget_updated, View.GONE);
            for (int row : ROWS) views.setViewVisibility(row, View.GONE);
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
            return views;
        }

        views.setViewVisibility(R.id.widget_empty, View.GONE);
        views.setViewVisibility(R.id.widget_total, View.VISIBLE);
        views.setViewVisibility(R.id.widget_summary, View.VISIBLE);

        boolean owing = data.optBoolean("owing", false);
        views.setTextViewText(R.id.widget_total, data.optString("total", "₹0"));
        views.setTextColor(R.id.widget_total, color(context, owing ? R.color.widget_danger : R.color.widget_success));
        views.setTextViewText(R.id.widget_summary, data.optString("summary", ""));

        long updatedAt = data.optLong("updatedAt", 0);
        if (updatedAt > 0) {
            int flags = DateUtils.isToday(updatedAt)
                ? DateUtils.FORMAT_SHOW_TIME
                : DateUtils.FORMAT_SHOW_DATE | DateUtils.FORMAT_ABBREV_MONTH;
            views.setTextViewText(R.id.widget_updated, DateUtils.formatDateTime(context, updatedAt, flags));
            views.setViewVisibility(R.id.widget_updated, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.widget_updated, View.GONE);
        }

        JSONArray rows = data.optJSONArray("rows");
        for (int i = 0; i < ROWS.length; i++) {
            JSONObject row = rows != null ? rows.optJSONObject(i) : null;
            if (row == null) {
                views.setViewVisibility(ROWS[i], View.GONE);
                continue;
            }

            views.setViewVisibility(ROWS[i], View.VISIBLE);
            views.setTextViewText(NAMES[i], row.optString("name", ""));
            views.setTextViewText(DAYS[i], row.optString("days", ""));
            views.setTextColor(DAYS[i], color(context, row.optBoolean("late", false) ? R.color.widget_danger : R.color.widget_muted));
            views.setTextViewText(AMOUNTS[i], row.optString("amount", ""));

            String path = row.optString("path", "");
            if (path.startsWith("/")) {
                views.setOnClickPendingIntent(ROWS[i], open(context, path, i + 1));
            }
        }

        return views;
    }

    /** Opens the app on a page, the same way the app icon shortcuts do. */
    static PendingIntent open(Context context, String path, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("cmadelivery://open" + path), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(
            context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static int color(Context context, int id) {
        return ContextCompat.getColor(context, id);
    }
}
