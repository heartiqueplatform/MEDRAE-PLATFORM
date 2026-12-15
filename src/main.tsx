"use client";

import { createRoot } from "react-dom/client";
import { registerSW } from 'virtual:pwa-register';
import App from "./App.tsx";
import "./index.css";
import "./polyfills";   // ← must be first
import AuthGate from "@/auth/AuthGate";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "@/context/AuthProvider";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "@fontsource/poppins/800.css";
import { HelmetProvider } from "react-helmet-async";
/**
 * App Version Control - Smart Cache Management
 *
 * ⚠️ BUMP THIS ON EVERY DEPLOY (or replace with a build-time define
 *    e.g. `__APP_VERSION__` injected via vite `define` in vite.config.ts).
 *    If it never changes, cleanupOldCaches() never fires and old bundles
 *    pile up forever → "takes days to update" symptom.
 */
const APP_VERSION = "2.0.222222"; // ← BUMPED — required so this deploy triggers cleanup

const CACHE_NAMES = {
    static: `medrae-static-${APP_VERSION}`,
    api: `medrae-api-cache-${APP_VERSION}`,
    assets: `medrae-assets-${APP_VERSION}`
};

/**
 * PWA Auto-Update with Enhanced UX
 */
let updateSW: (reloadPage?: boolean) => Promise<void>;
let deferredPrompt: any = null;

const setupPWA = async () => {
    if (!('serviceWorker' in navigator)) return;

    try {
        const registration = await navigator.serviceWorker.ready;

        await registration.update();

        if (registration.waiting) {
            registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }

        // ── FIX C: clean stale medrae-* caches on SW controller change.
        //    ❌ NO auto-reload. Auto-reloading here causes
        //    splash → dashboard → splash flashes on every SW install.
        //    The `pwa-update-available` banner is the user's trigger.
        let hasReloadedForSW = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            cleanupOldCaches();
            console.log('Service Worker updated');
            // Only reload if there was genuinely a pending update AND we
            // haven't already reloaded once this session.
            if (
                !document.hidden &&
                !hasReloadedForSW &&
                sessionStorage.getItem('medrae_sw_reloaded') !== '1' &&
                localStorage.getItem('pwaUpdatePending') === 'true'
            ) {
                hasReloadedForSW = true;
                sessionStorage.setItem('medrae_sw_reloaded', '1');
                setTimeout(() => window.location.reload(), 1500);
            }
        });

        registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (newWorker) {
                newWorker.addEventListener('statechange', () => {
                    if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                        console.log('New version available');
                    }
                });
            }
        });

        // ── FIX D: re-check for updates whenever the tab becomes visible again.
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && navigator.serviceWorker.controller) {
                navigator.serviceWorker.getRegistration()
                    .then((r) => r?.update())
                    .catch(() => { /* never throw */ });
            }
        });

    } catch (error) {
        console.error('SW registration failed:', error);
    }
};

/**
 * Smart Cache Cleanup - Only removes old caches
 */
const cleanupOldCaches = async () => {
    if (!('caches' in window)) return;

    try {
        const cacheNames = await caches.keys();
        const currentCaches = Object.values(CACHE_NAMES);

        for (const name of cacheNames) {
            if (name.startsWith('medrae-') && !currentCaches.includes(name)) {
                console.log(`Deleting old cache: ${name}`);
                await caches.delete(name);
            }
        }
    } catch (error) {
        console.warn('Cache cleanup failed:', error);
    }
};

/**
 * Pre-cache Critical Assets
 *
 * ── FIX: Only cache truly offline-needed assets.
 *    ❌ Removed '/' and '/index.css' — re-fetching the app shell
 *    after load can trigger SW navigation-preload churn and wasted
 *    bandwidth. The SW handles the shell itself.
 */
const precacheAssets = async () => {
    const criticalAssets = [
        '/manifest.json',
        '/icon-192.png',
        '/icon-512.png'
    ];
    try {
        const cache = await caches.open(CACHE_NAMES.static);
        await cache.addAll(criticalAssets);
        console.log('Critical assets pre-cached');
    } catch (error) {
        console.warn('Failed to pre-cache assets:', error);
    }
};
/**
 * Smart Fetch Interceptor — network-first for code, cache-first for media
 *
 * ── FIX A: remove css|js from the cache-first list.
 *    Bundles and CSS must go through the service worker / network so a
 *    new deploy is picked up on the next visit instead of "days later".
 */
const originalFetch = window.fetch;
const AUTH_URL_PATTERN =
    /\/auth\/v1\/|\/auth\/|\/token\b|\/refresh\b|grant_type=|\/user\?/i;
window.fetch = async function (...args) {
    const url =
        typeof args[0] === 'string'
            ? args[0]
            : args[0] instanceof Request
                ? args[0].url
                : String(args[0]);

    if (AUTH_URL_PATTERN.test(url)) {
        return originalFetch.apply(this, args);
    }
    // Only images / fonts / (non-JS) static files use the offline cache.
    const isStaticAsset =
        url.includes('/static/') ||
        /\.(jpg|jpeg|png|svg|webp|gif|woff2?|ttf|ico)(\?|$)/i.test(url);
    const isSupabase = url.includes('supabase.co');
    if (isStaticAsset && !isSupabase) {
        try {
            const cache = await caches.open(CACHE_NAMES.assets);
            const cachedResponse = await cache.match(url);
            if (cachedResponse) {
                // stale-while-revalidate for media only
                originalFetch(url)
                    .then((res) => {
                        if (res.ok) cache.put(url, res.clone()).catch(() => { });
                    })
                    .catch(() => { });
                return cachedResponse;
            }
        } catch {
            // fall through
        }
        try {
            const response = await originalFetch.apply(this, args);
            if (response.ok) {
                caches.open(CACHE_NAMES.assets)
                    .then((cache) => cache.put(url, response.clone()))
                    .catch(() => { });
            }
            return response;
        } catch (err) {
            throw err;
        }
    }

    if (isSupabase) {
        const method = (() => {
            if (typeof args[1] === 'object' && args[1]?.method) {
                return String(args[1].method).toUpperCase();
            }
            return 'GET';
        })();

        const isReadRequest = method === 'GET' || method === 'HEAD';

        try {
            return await originalFetch.apply(this, args);
        } catch (err) {
            if (!isReadRequest) throw err;

            const isListRequest = url.includes('?') || url.includes('select=');
            return new Response(isListRequest ? '[]' : '{}', {
                status: 200,
                statusText: 'OK (Offline Fallback)',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Offline': 'true',
                },
            });
        }
    }

    return originalFetch.apply(this, args);
};
/**
 * Performance Monitor
 */
export const PerformanceMonitor = {
    supabaseCalls: 0,
    trackCall: (url: string, size: number) => {
        PerformanceMonitor.supabaseCalls++;
        if (size > 50000) {
            console.warn(`Heavy response: ${url} is ${Math.round(size / 1024)}KB`);
        }
    }
};
/**
 * Initialize PWA
 */
const initPWA = () => {
    const storedVersion = localStorage.getItem("appVersion");

    if (storedVersion !== APP_VERSION) {
        cleanupOldCaches();
        localStorage.setItem("appVersion", APP_VERSION);
        console.log('App version updated to:', APP_VERSION);
    }
};
/**
 * Register Service Worker
 *
 * ── FIX B: drop the 30s auto-reload. Instead dispatch a
 *    `pwa-update-available` event that the UI can show as a banner.
 *    The user decides when to refresh → no more surprise reloads
 *    mid-task, and no more "it reloads but stays on the old version".
 */
updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
        console.log('New version available');

        const isInExam =
            window.location.pathname.includes('/exam') ||
            window.location.pathname.includes('/simulation');

        if (isInExam) {
            console.log('New version available, but user is in an exam. Waiting...');
            localStorage.setItem('pwaUpdatePending', 'true');
            return;
        }

        localStorage.setItem('pwaUpdatePending', 'true');
        // Tell the app shell to show an "Update now" prompt.
        window.dispatchEvent(new CustomEvent('pwa-update-available', {
            detail: {
                message: 'A new version is available. Update now?',
                update: () => updateSW(true),
            },
        }));
    },
    onOfflineReady() {
        console.log('Medrae is ready to work offline');

        const offlineReady = new CustomEvent('pwa-offline-ready', {
            detail: { message: 'Medrae is ready to work offline' }
        });
        window.dispatchEvent(offlineReady);
    },
    onRegisteredSW(swUrl, registration) {
        console.log('Service Worker registered:', swUrl);

        // Periodic SW check (every 60 min) so long sessions still notice
        // a deploy without needing a hard reload.
        if (registration) {
            setInterval(() => {
                registration.update().catch(() => { });
            }, 60 * 60 * 1000);
        }

        const pendingUpdate = localStorage.getItem('pwaUpdatePending');
        if (pendingUpdate === 'true') {
            console.log('Pending update detected. Will notify user.');
            const updateEvent = new CustomEvent('pwa-update-available', {
                detail: {
                    message: 'A new version is available. Update now?',
                    update: () => updateSW(true)
                }
            });
            window.dispatchEvent(updateEvent);
        }
    },
});

/**
 * Handle PWA Install Prompt
 */
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    (window as any).__deferredInstallPrompt = e;
    console.log('App can be installed');

    const installEvent = new CustomEvent('pwa-install-ready', {
        detail: { prompt: deferredPrompt }
    });
    window.dispatchEvent(installEvent);
});

window.addEventListener('appinstalled', () => {
    console.log('Medrae was installed as a PWA');
    if (window.gtag) {
        window.gtag('event', 'pwa_installed');
    }
});

/**
 * Online/Offline Status Handling
 */
window.addEventListener('online', () => {
    console.log('App is online. Syncing data...');
    window.dispatchEvent(new CustomEvent('pwa-online'));
});

window.addEventListener('offline', () => {
    console.log('App is offline. Using cached data.');
    window.dispatchEvent(new CustomEvent('pwa-offline'));
});

/**
 * Error Handling for PWA
 */
window.addEventListener('error', (e) => {
    if (!e.message || !e.message.includes('ServiceWorker')) return;
    if (!('serviceWorker' in navigator)) return;

    if (navigator.serviceWorker.controller) {
        console.error('Service Worker Error:', e.message);
    } else {
        console.warn('Service Worker warning (no controller):', e.message);
    }
});
/**
 * Initialize App with PWA
 */
const initApp = async () => {
    initPWA();
    // Render immediately — do NOT wait for the service worker.
    const root = createRoot(document.getElementById("root")!);
    root.render(
        <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
            <HelmetProvider>
                <AuthProvider>
                    <AuthGate>
                        <App />
                    </AuthGate>
                </AuthProvider>
            </HelmetProvider>
        </BrowserRouter>
    );
    // ─────────────────────────────────────────────────────────────
    // ❌ REMOVED: double-rAF hideMedraeLoader().
    //    AuthGate shows a spinner on first paint, so hiding the
    //    splash here caused a splash → spinner → dashboard blink.
    //
    //    ✅ The splash is now hidden from AuthGate.tsx when auth
    //    settles (loading === false). The 5s safety net in index.html
    //    is the fallback if anything errors before that.
    // ─────────────────────────────────────────────────────────────

    // PWA setup in the background — never blocks first paint.
    if ('serviceWorker' in navigator) {
        setupPWA().catch(console.error);

        window.addEventListener('load', () => {
            setTimeout(() => {
                precacheAssets();
            }, 3000);
        });
    }
};
initApp().catch(console.error);
/**
 * Expose PWA Controls for App Components
 */
(window as any).__pwa = {
    updateApp: () => {
        if (updateSW) {
            updateSW(true);
            console.log('Manual update triggered');
        }
    },
    getUpdateStatus: () => {
        return localStorage.getItem('pwaUpdatePending') === 'true';
    },
    clearUpdateStatus: () => {
        localStorage.removeItem('pwaUpdatePending');
        localStorage.removeItem('pwaAutoUpdateTimeout');
    },
    installApp: () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            deferredPrompt.userChoice.then((choiceResult: any) => {
                if (choiceResult.outcome === 'accepted') {
                    console.log('User accepted the install prompt');
                } else {
                    console.log('User dismissed the install prompt');
                }
                deferredPrompt = null;
            });
        } else {
            console.log('Install prompt not available');
        }
    },
    getVersion: () => APP_VERSION,
    getCacheNames: () => CACHE_NAMES,
    clearAllCaches: async () => {
        if ('caches' in window) {
            const keys = await caches.keys();
            for (const key of keys) {
                if (key.startsWith('medrae-')) {
                    await caches.delete(key);
                }
            }
            console.log('All caches cleared');
        }
    }
};