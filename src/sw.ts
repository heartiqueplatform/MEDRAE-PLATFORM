
/// <reference lib="webworker" />
// src/sw.ts

import {
    precacheAndRoute,
    createHandlerBoundToURL,
} from "workbox-precaching";

import {
    registerRoute,
    NavigationRoute,
} from "workbox-routing";

import {
    CacheFirst,
    NetworkOnly,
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

// Activate new service worker.
self.skipWaiting();
clientsClaim();

// ============================================================
// 1. PRECACHE ESSENTIAL APPLICATION FILES
// ============================================================

precacheAndRoute(self.__WB_MANIFEST);

// ============================================================
// 2. SUPABASE — NEVER CACHE API/AUTH RESPONSES
// ============================================================

registerRoute(
    ({ url }) => url.hostname.endsWith(".supabase.co"),
    new NetworkOnly()
);

// ============================================================
// 3. JAVASCRIPT — CACHE WHEN FIRST REQUESTED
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
// 4. CSS — CACHE WHEN FIRST REQUESTED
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
// 7. MEDIA
// ============================================================

// Deliberately no global MP3/MP4/WebM cache route.
//
// Audio and video streaming requests go directly to the network.
// This avoids treating streaming and partial media responses
// like ordinary downloadable files.

// ============================================================
// 8. SPA OFFLINE NAVIGATION
// ============================================================

const navigationHandler =
    createHandlerBoundToURL("/index.html");

const navigationRoute = new NavigationRoute(
    navigationHandler,
    {
        denylist: [
            /^\/api\//,
            /^\/rest\//,
            /^\/__\//,
        ],
    }
);

registerRoute(navigationRoute);
