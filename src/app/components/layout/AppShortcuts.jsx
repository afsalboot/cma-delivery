"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";

// Long-press the app icon (Android): New order, Dues, Route.
// Each shortcut opens the app with a link like cmadelivery://open/dues
// (android/app/src/main/res/xml/shortcuts.xml); go to that page.
// Home screen widgets use the same links: /, /summary and /customers/<id>.
const ALLOWED = new Set(["/", "/deliveries/new", "/dues", "/today", "/summary", "/hotels", "/payments"]);
const ITEM_PAGE = /^\/(hotels|customers)\/[a-z0-9-]+$/i;
const HANDLED_KEY = "cma.launchUrlHandled";

const pathFromLink = (url) => {
  const match = /^cmadelivery:\/\/open(\/[a-z0-9/-]*)$/i.exec(String(url || ""));
  if (!match) return null;
  return ALLOWED.has(match[1]) || ITEM_PAGE.test(match[1]) ? match[1] : null;
};

export default function AppShortcuts() {
  const router = useRouter();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;

    let removed = false;
    let handle;

    import("@capacitor/app").then(async ({ App }) => {
      if (removed) return;

      // App was started by a shortcut. The launch link stays the same for the
      // whole app session, so only follow it once (not again after a reload).
      const launch = await App.getLaunchUrl();
      const path = pathFromLink(launch?.url);
      if (path && sessionStorage.getItem(HANDLED_KEY) !== launch.url) {
        sessionStorage.setItem(HANDLED_KEY, launch.url);
        router.push(path);
      }

      // App was already open.
      handle = await App.addListener("appUrlOpen", ({ url }) => {
        const next = pathFromLink(url);
        if (next) router.push(next);
      });
      if (removed) handle.remove();
    });

    return () => {
      removed = true;
      handle?.remove();
    };
  }, [router]);

  return null;
}
