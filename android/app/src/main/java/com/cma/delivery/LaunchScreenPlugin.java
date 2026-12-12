package com.cma.delivery;

import com.getcapacitor.PluginCall;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The web app says "my first screen is drawn" (ready), so the launch logo
 * (MainActivity) can fade into it instead of into an empty page. The call
 * answers once the logo has gone, so the app can wait for that before showing
 * the fingerprint prompt. See src/utils/launchScreen.js.
 */
@CapacitorPlugin(name = "LaunchScreen")
public class LaunchScreenPlugin extends Plugin {

    @PluginMethod
    public void ready(PluginCall call) {
        call.setKeepAlive(true);
        MainActivity.webReady(() -> getActivity().runOnUiThread(() -> {
            call.resolve();
            call.setKeepAlive(false);
            getBridge().releaseCall(call);
        }));
    }
}
