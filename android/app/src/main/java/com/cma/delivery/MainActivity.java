package com.cma.delivery;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.animation.DecelerateInterpolator;

import androidx.core.splashscreen.SplashScreen;

import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    /** The logo animation (res/drawable/splash_logo_animated.xml) plays for about 1.6 s. */
    private static final long SPLASH_MIN_MS = 1700;
    /** Never keep the logo longer than this, even if the page is slow to load. */
    private static final long SPLASH_MAX_MS = 6000;
    private static final long FADE_MS = 650;

    // Launch logo state for this start of the app (LaunchScreenPlugin).
    private static volatile boolean webReady;
    private static boolean splashGone;
    private static final List<Runnable> onGone = new ArrayList<>();

    /** The web app has drawn its first screen; `whenGone` runs once the logo has faded. */
    static void webReady(Runnable whenGone) {
        synchronized (onGone) {
            webReady = true;
            if (splashGone) {
                whenGone.run();
            } else {
                onGone.add(whenGone);
            }
        }
    }

    private static void markSplashGone() {
        List<Runnable> waiting;
        synchronized (onGone) {
            splashGone = true;
            waiting = new ArrayList<>(onGone);
            onGone.clear();
        }
        for (Runnable runnable : waiting) runnable.run();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        synchronized (onGone) {
            webReady = false;
            splashGone = false;
        }

        // Launch screen with the animated logo. It stays until the animation has
        // played AND the app's first screen is drawn, then fades slowly into it.
        long shownAt = SystemClock.uptimeMillis();
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(() -> {
            long elapsed = SystemClock.uptimeMillis() - shownAt;
            return elapsed < SPLASH_MIN_MS || (!webReady && elapsed < SPLASH_MAX_MS);
        });
        splash.setOnExitAnimationListener(view -> {
            DecelerateInterpolator ease = new DecelerateInterpolator(1.5f);
            view.getView().animate()
                .alpha(0f)
                .setDuration(FADE_MS)
                .setInterpolator(ease)
                .withEndAction(() -> {
                    view.remove();
                    markSplashGone();
                })
                .start();
            // Samsung draws the logo on its own layer, so fading the screen does
            // not fade it: fade the logo too, or it stays and then just vanishes.
            if (view.getIconView() != null) {
                view.getIconView().animate()
                    .alpha(0f)
                    .scaleX(1.1f)
                    .scaleY(1.1f)
                    .setDuration(FADE_MS)
                    .setInterpolator(ease)
                    .start();
            }
        });

        // App-local plugins must be registered before the bridge starts.
        registerPlugin(WhatsAppSharePlugin.class);
        registerPlugin(ContactPickerPlugin.class);
        registerPlugin(VoiceInputPlugin.class);
        registerPlugin(HomeWidgetPlugin.class);
        registerPlugin(PaymentListenerPlugin.class);
        registerPlugin(LaunchScreenPlugin.class);
        super.onCreate(savedInstanceState);

        // If the exit animation never runs (Android 11 and older, or no logo was
        // shown), stop waiting anyway so the app never hangs on it.
        long fallback = android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.S
            ? SPLASH_MIN_MS
            : SPLASH_MAX_MS + FADE_MS + 500;
        getWindow().getDecorView().postDelayed(MainActivity::markSplashGone, fallback);
    }
}
