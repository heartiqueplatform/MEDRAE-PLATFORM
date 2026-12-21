// src/components/system/OfflineOverlay.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { WifiOff, Wifi, Check } from "lucide-react";
import { useConnectivity } from "@/context/ConnectivityContext";
import { playSound } from "@/lib/soundManager";
import OfflineLottie from "@/components/OfflineLottie";

const vibrate = (pattern: number | number[] = 20) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(pattern);
    }
};
const tap = () => vibrate(15);
const DISMISSED_KEY = "offline_overlay_dismissed";
const SHOW_DELAY_MS = 900; // don't flash the overlay on transient blips

export function OfflineOverlay() {
    const { isOnline, recheck } = useConnectivity();

    const [open, setOpen] = useState(false);
    const [showRecovered, setShowRecovered] = useState(false);
    const [mounted, setMounted] = useState(false);
    const wasOfflineRef = useRef(false);
    const showTimerRef = useRef<number | null>(null);

    useEffect(() => { setMounted(true); }, []);

    useEffect(() => {
        if (!isOnline) {
            // Delay the overlay. If we flip back online within the delay,
            // the user never sees it. This kills the flash on slow networks.
            if (showTimerRef.current !== null) window.clearTimeout(showTimerRef.current);
            showTimerRef.current = window.setTimeout(() => {
                const dismissed =
                    typeof sessionStorage !== "undefined" &&
                    sessionStorage.getItem(DISMISSED_KEY) === "1";
                if (!dismissed) setOpen(true);
                wasOfflineRef.current = true;
            }, SHOW_DELAY_MS);
        } else {
            if (showTimerRef.current !== null) {
                window.clearTimeout(showTimerRef.current);
                showTimerRef.current = null;
            }
            setOpen(false);
            if (wasOfflineRef.current) {
                setShowRecovered(true);
                vibrate([10, 40, 10]);
                try { sessionStorage.removeItem(DISMISSED_KEY); } catch { /* silent */ }
                const t = window.setTimeout(() => setShowRecovered(false), 3000);
                wasOfflineRef.current = false;
                return () => window.clearTimeout(t);
            }
        }
    }, [isOnline]);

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
        // Re-probe in place instead of a full reload — keeps state, faster on 3G.
        await recheck();
    };

    if (showRecovered && isOnline && mounted) {
        return createPortal(
            <div className="fixed top-3 inset-x-0 z-[2147483647] px-3 pointer-events-none flex justify-center">
                <div
                    className="pointer-events-auto rounded-full px-2.5 py-1 bg-emerald-50 dark:bg-emerald-400/10 flex items-center gap-1.5"
                    role="status"
                    aria-live="polite"
                >
                    <Wifi className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={2.4} />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Online
                    </span>
                </div>
            </div>,
            document.body
        );
    }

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
                            works best when connected. No internet connection detected — you can still browse what's already loaded. New content will sync once you're back online.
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