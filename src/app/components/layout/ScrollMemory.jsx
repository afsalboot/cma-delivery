"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { clearStaleScrollLock } from "../ui/kit";

// Back / forward lands where you were on that page (open an order, go back:
// same spot in the list). New visits still start at the top (Next does that).
//
// - The spot is saved when a page is left, from a layout-effect cleanup
//   (ScrollSaver): React runs it in the same commit, before the old page is
//   removed and before Next scrolls the new page to the top.
// - Back/forward is caught in the *capture* phase: React 19 renders popstate
//   navigations synchronously inside Next's own (bubble) popstate listener,
//   so a normal listener ran only after the list had already rendered.
// - Going back can first show the route's loading skeleton, so restoring
//   retries whenever the page grows, until reached, the user touches the
//   screen, or RESTORE_FOR_MS runs out.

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

/** Scroll to `target` as the page grows; returns a cancel function. */
const restoreScroll = (target) => {
  let done = false;
  let frame = 0;
  let timer = 0;
  let observer = null;

  const finish = () => {
    if (done) {
      return;
    }

    done = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    observer?.disconnect();
    window.removeEventListener("touchstart", finish, { capture: true });
    window.removeEventListener("wheel", finish, { capture: true });
  };
  const attempt = () => {
    if (done) {
      return;
    }

    window.scrollTo(0, target);

    if (Math.abs(window.scrollY - target) < 2) {
      finish();
    }
  };

  // Any touch or wheel means the user is scrolling: stop at once. Capture
  // phase, so no component that stops propagation can hide the touch.
  window.addEventListener("touchstart", finish, { passive: true, capture: true });
  window.addEventListener("wheel", finish, { passive: true, capture: true });
  observer = new ResizeObserver(attempt);
  observer.observe(document.body);
  timer = window.setTimeout(finish, RESTORE_FOR_MS);
  frame = requestAnimationFrame(attempt);

  return finish;
};

export default function ScrollMemory() {
  const pathname = usePathname();
  const rendered = useRef(pathname);
  // Set on back/forward: where to scroll once that page has rendered.
  const pending = useRef(null);
  const cancel = useRef(() => {});

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      // The browser restores too early (before the list renders); do it here.
      window.history.scrollRestoration = "manual";
    }

    const onPopState = () => {
      const target = positions.get(window.location.pathname) ?? 0;

      if (rendered.current === window.location.pathname) {
        // The page already rendered (popstate reached us late): restore now.
        cancel.current();
        cancel.current = restoreScroll(target);
      } else {
        pending.current = target;
      }
    };

    window.addEventListener("popstate", onPopState, { capture: true });
    return () => {
      window.removeEventListener("popstate", onPopState, { capture: true });
      cancel.current();
    };
  }, []);

  useEffect(() => {
    rendered.current = pathname;
    clearStaleScrollLock();

    if (pending.current === null) {
      return;
    }

    const target = pending.current;
    pending.current = null;
    cancel.current();
    cancel.current = restoreScroll(target);
  }, [pathname]);

  return null;
}
