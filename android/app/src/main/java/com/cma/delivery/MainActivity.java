package com.cma.delivery;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.animation.DecelerateInterpolator;

import androidx.core.splashscreen.SplashScreen;
import androidx.core.splashscreen.SplashScreenViewProvider;

import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    /**
     * The egg hatches into the logo and the name appears under it in about 2.5 s
     * (res/drawable/splash_logo_animated.xml); the rest is time to read the name.
     */
    private static final long SPLASH_MIN_MS = 2900;
    /** Never keep the logo longer than this, even if the page is slow to load. */
    private static final long SPLASH_MAX_MS = 6000;
    /** First the logo fades out over this long... */
    private static final long LOGO_FADE_MS = 350;
    /** ...then the red screen fades into the app over this long. */
    private static final long SCREEN_FADE_MS = 700;
    private static final long EXIT_MS = LOGO_FADE_MS + SCREEN_FADE_MS;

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
        // played AND the app's first screen is drawn, then it fades out (playFade).
        long shownAt = SystemClock.uptimeMillis();
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(() -> {
            long elapsed = SystemClock.uptimeMillis() - shownAt;
            return elapsed < SPLASH_MIN_MS || (!webReady && elapsed < SPLASH_MAX_MS);
        });
        splash.setOnExitAnimationListener(this::playFade);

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
            : SPLASH_MAX_MS + EXIT_MS + 500;
        getWindow().getDecorView().postDelayed(MainActivity::markSplashGone, fallback);
    }

    /** The logo fades out first, then the red screen fades away into the app. */
    private void playFade(SplashScreenViewProvider provider) {
        View screen = provider.getView();
        View icon = provider.getIconView();
        Runnable fadeScreen = () -> screen.animate()
            .alpha(0f)
            .setDuration(SCREEN_FADE_MS)
            .setInterpolator(new DecelerateInterpolator())
            .withEndAction(() -> {
                provider.remove();
                markSplashGone();
            })
            .start();

        if (icon == null) {
            fadeScreen.run();
            return;
        }
        icon.animate()
            .alpha(0f)
            .setDuration(LOGO_FADE_MS)
            .withEndAction(fadeScreen)
            .start();
    }
}
