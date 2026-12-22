// src/components/system/OfflineOverlay.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Wifi, Check } from "lucide-react";
import { useConnectivity } from "@/context/ConnectivityContext";
import OfflineLottie from "@/components/OfflineLottie";

const vibrate = (pattern: number | number[] = 20) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(pattern);
    }
};
const tap = () => vibrate(15);

const DISMISSED_KEY = "offline_overlay_dismissed";
const SHOW_DELAY_MS = 900; // don't flash on transient blips

export function OfflineOverlay() {
    const { isOnline, recheck } = useConnectivity();

    const [open, setOpen] = useState(false);
    const [mounted, setMounted] = useState(false);

    /**
     * Was the user offline when this session first mounted?
     * - `null`  → not yet determined (first render)
     * - `true`  → cold‑opened offline → full overlay allowed
     * - `false` → started online → NEVER show the full overlay this session;
     *             mid‑session losses are handled by <OfflineBanner />
     */
    const startedOfflineRef = useRef<boolean | null>(null);
    const showTimerRef = useRef<number | null>(null);

    useEffect(() => {
        setMounted(true);
    }, []);

    /* ---- Snapshot initial connectivity exactly once ---- */
    useEffect(() => {
        if (!mounted) return;
        if (startedOfflineRef.current === null) {
            startedOfflineRef.current = !isOnline;
        }
    }, [mounted, isOnline]);

    /* ---- Decide whether to show the blocking overlay ---- */
    useEffect(() => {
        if (!mounted) return;

        // Determine session-start state if not yet set.
        if (startedOfflineRef.current === null) {
            startedOfflineRef.current = !isOnline;
        }

        const startedOffline = startedOfflineRef.current === true;

        if (!isOnline && startedOffline) {
            // Cold-opened offline. Give a short grace period so a quick
            // reconnect during boot doesn't flash the overlay.
            if (showTimerRef.current !== null) window.clearTimeout(showTimerRef.current);
            showTimerRef.current = window.setTimeout(() => {
                const dismissed =
                    typeof sessionStorage !== "undefined" &&
                    sessionStorage.getItem(DISMISSED_KEY) === "1";
                if (!dismissed) setOpen(true);
            }, SHOW_DELAY_MS);
            return;
        }

        // If we got here:
        //   • started online (any subsequent offline is banner-only), OR
        //   • back online after a cold-offline boot
        if (showTimerRef.current !== null) {
            window.clearTimeout(showTimerRef.current);
            showTimerRef.current = null;
        }

        if (isOnline && open) {
            // Connection came back while the overlay was up — auto-dismiss.
            setOpen(false);
            vibrate([10, 40, 10]);
            try { sessionStorage.removeItem(DISMISSED_KEY); } catch { /* silent */ }
        }
    }, [isOnline, mounted, open]);

    useEffect(() => () => {
        if (showTimerRef.current !== null) window.clearTimeout(showTimerRef.current);
    }, []);

    const handleContinue = () => {
        tap();
        try { sessionStorage.setItem(DISMISSED_KEY, "1"); } catch { /* silent */ }
        setOpen(false);
    };

    const handleRetry = async () => {
        tap();
        await recheck();
    };

    if (!open || !mounted) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[2147483647] bg-white dark:bg-[#0d1117] flex flex-col animate-in fade-in duration-200"
            role="dialog"
            aria-modal="true"
            aria-labelledby="offline-title"
            aria-describedby="offline-desc"
        >
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="min-h-full flex flex-col items-center justify-center px-5 sm:px-8 lg:px-12 py-8 sm:py-10 max-w-2xl mx-auto w-full">
                    <div className="w-48 h-48 sm:w-60 sm:h-60 md:w-72 md:h-72 lg:w-80 lg:h-80 xl:w-[360px] xl:h-[360px] shrink-0">
                        <OfflineLottie />
                    </div>

                    <div className="mt-6 sm:mt-8 text-center space-y-2 max-w-md">
                        <h2 id="offline-title" className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                            You're offline
                        </h2>
                        <p id="offline-desc" className="text-sm sm:text-base text-slate-500 dark:text-slate-400 leading-relaxed">
                            <span className="font-bold text-red-600 dark:text-red-500">Medrae</span>{" "}
                            <span className="font-bold text-slate-900 dark:text-white">Nursing</span>{" "}
                            needs a connection to load. You can continue offline to browse what's already cached, or retry once you're back on Wi‑Fi or mobile data.
                        </p>
                    </div>

                    <div className="mt-6 sm:mt-8 w-full max-w-sm rounded-2xl bg-slate-50 dark:bg-white/[0.03] px-4 sm:px-5 py-3.5 sm:py-4 space-y-2.5">
                        {[
                            "Cached lessons and notes stay available",
                            "Your progress is saved locally",
                            "Everything syncs automatically on reconnect",
                        ].map((line, i) => (
                            <div key={i} className="flex items-start gap-2.5">
                                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" strokeWidth={2.4} />
                                <span className="text-[13px] sm:text-sm text-slate-600 dark:text-slate-300 leading-snug">{line}</span>
                            </div>
                        ))}
                    </div>

                    <div className="mt-6 sm:mt-8 w-full max-w-sm space-y-2.5">
                        <button
                            type="button"
                            onClick={handleContinue}
                            className="w-full h-12 sm:h-13 rounded-2xl bg-violet-600 text-white text-sm sm:text-base font-bold active:scale-[0.97] transition-transform flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60"
                            style={{ touchAction: "manipulation" }}
                        >
                            Continue offline
                        </button>

                        <button
                            type="button"
                            onClick={handleRetry}
                            className="w-full h-11 rounded-2xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 text-xs sm:text-[13px] font-semibold active:scale-[0.97] transition-transform flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40"
                            style={{ touchAction: "manipulation" }}
                        >
                            <Wifi className="h-3.5 w-3.5" strokeWidth={2.4} />
                            Retry connection
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}