"use client";

import { useSyncExternalStore } from "react";

// Can the app reach the server? Inside the Android app navigator.onLine stays
// true even with Wi-Fi and data off, so this also listens to real requests:
// a request that gets no reply marks the app offline, any reply marks it
// online again. While offline it checks every 10 s.

const CHECK_EVERY_MS = 10000;

let reachable = true;
let timer = null;
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener());

const check = async () => {
  try {
    // /sw.js is never served from the phone's saved copy, so this really
    // goes to the server.
    await fetch(`/sw.js?ping=${Date.now()}`, { method: "HEAD", cache: "no-store" });
    setReachable(true);
  } catch {
    setReachable(false);
  }
};

export function setReachable(value) {
  if (reachable === value) return;
  reachable = value;

  if (!value && !timer && typeof window !== "undefined") {
    timer = window.setInterval(check, CHECK_EVERY_MS);
  }
  if (value && timer) {
    window.clearInterval(timer);
    timer = null;
  }

  if (value && typeof window !== "undefined") {
    // Same signal the browser gives, so saved changes upload at once.
    window.dispatchEvent(new Event("online"));
  }
  emit();
}

export const isReachable = () => reachable;

const subscribe = (listener) => {
  listeners.add(listener);
  const onBrowserChange = () => (navigator.onLine ? check() : setReachable(false));
  window.addEventListener("online", onBrowserChange);
  window.addEventListener("offline", onBrowserChange);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("online", onBrowserChange);
    window.removeEventListener("offline", onBrowserChange);
  };
};

/** True when the phone has a connection and the server answers. */
export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => reachable && navigator.onLine,
    () => true,
  );
