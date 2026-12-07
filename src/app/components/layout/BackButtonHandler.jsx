"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import toast from "react-hot-toast";

// Android hardware / gesture back button (native app only):
// 1. An open dialog, sheet or menu -> close it.
// 2. Any page other than the dashboard -> go back (or to the dashboard).
// 3. On the dashboard -> "Press back again to exit"; a second press within
//    2 seconds leaves the app.
const EXIT_WINDOW_MS = 2000;
const HOME = "/";

// Sheets/dialogs set aria-modal; dropdown menus set aria-haspopup +
// aria-expanded on their toggle; other closable UI (e.g. the orders selection
// bar) sets data-back-closes. All of them close on Escape. (Plain
// aria-expanded is not enough: expanded order cards use it too.)
const OVERLAY_SELECTOR =
  '[aria-modal="true"], [aria-haspopup][aria-expanded="true"], [data-back-closes]';

const closeOverlay = () => {
  if (!document.querySelector(OVERLAY_SELECTOR)) {
    return false;
  }

  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  return true;
};

export default function BackButtonHandler() {
  const router = useRouter();
  const pathname = usePathname();

  // The listener is registered once; read the latest values through refs.
  const pathRef = useRef(pathname);
  const lastPressRef = useRef(0);

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("App")) {
      return undefined;
    }

    let handle = null;
    let cancelled = false;

    // Destructure the module: never resolve a promise with a plugin proxy
    // (it answers `then`, so the await would hang).
    import("@capacitor/app").then(async ({ App }) => {
      const listener = await App.addListener("backButton", ({ canGoBack }) => {
        if (closeOverlay()) {
          return;
        }

        if (pathRef.current !== HOME) {
          if (canGoBack) {
            router.back();
          } else {
            router.replace(HOME);
          }
          return;
        }

        const now = Date.now();

        if (now - lastPressRef.current < EXIT_WINDOW_MS) {
          toast.dismiss("exit-hint");
          App.exitApp();
          return;
        }

        lastPressRef.current = now;
        toast("Press back again to exit", {
          id: "exit-hint",
          duration: EXIT_WINDOW_MS,
        });
      });

      if (cancelled) {
        listener.remove();
      } else {
        handle = listener;
      }
    });

    return () => {
      cancelled = true;
      handle?.remove();
    };
  }, [router]);

  return null;
}
