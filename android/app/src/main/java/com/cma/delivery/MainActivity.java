package com.cma.delivery;

import android.os.Bundle;
import android.os.SystemClock;

import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** How long the launch logo stays: its animation is about 1 second. */
    private static final long SPLASH_MS = 1050;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Launch screen with the animated logo (res/drawable/splash_logo_animated.xml).
        // Keep it up until the animation has played, then fade it out.
        long shownAt = SystemClock.uptimeMillis();
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(() -> SystemClock.uptimeMillis() - shownAt < SPLASH_MS);
        splash.setOnExitAnimationListener(view ->
            view.getView().animate()
                .alpha(0f)
                .setDuration(220)
                .withEndAction(view::remove)
                .start());

        // App-local plugins must be registered before the bridge starts.
        registerPlugin(WhatsAppSharePlugin.class);
        registerPlugin(ContactPickerPlugin.class);
        registerPlugin(VoiceInputPlugin.class);
        registerPlugin(HomeWidgetPlugin.class);
        registerPlugin(PaymentListenerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
