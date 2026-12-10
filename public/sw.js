/* CMA Delivery service worker: lets the app open with no internet.
 *
 * - Pages (HTML): network first; the copy saved last time is used offline.
 * - /_next/static files (JS, CSS, fonts): saved once, used from the phone.
 * - /api is never touched here: data is kept by the app itself (saved lists
 *   in localStorage, offline orders in the outbox).
 * - Client-side page changes (RSC requests) are not cached: when they fail
 *   offline, Next.js loads the page normally and the saved HTML is used.
 *
 * "warm" (sent by the app at most twice a day, and on install) downloads the
 * main screens and their files so they work offline even before a visit.
 */

const PAGES = "cma-pages-v1";
const STATIC = "cma-static-v1";
const KEEP = new Set([PAGES, STATIC]);
const STATIC_LIMIT = 400;
const NETWORK_TIMEOUT_MS = 4000;

const WARM_PAGES = [
  "/",
  "/deliveries",
  "/deliveries/new",
  "/dues",
  "/today",
  "/customers",
  "/hotels",
  "/reports",
  "/summary",
  "/places",
  "/accounts",
  "/offline",
];

// Pictures used on every screen (logo, icons) are saved too.
const WARM_FILES = ["/logo.svg", "/gpay-mark.svg", "/icon-192.png", "/favicon-32x32.png"];

const ASSET_RE = /\/_next\/static\/[^"'\s)\\]+/g;

const pageKey = (url) => new URL(url, self.location.origin).pathname;

const trimStatic = async () => {
  const cache = await caches.open(STATIC);
  const keys = await cache.keys();
  const extra = keys.length - STATIC_LIMIT;
  for (let index = 0; index < extra; index += 1) {
    await cache.delete(keys[index]);
  }
};

const saveAsset = async (cache, path) => {
  if (await cache.match(path)) return null;
  const response = await fetch(path);
  if (!response.ok) return null;
  await cache.put(path, response.clone());
  return response;
};

// Download the main screens plus the JS/CSS/font files they need.
const warm = async () => {
  const pages = await caches.open(PAGES);
  const assets = await caches.open(STATIC);
  const wanted = new Set(WARM_FILES);

  await Promise.all(
    WARM_PAGES.map(async (path) => {
      try {
        // Accept: text/html so the Android app adds its native bridge to the
        // page (it only does that for HTML requests), like a normal visit.
        const response = await fetch(path, { cache: "no-store", credentials: "same-origin", headers: { Accept: "text/html" } });
        if (!response.ok || !(response.headers.get("content-type") || "").includes("text/html")) return;
        await pages.put(path, response.clone());
        (await response.text()).match(ASSET_RE)?.forEach((asset) => wanted.add(asset));
      } catch {
        // Offline or a page failed: keep what was saved before.
      }
    }),
  );

  await Promise.all(
    [...wanted].map(async (asset) => {
      try {
        const response = await saveAsset(assets, asset);
        // Fonts are listed inside the CSS files.
        if (response && asset.endsWith(".css")) {
          const fonts = (await response.text()).match(ASSET_RE) || [];
          await Promise.all(fonts.map((font) => saveAsset(assets, font).catch(() => null)));
        }
      } catch {
        // Ignore: it will be saved the next time it is used online.
      }
    }),
  );

  await trimStatic();
};

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(warm().catch(() => null));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith("cma-") && !KEEP.has(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "warm") {
    event.waitUntil(warm().catch(() => null));
  }
});

const withTimeout = (promise, ms) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

const handlePage = async (request) => {
  const cache = await caches.open(PAGES);
  const key = pageKey(request.url);
  const network = fetch(request).then(async (response) => {
    if (response.ok && (response.headers.get("content-type") || "").includes("text/html")) {
      await cache.put(key, response.clone());
    }
    return response;
  });

  try {
    // Slow network: fall back to the saved copy after a few seconds, if any.
    return (await cache.match(key)) ? await withTimeout(network, NETWORK_TIMEOUT_MS) : await network;
  } catch {
    return (await cache.match(key)) || (await cache.match("/offline")) || Response.error();
  }
};

const handleStatic = async (request) => {
  const cache = await caches.open(STATIC);
  const saved = await cache.match(request);
  if (saved) return saved;

  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    trimStatic().catch(() => null);
  }
  return response;
};

// Icons and other public files: saved copy at once, refreshed in the background.
const handleOther = async (request) => {
  const cache = await caches.open(STATIC);
  const saved = await cache.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  return saved || (await network) || Response.error();
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  // Next.js client navigation / prefetch payloads: network only.
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") {
    event.respondWith(handlePage(request));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(handleStatic(request));
    return;
  }

  if (/\.(png|svg|ico|webp|jpg|jpeg|woff2?)$/.test(url.pathname)) {
    event.respondWith(handleOther(request));
  }
});
