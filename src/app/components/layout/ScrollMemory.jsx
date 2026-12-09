"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Back / forward lands where you were on that page (open an order, go back:
// same spot in the list). New visits still start at the top (Next does that).
// The list may need a few frames to reach its old height, so restoring retries
// for a short while, and stops as soon as the user scrolls themselves.

const RESTORE_FOR_MS = 1200;

export default function ScrollMemory() {
  const pathname = usePathname();
  const positions = useRef(new Map());
  // Set on back/forward: where to scroll once that page has rendered.
  const pending = useRef(null);

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      // The browser restores too early (before the list renders); do it here.
      window.history.scrollRestoration = "manual";
    }

    // Saved under the URL at the time of the scroll. Next updates the URL
    // before it scrolls a new page to the top, so that 0 never overwrites the
    // list's position.
    const onScroll = () => {
      if (pending.current === null) {
        positions.current.set(window.location.pathname, window.scrollY);
      }
    };
    // The URL is already the page we're going back to; read its spot now,
    // before the old page unmounting moves the scroll.
    const onPopState = () => {
      pending.current = positions.current.get(window.location.pathname) || 0;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onPopState);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  useEffect(() => {
    if (pending.current === null) {
      return undefined;
    }

    const target = pending.current;
    const startedAt = performance.now();
    let frame = 0;
    let done = false;

    const finish = () => {
      if (done) {
        return;
      }

      done = true;
      cancelAnimationFrame(frame);
      pending.current = null;
      positions.current.set(window.location.pathname, window.scrollY);
    };
    const restore = () => {
      if (done) {
        return;
      }

      window.scrollTo(0, target);

      if (Math.abs(window.scrollY - target) < 2 || performance.now() - startedAt > RESTORE_FOR_MS) {
        finish();
      } else {
        frame = requestAnimationFrame(restore);
      }
    };

    // Any touch or wheel means the user is scrolling: don't fight them.
    window.addEventListener("touchstart", finish, { passive: true });
    window.addEventListener("wheel", finish, { passive: true });
    frame = requestAnimationFrame(restore);

    return () => {
      finish();
      window.removeEventListener("touchstart", finish);
      window.removeEventListener("wheel", finish);
    };
  }, [pathname]);

  return null;
}
