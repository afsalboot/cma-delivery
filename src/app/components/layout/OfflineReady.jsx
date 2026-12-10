"use client";

import { useEffect } from "react";

// Registers the service worker (public/sw.js) so the app opens with no
// internet, and asks it to refresh the saved screens at most every 12 hours
// (a new deploy is picked up that way even before each screen is visited).

const WARM_KEY = "cma-sw-warmed";
const WARM_EVERY_MS = 12 * 60 * 60 * 1000;

export default function OfflineReady() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) {
      return;
    }

    const warmIfDue = (registration) => {
      const last = Number(localStorage.getItem(WARM_KEY) || 0);
      const worker = registration.active || navigator.serviceWorker.controller;
      if (!navigator.onLine || !worker || Date.now() - last < WARM_EVERY_MS) return;
      localStorage.setItem(WARM_KEY, String(Date.now()));
      worker.postMessage("warm");
    };

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        if (!cancelled) warmIfDue(registration);
      } catch (error) {
        console.error("Offline support not available", error);
      }
    }, 3000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return null;
}
