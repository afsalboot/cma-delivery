import { Capacitor, registerPlugin } from "@capacitor/core";

// The Android launch logo (MainActivity.java) stays until the app's first
// screen is drawn, then fades into it. appReady() tells it that screen is up
// and resolves once the logo has gone, so the fingerprint prompt can wait for
// that instead of popping up over the fading logo.
// In the browser, or an APK older than 1.0.16, it resolves straight away.

const LaunchScreen = registerPlugin("LaunchScreen");
const GIVE_UP_MS = 8000;

let done = null;

const nextPaint = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

export const appReady = () => {
  if (done) return done;

  if (typeof window === "undefined" || !Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("LaunchScreen")) {
    done = Promise.resolve();
    return done;
  }

  done = Promise.race([
    nextPaint().then(() => LaunchScreen.ready()).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, GIVE_UP_MS)),
  ]);
  return done;
};
