/// <reference lib="webworker" />
// src/sw.ts
//
// injectManifest SW. vite-plugin-pwa injects ALL JS chunks into
// __WB_MANIFEST (66 entries, 11 MB). We filter at SW startup to keep
// only css/html/ico/svg/woff2/woff/png/webmanifest, and drop JS.
// JS is runtime-cached instead.
//
// CONSTRAINT: self.__WB_MANIFEST may appear EXACTLY ONCE in this file —
// workbox-build asserts on multiple occurrences. It's read once below
// into `injectedManifest`; the filter runs on that copy.

import { precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst, NetworkOnly } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { CacheableResponsePlugin } from "workbox-cacheable-response";
import { clientsClaim } from "workbox-core";

declare const self: ServiceWorkerGlobalScope & {
    __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

self.skipWaiting();
clientsClaim();

// ── SINGLE REFERENCE to __WB_MANIFEST ────────────────────────────────
// workbox-build requires exactly one match. Everything below uses
// `injectedManifest`, never `self.__WB_MANIFEST` again.
const injectedManifest = self.__WB_MANIFEST;

const PRECACHE_ALLOW = /\.(css|html|ico|svg|woff2?|png|webmanifest)$/i;

const filteredManifest = injectedManifest.filter((entry) => {
    const url = typeof entry === "string" ? entry : entry.url;
    return PRECACHE_ALLOW.test(url);
});

// eslint-disable-next-line no-console
console.log(
    "[sw] manifest entries: kept",
    filteredManifest.length,
    "of",
    injectedManifest.length,
);

precacheAndRoute(filteredManifest);

// ── RUNTIME CACHING ──────────────────────────────────────────────────

// Supabase: never cache.
registerRoute(
    ({ url }) => /^https:\/\/[^/]+\.supabase\.co\//i.test(url.href),
    new NetworkOnly(),
);

// Hashed JS chunks: cache-first.
registerRoute(
    ({ url }) => /\/assets\/.*-[A-Za-z0-9_]{8}\.js$/i.test(url.pathname),
    new CacheFirst({
        cacheName: "medrae-route-chunks",
        plugins: [
            new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 }),
            new CacheableResponsePlugin({ statuses: [0, 200] }),
        ],
    }),
);

// Images
registerRoute(
    ({ url }) => /\.(?:png|jpg|jpeg|gif|webp|svg)$/i.test(url.pathname),
    new CacheFirst({
        cacheName: "medrae-images",
        plugins: [
            new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 }),
        ],
    }),
);

// Media
registerRoute(
    ({ url }) => /\.(?:mp4|mp3|webm)$/i.test(url.pathname),
    new NetworkFirst({
        cacheName: "medrae-media",
        plugins: [
            new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 7 }),
        ],
    }),
);

// Fonts
registerRoute(
    ({ url }) => /\.(?:woff2|woff|ttf|otf)$/i.test(url.pathname),
    new CacheFirst({
        cacheName: "medrae-fonts",
        plugins: [
            new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }),
        ],
    }),
);

// App API
registerRoute(
    ({ url }) => /^\/api\//.test(url.pathname),
    new NetworkFirst({
        cacheName: "medrae-api-cache",
        plugins: [
            new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 }),
        ],
    }),
);

// SPA navigation fallback
registerRoute(
    ({ request, url }) => {
        if (request.mode !== "navigate") return false;
        if (/[.][a-zA-Z0-9]+$/.test(url.pathname)) return false;
        if (/^\/(api|auth|rest|__)\//.test(url.pathname)) return false;
        return true;
    },
    new NetworkFirst({
        cacheName: "medrae-pages",
        plugins: [
            new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 }),
        ],
    }),
);