package com.cma.delivery;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // App-local plugins must be registered before the bridge starts.
        registerPlugin(WhatsAppSharePlugin.class);
        registerPlugin(ContactPickerPlugin.class);
        registerPlugin(VoiceInputPlugin.class);
        registerPlugin(HomeWidgetPlugin.class);
        registerPlugin(PaymentListenerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
