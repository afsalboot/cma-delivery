package com.cma.delivery;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Hands the web app's summaries to the home screen widgets: "Who owes you"
 * (CollectWidgetProvider) and "Today" (TodayWidgetProvider). The web app sends
 * text that is already formatted; the widgets only lay it out.
 * See src/service/homeWidget.js.
 */
@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {

    /** { collect?: {...}, today?: {...} }: updates whichever is given. */
    @PluginMethod
    public void updateWidgets(PluginCall call) {
        JSObject collect = call.getObject("collect");
        JSObject today = call.getObject("today");

        if (collect == null && today == null) {
            call.reject("collect or today is required", "BAD_INPUT");
            return;
        }

        if (collect != null) CollectWidgetProvider.save(getContext(), collect.toString());
        if (today != null) TodayWidgetProvider.save(getContext(), today.toString());
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        CollectWidgetProvider.save(getContext(), null);
        TodayWidgetProvider.save(getContext(), null);
        call.resolve();
    }
}
