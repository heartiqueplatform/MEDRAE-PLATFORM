/// <reference lib="webworker" />
// src/sw.ts

import {
    precacheAndRoute,
    createHandlerBoundToURL,
    cleanupOutdatedCaches,
    matchPrecache,
} from "workbox-precaching";

import {
    registerRoute,
    NavigationRoute,
} from "workbox-routing";

import {
    CacheFirst,
    NetworkOnly,
    NetworkFirst,
    StaleWhileRevalidate,
} from "workbox-strategies";

import { ExpirationPlugin } from "workbox-expiration";
import { CacheableResponsePlugin } from "workbox-cacheable-response";
import { clientsClaim } from "workbox-core";

declare const self: ServiceWorkerGlobalScope & {
    __WB_MANIFEST: Array<{
        url: string;
        revision: string | null;
    }>;
};

// ── Activate new SW immediately + take control of open tabs ──
self.skipWaiting();
clientsClaim();

// ============================================================
// 1. PRECACHE — everything injected by vite-plugin-pwa
// ============================================================

precacheAndRoute(self.__WB_MANIFEST);

// 🆕 Remove precache entries from older SW versions.
// Without this, old build artifacts pile up forever.
cleanupOutdatedCaches();

// ============================================================
// 2. SUPABASE — NEVER CACHE API / AUTH
// ============================================================
registerRoute(
    ({ url }) => url.hostname.endsWith(".supabase.co"),
    new NetworkFirst({
        cacheName: "medrae-supabase-api",
        networkTimeoutSeconds: 5,
        plugins: [
            new CacheableResponsePlugin({ statuses: [0, 200] }),
            new ExpirationPlugin({
                maxEntries: 200,
                maxAgeSeconds: 5 * 60, // 5 minutes
            }),
        ],
    })
);

// ============================================================
// 3. JS CHUNKS — CACHE FIRST (runtime fallback for anything
//    not in the precache list, e.g. future lazy chunks)
// ============================================================

registerRoute(
    ({ url, request }) =>
        request.destination === "script" &&
        url.pathname.startsWith("/assets/") &&
        url.pathname.endsWith(".js"),

    new CacheFirst({
        cacheName: "medrae-route-chunks",

        plugins: [
            new ExpirationPlugin({
                maxEntries: 300,
                maxAgeSeconds: 30 * 24 * 60 * 60,
            }),

            new CacheableResponsePlugin({
                statuses: [0, 200],
            }),
        ],
    })
);

// ============================================================
// 4. CSS — CACHE FIRST
// ============================================================

registerRoute(
    ({ url, request }) =>
        request.destination === "style" &&
        url.pathname.startsWith("/assets/") &&
        url.pathname.endsWith(".css"),

    new CacheFirst({
        cacheName: "medrae-css-chunks",

        plugins: [
            new ExpirationPlugin({
                maxEntries: 50,
                maxAgeSeconds: 30 * 24 * 60 * 60,
            }),

            new CacheableResponsePlugin({
                statuses: [0, 200],
            }),
        ],
    })
);

// ============================================================
// 5. IMAGES — CACHE FIRST
// ============================================================

registerRoute(
    ({ url }) =>
        /\.(?:png|jpg|jpeg|gif|webp|svg|ico)$/i.test(url.pathname),

    new CacheFirst({
        cacheName: "medrae-images",

        plugins: [
            new ExpirationPlugin({
                maxEntries: 150,
                maxAgeSeconds: 30 * 24 * 60 * 60,
            }),

            new CacheableResponsePlugin({
                statuses: [0, 200],
            }),
        ],
    })
);

// ============================================================
// 6. FONTS — CACHE FIRST
// ============================================================

registerRoute(
    ({ url }) =>
        /\.(?:woff2?|ttf|otf)$/i.test(url.pathname),

    new CacheFirst({
        cacheName: "medrae-fonts",

        plugins: [
            new ExpirationPlugin({
                maxEntries: 30,
                maxAgeSeconds: 365 * 24 * 60 * 60,
            }),

            new CacheableResponsePlugin({
                statuses: [0, 200],
            }),
        ],
    })
);

// ============================================================
// 7. MEDIA — DO NOT CACHE
// ============================================================
//
// Streaming audio/video goes straight to the network.
// We deliberately avoid caching MP3/MP4/WebM here.

// ============================================================
// 8. OTHER SAME-ORIGIN REQUESTS — STALE-WHILE-REVALIDATE
// ============================================================
//
// 🆕 Catches anything not covered above (e.g. dynamic JSON,
// future asset types). Serves from cache instantly, refreshes
// in the background when online. Safe default.

registerRoute(
    ({ url }) => url.origin === self.location.origin,

    new StaleWhileRevalidate({
        cacheName: "medrae-misc",

        plugins: [
            new ExpirationPlugin({
                maxEntries: 100,
                maxAgeSeconds: 7 * 24 * 60 * 60,
            }),

            new CacheableResponsePlugin({
                statuses: [0, 200],
            }),
        ],
    })
);

// ============================================================
// 9. SPA OFFLINE NAVIGATION
// ============================================================
//
// 🆕 Guard: /index.html must be in the precache manifest for
// createHandlerBoundToURL("/index.html") to succeed. If it is
// missing (for example because vite.config.ts is missing
// `navigateFallback: "/index.html"`), calling it throws
// `non-precached-url` — which crashes the SW at install time,
// the old SW stays active, and the user is stuck on the old
// bundle forever. This guard prevents that crash: if index.html
// is not precached, we skip the navigation fallback (SPA routes
// become online-only) instead of breaking SW install.

const indexPrecached = self.__WB_MANIFEST.some(
    (entry) => entry.url === "/index.html" || entry.url === "index.html"
);

if (indexPrecached) {
    const navigationHandler = createHandlerBoundToURL("/index.html");

    const navigationRoute = new NavigationRoute(navigationHandler, {
        denylist: [
            /^\/api\//,
            /^\/rest\//,
            /^\/__\//,
            /^\/\.netlify\//, // skip netlify functions if any
        ],
    });

    registerRoute(navigationRoute);
} else {
    // Fallback: no navigation fallback. The app will simply be
    // online-only for SPA routes — but the SW installs fine.
    console.warn(
        "[SW] /index.html is not in the precache manifest — " +
        "skipping SPA navigation fallback. Set navigateFallback: " +
        "\"/index.html\" in vite.config.ts to enable offline navigation."
    );
}

// ============================================================
// 10. UPDATE HANDLING — notify clients when SW changes
// ============================================================
//
// 🆕 Lets the app (see App.tsx) show "new version available"
// and/or reload automatically.

self.addEventListener("message", (event) => {
    if (event.data?.type === "SKIP_WAITING") {
        self.skipWaiting();
    }
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        (async () => {
            // Clean up caches from old SW versions
            await cleanupOutdatedCaches();

            // Take control of all open tabs immediately
            await self.clients.claim();

            // Tell every open tab that a new version is live
            const clients = await self.clients.matchAll({
                type: "window",
                includeUncontrolled: true,
            });

            for (const client of clients) {
                client.postMessage({ type: "SW_UPDATED" });
            }
        })()
    );
});