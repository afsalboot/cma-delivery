package com.cma.delivery;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewAnimationUtils;
import android.view.animation.AccelerateInterpolator;
import android.view.animation.AnticipateInterpolator;
import android.view.animation.DecelerateInterpolator;

import androidx.core.splashscreen.SplashScreen;
import androidx.core.splashscreen.SplashScreenViewProvider;

import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    /** The logo animation (res/drawable/splash_logo_animated.xml) plays for about 1.6 s. */
    private static final long SPLASH_MIN_MS = 1700;
    /** Never keep the logo longer than this, even if the page is slow to load. */
    private static final long SPLASH_MAX_MS = 6000;
    /** Whole exit (pin hop, landing, screen closing into the pin): about 1.1 s. */
    private static final long EXIT_MS = 1150;

    // Where the chicken pin's point is in the logo (splash_logo_animated.xml:
    // the tip at SVG 256,424 lands at 135.6,214 on the 288 canvas).
    private static final float TIP_X = 135.6f / 288f;
    private static final float TIP_Y = 214f / 288f;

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
        // played AND the app's first screen is drawn, then the pin drop (playPinDrop).
        long shownAt = SystemClock.uptimeMillis();
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        splash.setKeepOnScreenCondition(() -> {
            long elapsed = SystemClock.uptimeMillis() - shownAt;
            return elapsed < SPLASH_MIN_MS || (!webReady && elapsed < SPLASH_MAX_MS);
        });
        splash.setOnExitAnimationListener(this::playPinDrop);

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

    /**
     * The logo is a chicken head shaped like a map pin, so the launch screen
     * ends like a pin dropped on a delivery spot: the pin hops up, drops and
     * squashes as it lands, then the whole screen closes into the pin's point
     * while the pin shrinks into it, and the app is there around it.
     */
    private void playPinDrop(SplashScreenViewProvider provider) {
        View screen = provider.getView();
        View icon = provider.getIconView();
        float dp = getResources().getDisplayMetrics().density;

        Runnable finish = () -> {
            provider.remove();
            markSplashGone();
        };

        try {
            // The pin's point, in the screen view's coordinates.
            float tipX = screen.getWidth() / 2f;
            float tipY = screen.getHeight() / 2f;
            List<Animator> pin = new ArrayList<>();

            if (icon != null && icon.getWidth() > 0) {
                int[] iconAt = new int[2];
                int[] screenAt = new int[2];
                icon.getLocationInWindow(iconAt);
                screen.getLocationInWindow(screenAt);
                tipX = iconAt[0] - screenAt[0] + icon.getWidth() * TIP_X;
                tipY = iconAt[1] - screenAt[1] + icon.getHeight() * TIP_Y;
                icon.setPivotX(icon.getWidth() * TIP_X);
                icon.setPivotY(icon.getHeight() * TIP_Y);

                ObjectAnimator hop = ObjectAnimator.ofPropertyValuesHolder(icon,
                    PropertyValuesHolder.ofFloat(View.TRANSLATION_Y, 0f, -34 * dp),
                    PropertyValuesHolder.ofFloat(View.SCALE_X, 1f, 1.04f),
                    PropertyValuesHolder.ofFloat(View.SCALE_Y, 1f, 1.06f));
                hop.setDuration(240);
                hop.setInterpolator(new DecelerateInterpolator());

                ObjectAnimator drop = ObjectAnimator.ofPropertyValuesHolder(icon,
                    PropertyValuesHolder.ofFloat(View.TRANSLATION_Y, -34 * dp, 0f),
                    PropertyValuesHolder.ofFloat(View.SCALE_X, 1.04f, 1f),
                    PropertyValuesHolder.ofFloat(View.SCALE_Y, 1.06f, 1f));
                drop.setDuration(200);
                drop.setInterpolator(new AccelerateInterpolator(1.6f));

                // Lands: squashes flat and springs back.
                ObjectAnimator land = ObjectAnimator.ofPropertyValuesHolder(icon,
                    PropertyValuesHolder.ofFloat(View.SCALE_X, 1f, 1.14f, 1f),
                    PropertyValuesHolder.ofFloat(View.SCALE_Y, 1f, 0.84f, 1f));
                land.setDuration(200);
                land.setInterpolator(new DecelerateInterpolator());

                // Shrinks into its own point.
                ObjectAnimator sink = ObjectAnimator.ofPropertyValuesHolder(icon,
                    PropertyValuesHolder.ofFloat(View.SCALE_X, 1f, 0f),
                    PropertyValuesHolder.ofFloat(View.SCALE_Y, 1f, 0f),
                    PropertyValuesHolder.ofFloat(View.ALPHA, 1f, 0f));
                sink.setDuration(420);
                sink.setStartDelay(80);
                sink.setInterpolator(new AnticipateInterpolator(1.2f));

                AnimatorSet bounce = new AnimatorSet();
                bounce.playSequentially(hop, drop, land);
                pin.add(bounce);
                pin.add(sink);
            }

            // The dark screen closes into the pin's point.
            float radius = (float) Math.hypot(Math.max(tipX, screen.getWidth() - tipX), Math.max(tipY, screen.getHeight() - tipY));
            Animator close = ViewAnimationUtils.createCircularReveal(screen, Math.round(tipX), Math.round(tipY), radius, 0f);
            close.setDuration(480);
            close.setInterpolator(new AccelerateInterpolator(1.4f));

            AnimatorSet ending = new AnimatorSet();
            if (pin.size() == 2) {
                ending.play(close).with(pin.get(1));
                AnimatorSet all = new AnimatorSet();
                all.playSequentially(pin.get(0), ending);
                ending = all;
            } else {
                ending.play(close);
            }
            ending.addListener(new AnimatorListenerAdapter() {
                @Override
                public void onAnimationEnd(Animator animation) {
                    finish.run();
                }
            });
            ending.start();
        } catch (RuntimeException e) {
            // Anything odd on this phone: a plain fade instead.
            screen.animate().alpha(0f).setDuration(400).withEndAction(finish).start();
            if (icon != null) icon.animate().alpha(0f).setDuration(400).start();
        }
    }
}
