package com.cma.delivery;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.text.format.DateUtils;
import android.view.View;
import android.widget.RemoteViews;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

/**
 * Home screen widget "Today": orders today, cash in hand and what is still
 * unpaid from today's orders, with buttons for New delivery and Tell the shop.
 * Tapping the numbers opens Home.
 *
 * Shows the last summary the app saved (HomeWidgetPlugin), so it is as fresh as
 * the last time the app was open. The buttons always work, even before that.
 */
public class TodayWidgetProvider extends AppWidgetProvider {

    private static final String PREFS = "cma_home_widget";
    private static final String KEY = "today";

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
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TodayWidgetProvider.class));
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
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);

        // Request codes 10+ so they never clash with the other widget's taps.
        views.setOnClickPendingIntent(R.id.today_stats, CollectWidgetProvider.open(context, "/", 10));
        views.setOnClickPendingIntent(R.id.today_empty, CollectWidgetProvider.open(context, "/", 10));
        views.setOnClickPendingIntent(R.id.today_new, CollectWidgetProvider.open(context, "/deliveries/new", 11));
        views.setOnClickPendingIntent(R.id.today_shop, CollectWidgetProvider.open(context, "/summary", 12));

        JSONObject data = load(context);
        if (data == null) {
            views.setViewVisibility(R.id.today_stats, View.GONE);
            views.setViewVisibility(R.id.today_updated, View.GONE);
            views.setViewVisibility(R.id.today_empty, View.VISIBLE);
            return views;
        }

        views.setViewVisibility(R.id.today_empty, View.GONE);
        views.setViewVisibility(R.id.today_stats, View.VISIBLE);
        views.setTextViewText(R.id.today_orders, data.optString("orders", "0"));
        views.setTextViewText(R.id.today_cash, data.optString("cash", "₹0"));
        views.setTextViewText(R.id.today_unpaid, data.optString("unpaid", "₹0"));
        views.setTextColor(R.id.today_unpaid, ContextCompat.getColor(context,
            data.optBoolean("unpaidOwing", false) ? R.color.widget_danger : R.color.widget_success));

        long updatedAt = data.optLong("updatedAt", 0);
        if (updatedAt > 0 && DateUtils.isToday(updatedAt)) {
            views.setTextViewText(R.id.today_updated, DateUtils.formatDateTime(context, updatedAt, DateUtils.FORMAT_SHOW_TIME));
            views.setViewVisibility(R.id.today_updated, View.VISIBLE);
        } else {
            // Numbers from an earlier day: say so instead of passing them off as today's.
            views.setTextViewText(R.id.today_updated, context.getString(R.string.widget_today_old));
            views.setViewVisibility(R.id.today_updated, View.VISIBLE);
        }

        return views;
    }
}
