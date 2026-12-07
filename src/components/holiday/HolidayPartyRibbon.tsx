// src/components/holiday/HolidayPartyRibbon.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import MerryChristmasSplash from "@/components/holiday/MerryChristmasSplash";

/**
 * ─────────────────────────────────────────────────────────────
 * Holiday Party Ribbon — centered splash
 * ─────────────────────────────────────────────────────────────
 * Season:   Dec 1 → Jan 7
 * Behavior:
 *   • Shows ONCE per browser tab session (sessionStorage flag).
 *   • Auto-hides after 10 seconds.
 *   • ✕ button (top-right) to dismiss early.
 *   • Centered Lottie + animated message below.
 *   • `mount` prop (default true) — keeps component in DOM after
 *     hiding; set false to fully unmount.
 * ─────────────────────────────────────────────────────────────
 */

const CONFETTI_KEY = "holiday_confetti_fired_v1";
const SPLASH_SHOWN_KEY = "holiday_splash_shown_v1";
const AUTO_HIDE_MS = 10_000;   // ← 10-second auto-hide
const HIDE_ANIM_MS = 420;

function getSeasonWindow() {
    const now = new Date();
    const year = now.getFullYear();
    let start: Date, end: Date;

    if (now.getMonth() === 0) {
        start = new Date(year - 1, 11, 1, 0, 0, 0);
        end = new Date(year, 0, 7, 23, 59, 59);
    } else if (now.getMonth() === 11) {
        start = new Date(year, 11, 1, 0, 0, 0);
        end = new Date(year + 1, 0, 7, 23, 59, 59);
    } else {
        start = new Date(year, 11, 1, 0, 0, 0);
        end = new Date(year, 11, 1, 0, 0, 0);
    }
    return { now, start, end };
}

export function isHolidaySeason(): boolean {
    const { now, start, end } = getSeasonWindow();
    return now >= start && now <= end;
}

const FALLBACK_LINES: { message: string; emoji: string }[] = [
    { message: "Happy Holidays", emoji: "✨" },
    { message: "Season's Greetings", emoji: "🎄" },
    { message: "Warm wishes this season", emoji: "🌟" },
    { message: "Tis the season to be jolly", emoji: "🎅" },
    { message: "Sending festive cheer", emoji: "🎁" },
    { message: "Enjoy the magic of December", emoji: "❄️" },
    { message: "Christmas is in the air", emoji: "🎶" },
    { message: "Every day is a gift", emoji: "🎀" },
    { message: "Peace, joy, and good vibes", emoji: "🕊️" },
    { message: "Celebrate the season", emoji: "🥂" },
    { message: "Lights on, hearts warm", emoji: "🕯️" },
    { message: "Countdown to Christmas", emoji: "⏳" },
    { message: "Stay cozy, stay bright", emoji: "☕" },
    { message: "Joy to the world", emoji: "🌍" },
];

function dayOfYear(d: Date): number {
    const start = new Date(d.getFullYear(), 0, 0);
    const diff = d.getTime() - start.getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function pickFallbackLine(now: Date) {
    return FALLBACK_LINES[dayOfYear(now) % FALLBACK_LINES.length];
}

type DayConfig = {
    message: string;
    emoji: string;
    bg: string;
    confetti: boolean;
};

function getDayConfig(now: Date, name?: string): DayConfig {
    const m = now.getMonth();
    const d = now.getDate();
    const who = name ? `, ${name}` : "";

    if (m === 11) {
        if (d === 24) return { message: `Christmas Eve is here${who}!`, emoji: "🎅", bg: "bg-gradient-to-r from-red-700 to-red-500", confetti: false };
        if (d === 25) return { message: `Merry Christmas${who}!`, emoji: "🎄", bg: "bg-gradient-to-r from-red-600 via-emerald-600 to-red-600", confetti: true };
        if (d === 26) return { message: `Happy Boxing Day${who}!`, emoji: "🎁", bg: "bg-gradient-to-r from-amber-600 to-red-600", confetti: false };
        if (d === 31) return { message: `New Year's Eve${who} — almost there!`, emoji: "🎆", bg: "bg-gradient-to-r from-purple-700 to-pink-600", confetti: false };
        const line = pickFallbackLine(now);
        return { message: `${line.message}${who}`, emoji: line.emoji, bg: "bg-gradient-to-r from-red-600 via-amber-500 to-emerald-600", confetti: false };
    }

    if (m === 0) {
        if (d === 1) return { message: `Happy New Year${who}!`, emoji: "🎉", bg: "bg-gradient-to-r from-yellow-500 via-pink-500 to-purple-600", confetti: true };
        if (d === 2) return { message: `Happy 2nd of January${who}!`, emoji: "🎊", bg: "bg-gradient-to-r from-pink-500 to-indigo-600", confetti: false };
        if (d === 3) return { message: `Still celebrating${who}!`, emoji: "🥂", bg: "bg-gradient-to-r from-indigo-600 to-purple-600", confetti: false };
        if (d === 4) return { message: `New year, new goals${who}!`, emoji: "🌟", bg: "bg-gradient-to-r from-purple-600 to-pink-500", confetti: false };
        if (d === 5) return { message: `Fresh start energy${who}!`, emoji: "✨", bg: "bg-gradient-to-r from-pink-500 to-cyan-500", confetti: false };
        if (d === 6) return { message: `Happy Epiphany Eve${who}!`, emoji: "🌠", bg: "bg-gradient-to-r from-cyan-500 to-indigo-600", confetti: false };
        if (d === 7) return { message: `Last day of the season${who}!`, emoji: "🎇", bg: "bg-gradient-to-r from-amber-500 via-red-500 to-purple-600", confetti: false };
    }

    const line = pickFallbackLine(now);
    return { message: `${line.message}${who}`, emoji: line.emoji, bg: "bg-gradient-to-r from-red-600 via-amber-500 to-emerald-600", confetti: false };
}

async function fireConfetti() {
    try {
        const mod = await import("canvas-confetti");
        const confetti = mod.default ?? mod;
        const base = {
            particleCount: 90,
            spread: 70,
            startVelocity: 45,
            ticks: 200,
            zIndex: 9997,
            colors: ["#ef4444", "#22c55e", "#f59e0b", "#3b82f6", "#ec4899", "#ffffff"],
        };
        confetti({ ...base, origin: { x: 0.2, y: 0 } });
        setTimeout(() => confetti({ ...base, origin: { x: 0.8, y: 0 } }), 200);
        setTimeout(() => confetti({ ...base, origin: { x: 0.5, y: 0 }, particleCount: 120 }), 400);
    } catch (e) {
        console.warn("[HolidaySplash] confetti failed:", e);
    }
}

interface HolidayPartyRibbonProps {
    userName?: string;
    /** Keep mounted after hiding (default true). */
    mount?: boolean;
}

export function HolidayPartyRibbon({
    userName,
    mount = true,
}: HolidayPartyRibbonProps) {
    const inSeason = useMemo(() => isHolidaySeason(), []);
    const day = useMemo(() => getDayConfig(new Date(), userName), [userName]);

    const [visible, setVisible] = useState(() => {
        if (typeof window === "undefined") return false;
        if (!inSeason) return false;
        try {
            return sessionStorage.getItem(SPLASH_SHOWN_KEY) !== "1";
        } catch {
            return true;
        }
    });

    const [hiding, setHiding] = useState(false);
    const [dismissing, setDismissing] = useState(false);
    const [unmounted, setUnmounted] = useState(false);
    const hideTimer = useRef<number | null>(null);

    // ⭐ SHARED DISMISS — used by both the auto-hide timer and the ✕ button.
    //   Guaranteed to run only once, even if both fire.
    const triggerHide = () => {
        if (dismissing) return;
        setDismissing(true);
        setHiding(true);
        window.setTimeout(() => {
            if (mount) setUnmounted(true);
            else setVisible(false);
        }, HIDE_ANIM_MS);
    };

    // ⭐ 10-second auto-hide
    useEffect(() => {
        if (!visible || !inSeason) return;
        try {
            sessionStorage.setItem(SPLASH_SHOWN_KEY, "1");
        } catch { /* ignore */ }

        hideTimer.current = window.setTimeout(triggerHide, AUTO_HIDE_MS);

        return () => {
            if (hideTimer.current) window.clearTimeout(hideTimer.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible, inSeason, mount]);

    // Confetti once per big day
    useEffect(() => {
        if (!visible || unmounted || !inSeason || !day.confetti) return;
        try {
            const today = new Date().toISOString().split("T")[0];
            if (localStorage.getItem(CONFETTI_KEY) === today) return;
            localStorage.setItem(CONFETTI_KEY, today);
        } catch { /* ignore */ }
        const t = setTimeout(fireConfetti, 900);
        return () => clearTimeout(t);
    }, [visible, unmounted, inSeason, day.confetti]);

    // ⭐ Manual ✕ — same handler, plus cancel the auto-hide timer
    const handleDismiss = () => {
        if (hideTimer.current) {
            window.clearTimeout(hideTimer.current);
            hideTimer.current = null;
        }
        triggerHide();
    };

    if (!inSeason) return null;
    if (!visible && !mount) return null;
    if (!visible && mount && unmounted) {
        return (
            <div aria-hidden="true" style={{ display: "none" }}>
                <MerryChristmasSplash />
            </div>
        );
    }

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={`Holiday greeting: ${day.message}`}
            className={`fixed inset-0 z-[9998] flex items-center justify-center
                        px-4 pointer-events-none select-none
                        holiday-splash ${hiding ? "holiday-splash-out" : ""}`}
            style={unmounted ? { display: "none" } : undefined}
        >
            {/* Backdrop */}
            <div
                aria-hidden
                className="absolute inset-0"
                style={{
                    background:
                        "radial-gradient(120% 90% at 50% 40%, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0.72) 100%)",
                    backdropFilter: "blur(6px)",
                    WebkitBackdropFilter: "blur(6px)",
                }}
            />

            {/* ⭐ MANUAL CLOSE BUTTON — for anyone who can't wait 10s */}
            <button
                onClick={handleDismiss}
                disabled={dismissing}
                aria-label="Close holiday greeting"
                title="Close"
                className="pointer-events-auto absolute top-4 right-4 z-20
                           h-11 w-11 rounded-full
                           flex items-center justify-center
                           bg-black/55 hover:bg-black/75 active:bg-black
                           text-white/90 hover:text-white
                           shadow-lg backdrop-blur-sm
                           active:scale-95 transition-all
                           disabled:opacity-50 disabled:pointer-events-none"
                style={{
                    WebkitTapHighlightColor: "transparent",
                    touchAction: "manipulation",
                }}
            >
                <svg
                    viewBox="0 0 24 24"
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <path d="M6 6l12 12M18 6L6 18" />
                </svg>
            </button>

            {/* Centered stack */}
            <div className="relative flex flex-col items-center justify-center gap-6 max-w-md w-full">
                <div className="holiday-lottie-in">
                    <MerryChristmasSplash size={320} />
                </div>

                <div className="holiday-msg-in text-center">
                    <div
                        className={`holiday-msg-pill inline-flex items-center gap-2
                                    px-5 py-2 rounded-full
                                    text-white text-[14px] sm:text-[15px]
                                    font-semibold tracking-wide
                                    shadow-[0_10px_30px_-10px_rgba(0,0,0,0.6)]
                                    ${day.bg}`}
                        style={{ backgroundSize: "300% 100%" }}
                    >
                        <span className="text-[16px]">{day.emoji}</span>
                        <span>{day.message}</span>
                    </div>
                </div>
            </div>

            <style>{`
                .holiday-splash { animation: holiday-splash-in 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
                .holiday-splash-out { animation: holiday-splash-out 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
                @keyframes holiday-splash-in { from { opacity: 0; } to { opacity: 1; } }
                @keyframes holiday-splash-out { from { opacity: 1; } to { opacity: 0; } }

                .holiday-lottie-in { animation: holiday-lottie-in 700ms cubic-bezier(0.22, 1, 0.36, 1) both; }
                @keyframes holiday-lottie-in {
                    0%   { opacity: 0; transform: translateY(12px) scale(0.92); filter: blur(6px); }
                    60%  { opacity: 1; transform: translateY(0)   scale(1.01); filter: blur(0); }
                    100% { opacity: 1; transform: translateY(0)   scale(1);     filter: blur(0); }
                }

                .holiday-msg-in { animation: holiday-msg-in 700ms 180ms cubic-bezier(0.22, 1, 0.36, 1) both; }
                @keyframes holiday-msg-in {
                    0%   { opacity: 0; transform: translateY(10px); }
                    100% { opacity: 1; transform: translateY(0); }
                }

                .holiday-msg-pill { animation: holiday-flow 8s ease-in-out infinite; }
                @keyframes holiday-flow {
                    0%   { background-position:   0% 50%; }
                    50%  { background-position: 100% 50%; }
                    100% { background-position:   0% 50%; }
                }

                @media (prefers-reduced-motion: reduce) {
                    .holiday-splash, .holiday-splash-out,
                    .holiday-lottie-in, .holiday-msg-in, .holiday-msg-pill {
                        animation: none !important;
                    }
                }
            `}</style>
        </div>
    );
}