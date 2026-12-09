"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Back / forward lands where you were on that page (open an order, go back:
// same spot in the list). New visits still start at the top (Next does that).
//
// The spot is saved when a page is left, from a layout-effect cleanup: React
// runs it in the same commit, before the old page is removed and before Next
// scrolls the new page to the top. (Saving from scroll events was too late:
// Next's scroll-to-top could land first and overwrite the list's position.)

const RESTORE_FOR_MS = 8000;
const positions = new Map();

/** Remounted (via key) on every page change; its cleanup records the old page's spot. */
export function ScrollSaver({ path }) {
  useLayoutEffect(
    () => () => {
      positions.set(path, window.scrollY);
    },
    [path],
  );

  return null;
}

export default function ScrollMemory() {
  const pathname = usePathname();
  // Set on back/forward: where to scroll once that page has rendered.
  const pending = useRef(null);

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      // The browser restores too early (before the list renders); do it here.
      window.history.scrollRestoration = "manual";
    }

    // The URL is already the page we're going back to.
    const onPopState = () => {
      pending.current = positions.get(window.location.pathname) ?? 0;
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (pending.current === null) {
      return undefined;
    }

    const target = pending.current;
    pending.current = null;
    let done = false;
    let frame = 0;

    // Going back can first show the route's loading skeleton while Next
    // refetches the page, so the list may arrive seconds later. Try again
    // every time the page grows, until the spot is reached, the user
    // touches the screen, or RESTORE_FOR_MS runs out.
    const attempt = () => {
      if (done) {
        return;
      }

      window.scrollTo(0, target);

      if (Math.abs(window.scrollY - target) < 2) {
        finish();
      }
    };
    const observer = new ResizeObserver(attempt);
    const timer = window.setTimeout(() => finish(), RESTORE_FOR_MS);
    const finish = () => {
      done = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("touchstart", finish);
      window.removeEventListener("wheel", finish);
    };

    window.addEventListener("touchstart", finish, { passive: true });
    window.addEventListener("wheel", finish, { passive: true });
    observer.observe(document.body);
    frame = requestAnimationFrame(attempt);

    return finish;
  }, [pathname]);

  return null;
}
