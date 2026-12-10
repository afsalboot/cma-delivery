"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

// A small stale-while-revalidate cache shared by every screen.
//
// - A screen asks for data by key; cached data shows at once and is refreshed
//   in the background when older than `staleTime`.
// - Data is fetched only while some screen is showing it (no global loads).
// - After a change, `invalidateQueries("prefix")` marks matching data stale;
//   screens showing it refetch now, others on their next visit.
// - `setQueryData` applies a server reply right away. A fetch that started
//   before such a change may carry old data, so its result is dropped and the
//   data is fetched again.

const entries = new Map();
const EMPTY = Object.freeze({ data: undefined, error: null, updatedAt: 0, fetching: false });

// Main lists are also kept on the phone, so they still show without internet
// (and at once after the app restarts). They count as stale, so they are
// refreshed as soon as a screen shows them.
const PERSISTED = new Set(["deliveries", "customers", "dues", "places", "dashboard", "hotels"]);
const STORE_PREFIX = "cma.cache.";
const persistTimers = new Map();

const readStored = (key) => {
  if (!PERSISTED.has(key) || typeof window === "undefined") {
    return undefined;
  }

  try {
    const raw = localStorage.getItem(STORE_PREFIX + key);
    return raw ? JSON.parse(raw).data : undefined;
  } catch {
    return undefined;
  }
};

const persist = (key) => {
  if (!PERSISTED.has(key) || typeof window === "undefined") {
    return;
  }

  window.clearTimeout(persistTimers.get(key));
  persistTimers.set(
    key,
    window.setTimeout(() => {
      try {
        const data = entries.get(key)?.data;

        if (data === undefined) {
          localStorage.removeItem(STORE_PREFIX + key);
        } else {
          localStorage.setItem(STORE_PREFIX + key, JSON.stringify({ data, savedAt: Date.now() }));
        }
      } catch {
        // Storage full: the in-memory copy still works.
      }
    }, 600),
  );
};

const entryFor = (key) => {
  if (!entries.has(key)) {
    const stored = readStored(key);

    entries.set(key, {
      data: stored,
      error: null,
      updatedAt: 0,
      promise: null,
      version: 0,
      fetcher: null,
      listeners: new Set(),
      snapshot: stored === undefined ? EMPTY : { ...EMPTY, data: stored },
    });
  }

  return entries.get(key);
};

const emit = (entry) => {
  entry.snapshot = {
    data: entry.data,
    error: entry.error,
    updatedAt: entry.updatedAt,
    fetching: Boolean(entry.promise),
  };
  entry.listeners.forEach((listener) => listener());
};

/** Fetch now (sharing a fetch already in flight). Never rejects. */
export const fetchQuery = (key, fetcher) => {
  const entry = entryFor(key);

  if (fetcher) {
    entry.fetcher = fetcher;
  }

  if (!entry.fetcher) {
    return Promise.resolve(entry.data);
  }

  if (entry.promise) {
    return entry.promise;
  }

  entry.promise = (async () => {
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const startedAt = entry.version;
        const data = await entry.fetcher();

        if (startedAt === entry.version) {
          entry.data = data;
          entry.error = null;
          entry.updatedAt = Date.now();
          persist(key);
          break;
        }
      }
    } catch (error) {
      console.error(`Loading ${key} failed`, error);
      entry.error = error;
    } finally {
      entry.promise = null;
      emit(entry);
    }

    return entry.data;
  })();

  emit(entry);

  return entry.promise;
};

/** Current cached value (or undefined). */
// entryFor, not entries.get: after an app restart the saved copy (customers,
// deliveries…) is only on the phone until something loads it.
export const getQueryData = (key) => entryFor(key).data;

/** Replace cached data from a server reply. updater(current) → next. */
export const setQueryData = (key, updater) => {
  const entry = entryFor(key);
  const next = typeof updater === "function" ? updater(entry.data) : updater;

  if (next === entry.data) {
    return;
  }

  entry.version += 1;
  entry.data = next;
  persist(key);
  emit(entry);
};

/** Mark every key starting with `prefix` stale; refetch the ones on screen. */
export const invalidateQueries = (...prefixes) => {
  const jobs = [];

  for (const [key, entry] of entries) {
    if (!prefixes.some((prefix) => key.startsWith(prefix))) {
      continue;
    }

    entry.updatedAt = 0;
    // A fetch already running may have read the old data.
    entry.version += 1;

    if (entry.listeners.size > 0) {
      jobs.push(fetchQuery(key));
    }
  }

  return Promise.all(jobs);
};

/** Forget everything (logout). */
export const clearQueries = () => {
  entries.clear();

  if (typeof window !== "undefined") {
    persistTimers.forEach((timer) => window.clearTimeout(timer));
    persistTimers.clear();
    PERSISTED.forEach((key) => {
      try {
        localStorage.removeItem(STORE_PREFIX + key);
      } catch {
        // ignore
      }
    });
  }
};

const MIN_REFRESH_GAP_MS = 4000;

/**
 * @param {string|null} key   null = don't load
 * @param {() => Promise<any>} fetcher
 * @param {{ staleTime?: number, refetchInterval?: number }} options
 *   refetchInterval: also refresh every N ms and when the app comes back to
 *   the foreground, while this screen is open.
 */
export const useQuery = (key, fetcher, { staleTime = 30000, refetchInterval = 0 } = {}) => {
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const subscribe = useCallback(
    (listener) => {
      if (!key) {
        return () => {};
      }

      const entry = entryFor(key);
      entry.listeners.add(listener);

      return () => entry.listeners.delete(listener);
    },
    [key],
  );

  const snapshot = useSyncExternalStore(
    subscribe,
    () => (key ? entryFor(key).snapshot : EMPTY),
    () => EMPTY,
  );

  const run = useCallback(() => (key ? fetchQuery(key, () => fetcherRef.current()) : Promise.resolve()), [key]);

  useEffect(() => {
    if (key && Date.now() - entryFor(key).updatedAt > staleTime) {
      run();
    }
  }, [key, staleTime, run]);

  useEffect(() => {
    if (!key || !refetchInterval) {
      return undefined;
    }

    const refreshIfVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - entryFor(key).updatedAt > MIN_REFRESH_GAP_MS) {
        run();
      }
    };

    const intervalId = window.setInterval(refreshIfVisible, refetchInterval);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [key, refetchInterval, run]);

  return {
    data: snapshot.data,
    error: snapshot.error,
    // First load only; later refreshes keep showing the cached data.
    loading: Boolean(key) && snapshot.data === undefined && !snapshot.error,
    fetching: snapshot.fetching,
    updatedAt: snapshot.updatedAt,
    refetch: run,
  };
};
