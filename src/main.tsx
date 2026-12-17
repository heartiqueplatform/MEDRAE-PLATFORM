
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";
import "./polyfills";

import AuthGate from "@/auth/AuthGate";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "@/context/AuthProvider";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "@fontsource/poppins/800.css";
import { HelmetProvider } from "react-helmet-async";

/**
 * Medrae version information.
 * This is informational only. The service worker manages asset caching.
 */
const APP_VERSION = "2.0.222223";

const CACHE_NAMES = {
    static: `medrae-static-${APP_VERSION}`,
    api: `medrae-api-cache-${APP_VERSION}`,
    assets: `medrae-assets-${APP_VERSION}`,
};

/**
 * PWA controls
 */
let updateSW: (reloadPage?: boolean) => Promise<void>;
let deferredPrompt: any = null;

/**
 * Clean up only caches owned by this version manager.
 *
 * IMPORTANT:
 * Never delete the service worker's caches here.
 */
const cleanupOldCaches = async () => {
    if (!("caches" in window)) return;

    try {
        const cacheNames = await caches.keys();
        const currentCaches = Object.values(CACHE_NAMES);

        const ownedPrefixes = [
            "medrae-static-",
            "medrae-api-cache-",
            "medrae-assets-",
        ];

        for (const name of cacheNames) {
            const isOwnedCache = ownedPrefixes.some(prefix =>
                name.startsWith(prefix)
            );

            if (isOwnedCache && !currentCaches.includes(name)) {
                console.log("Deleting outdated app cache:", name);
                await caches.delete(name);
            }
        }
    } catch (error) {
        console.warn("Cache cleanup failed:", error);
    }
};

/**
 * Initialize version information.
 * No cache deletion or asset downloading happens here.
 */
const initPWA = () => {
    const storedVersion = localStorage.getItem("appVersion");

    if (storedVersion !== APP_VERSION) {
        localStorage.setItem("appVersion", APP_VERSION);
        console.log("Medrae app version:", APP_VERSION);
    }
};

/**
 * Register service-worker lifecycle listeners.
 *
 * Asset caching is handled by src/sw.ts.
 * Do not create another fetch interceptor or asset cache here.
 */
const setupPWA = async () => {
    if (!("serviceWorker" in navigator)) return;

    try {
        const registration = await navigator.serviceWorker.ready;

        console.log("Service Worker ready:", registration.scope);

        navigator.serviceWorker.addEventListener(
            "controllerchange",
            () => {
                console.log("Service Worker updated");
                void cleanupOldCaches();
            }
        );

        registration.addEventListener("updatefound", () => {
            const newWorker = registration.installing;

            if (!newWorker) return;

            newWorker.addEventListener("statechange", () => {
                if (
                    newWorker.state === "installed" &&
                    navigator.serviceWorker.controller
                ) {
                    console.log("New Medrae version installed");
                }
            });
        });

    } catch (error) {
        console.error("Service Worker setup failed:", error);
    }
};

/**
 * Performance monitor.
 * Kept for compatibility with existing app components.
 */
export const PerformanceMonitor = {
    supabaseCalls: 0,

    trackCall: (url: string, size: number) => {
        PerformanceMonitor.supabaseCalls++;

        if (size > 50000) {
            console.warn(
                `Heavy response: ${url} is ${Math.round(size / 1024)}KB`
            );
        }
    },
};

/**
 * Register the PWA.
 *
 * The service worker handles asset caching.
 * No additional fetch interceptor is installed.
 */
updateSW = registerSW({
    immediate: true,

    onNeedRefresh() {
        console.log("New Medrae version available");

        const isInExam =
            window.location.pathname.includes("/exam") ||
            window.location.pathname.includes("/simulation");

        localStorage.setItem("pwaUpdatePending", "true");

        if (isInExam) {
            console.log(
                "Update postponed because the student is in an exam."
            );
            return;
        }

        window.dispatchEvent(
            new CustomEvent("pwa-update-available", {
                detail: {
                    message: "A new version is available. Update now?",
                    update: () => updateSW(true),
                },
            })
        );
    },

    onOfflineReady() {
        console.log("Medrae is ready to work offline");

        window.dispatchEvent(
            new CustomEvent("pwa-offline-ready", {
                detail: {
                    message: "Medrae is ready to work offline",
                },
            })
        );
    },

    onRegisteredSW(swUrl, registration) {
        console.log("Service Worker registered:", swUrl);

        if (registration) {
            console.log("Service Worker registration active");
        }

        if (localStorage.getItem("pwaUpdatePending") === "true") {
            window.dispatchEvent(
                new CustomEvent("pwa-update-available", {
                    detail: {
                        message: "A new version is available. Update now?",
                        update: () => updateSW(true),
                    },
                })
            );
        }
    },
});

/**
 * Handle PWA installation.
 */
window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();

    deferredPrompt = event;
    (window as any).__deferredInstallPrompt = event;

    console.log("Medrae can be installed");

    window.dispatchEvent(
        new CustomEvent("pwa-install-ready", {
            detail: {
                prompt: deferredPrompt,
            },
        })
    );
});

window.addEventListener("appinstalled", () => {
    console.log("Medrae was installed as a PWA");

    if (window.gtag) {
        window.gtag("event", "pwa_installed");
    }
});

/**
 * Online/offline browser events.
 * ConnectivityContext handles actual connectivity verification.
 */
window.addEventListener("online", () => {
    console.log("Browser reports that Medrae is online");

    window.dispatchEvent(new CustomEvent("pwa-online"));
});

window.addEventListener("offline", () => {
    console.log("Browser reports that Medrae is offline");

    window.dispatchEvent(new CustomEvent("pwa-offline"));
});

/**
 * Service worker error handling.
 */
window.addEventListener("error", (event) => {
    if (!event.message?.includes("ServiceWorker")) return;

    if (navigator.serviceWorker?.controller) {
        console.error("Service Worker error:", event.message);
    } else {
        console.warn(
            "Service Worker warning: no active controller",
            event.message
        );
    }
});

/**
 * Render the application immediately.
 * Never wait for the service worker before showing the UI.
 */
const initApp = async () => {
    initPWA();

    const rootElement = document.getElementById("root");

    if (!rootElement) {
        throw new Error("Medrae root element was not found.");
    }

    const root = createRoot(rootElement);

    root.render(
        <BrowserRouter
            future={{
                v7_relativeSplatPath: true,
                v7_startTransition: true,
            }}
        >
            <HelmetProvider>
                <AuthProvider>
                    <AuthGate>
                        <App />
                    </AuthGate>
                </AuthProvider>
            </HelmetProvider>
        </BrowserRouter>
    );

    // Service-worker setup runs in the background.
    if ("serviceWorker" in navigator) {
        void setupPWA();
    }
};

initApp().catch(console.error);

/**
 * Expose PWA controls for existing app components.
 */
(window as any).__pwa = {
    updateApp: () => {
        if (updateSW) {
            void updateSW(true);
            console.log("Manual Medrae update triggered");
        }
    },

    getUpdateStatus: () => {
        return localStorage.getItem("pwaUpdatePending") === "true";
    },

    clearUpdateStatus: () => {
        localStorage.removeItem("pwaUpdatePending");
        localStorage.removeItem("pwaAutoUpdateTimeout");
    },

    installApp: () => {
        if (!deferredPrompt) {
            console.log("Install prompt is not available");
            return;
        }

        deferredPrompt.prompt();

        deferredPrompt.userChoice.then((result: any) => {
            console.log("Install prompt result:", result.outcome);
            deferredPrompt = null;
        });
    },

    getVersion: () => APP_VERSION,

    getCacheNames: () => CACHE_NAMES,

    clearAllCaches: async () => {
        if (!("caches" in window)) return;

        const cacheNames = await caches.keys();

        for (const name of cacheNames) {
            if (name.startsWith("medrae-")) {
                await caches.delete(name);
            }
        }

        console.log("All Medrae caches cleared");
    },
};
