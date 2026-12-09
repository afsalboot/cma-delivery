"use client";

import { useCallback, useState } from "react";

// In-memory UI state that survives moving between pages (open an order, go
// back) but not an app reload. Lists keep their "show more" count, filters and
// expanded cards, so going back lands on the same page with the same height
// and the scroll position can be restored.

const memory = new Map();

/** useState that remembers its value under `key` while the app is open. */
export function useRemembered(key, initial) {
  const [value, setValue] = useState(() =>
    memory.has(key) ? memory.get(key) : typeof initial === "function" ? initial() : initial,
  );

  const set = useCallback(
    (next) => {
      setValue((current) => {
        const resolved = typeof next === "function" ? next(current) : next;
        memory.set(key, resolved);
        return resolved;
      });
    },
    [key],
  );

  return [value, set];
}
