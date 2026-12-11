package com.cma.delivery;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Hands the "To collect" summary from the web app to the home screen widget.
 * The web app sends text that is already formatted (₹ amounts, day counts);
 * the widget only lays it out. See src/service/homeWidget.js.
 */
@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        JSObject data = call.getObject("data");
        if (data == null) {
            call.reject("data is required", "BAD_INPUT");
            return;
        }

        CollectWidgetProvider.save(getContext(), data.toString());
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        CollectWidgetProvider.save(getContext(), null);
        call.resolve();
    }
}
