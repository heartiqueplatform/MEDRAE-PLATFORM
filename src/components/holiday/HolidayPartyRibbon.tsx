// src/components/holiday/HolidayPartyRibbon.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lottie } from "lottie-react";
import MerryChristmasSplash from "@/components/holiday/MerryChristmasSplash";
import robotHello from "@/assets/lottie/Robot_says_hello.json";

/**
 * ─────────────────────────────────────────────────────────────
 * Holiday Ribbon — tiered by date
 * ─────────────────────────────────────────────────────────────
 * Season:   Dec 1 → Jan 7
 *
 * Two visual modes, chosen automatically by the day:
 *
 *   ┌─ MAJOR days (Dec 24, Dec 25) ───────────────────────────┐
 *   │  • Full-screen centered splash                           │
 *   │  • Merry_Christmas Lottie animation                       │
 *   │  • Big animated gradient message pill                     │
 *   │  • Confetti on Dec 25                                     │
 *   │  • Auto-hides after 10s, ✕ to dismiss early               │
 *   └───────────────────────────────────────────────────────────┘
 *
 *   ┌─ MINOR days (Dec 1–23, Dec 26–31, Jan 1–7) ─────────────┐
 *   │  • Centered modal card (smaller than major)               │
 *   │  • Robot_says_hello Lottie in a rounded-square stage      │
 *   │  • Animated gradient message pill                         │
 *   │  • Confetti on Jan 1                                      │
 *   │  • Auto-hides after 8s, ✕ to dismiss early                │
 *   └───────────────────────────────────────────────────────────┘
 *
 * Behavior shared by both modes:
 *   • Shows ONCE per browser tab session (sessionStorage flag).
 *   • `mount` prop (default true) — keeps component in DOM
 *     after hiding; set false to fully unmount.
 * ─────────────────────────────────────────────────────────────
 */

const CONFETTI_KEY = "holiday_confetti_fired_v1";
const SPLASH_SHOWN_KEY = "holiday_splash_shown_v1";

const MAJOR_AUTO_HIDE_MS = 10_000;
const MINOR_AUTO_HIDE_MS = 8_000;
const HIDE_ANIM_MS = 420;

// ─────────────────────────────────────────────────────────────
// Season window: Dec 1 → Jan 7 (inclusive)
// ─────────────────────────────────────────────────────────────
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

// ─────────────────────────────────────────────────────────────
// Day config — `major` decides which mode the component renders.
// ─────────────────────────────────────────────────────────────
type DayConfig = {
    message: string;
    emoji: string;
    bg: string;
    confetti: boolean;
    /** true → full-screen Lottie splash (Dec 24 & 25) */
    /** false → centered modal card with Robot_says_hello */
    major: boolean;
};

function getDayConfig(now: Date, name?: string): DayConfig {
    const m = now.getMonth();
    const d = now.getDate();
    const who = name ? `, ${name}` : "";

    // December
    if (m === 11) {
        if (d === 24) {
            return {
                message: `Christmas Eve is here${who}!`,
                emoji: "🎅",
                bg: "bg-gradient-to-r from-red-700 to-red-500",
                confetti: false,
                major: true,
            };
        }
        if (d === 25) {
            return {
                message: `Merry Christmas${who}!`,
                emoji: "🎄",
                bg: "bg-gradient-to-r from-red-600 via-emerald-600 to-red-600",
                confetti: true,
                major: true,
            };
        }
        if (d === 26) {
            return {
                message: `Happy Boxing Day${who}!`,
                emoji: "🎁",
                bg: "bg-gradient-to-r from-amber-600 to-red-600",
                confetti: false,
                major: false,
            };
        }
        if (d === 31) {
            return {
                message: `New Year's Eve${who} — almost there!`,
                emoji: "🎆",
                bg: "bg-gradient-to-r from-purple-700 to-pink-600",
                confetti: false,
                major: false,
            };
        }
        const line = pickFallbackLine(now);
        return {
            message: `${line.message}${who}`,
            emoji: line.emoji,
            bg: "bg-gradient-to-r from-red-600 via-amber-500 to-emerald-600",
            confetti: false,
            major: false,
        };
    }

    // January 1–7
    if (m === 0) {
        if (d === 1) {
            return {
                message: `Happy New Year${who}!`,
                emoji: "🎉",
                bg: "bg-gradient-to-r from-yellow-500 via-pink-500 to-purple-600",
                confetti: true,
                major: false,
            };
        }
        if (d === 2) {
            return {
                message: `Happy 2nd of January${who}!`,
                emoji: "🎊",
                bg: "bg-gradient-to-r from-pink-500 to-indigo-600",
                confetti: false,
                major: false,
            };
        }
        if (d === 3) {
            return {
                message: `Still celebrating${who}!`,
                emoji: "🥂",
                bg: "bg-gradient-to-r from-indigo-600 to-purple-600",
                confetti: false,
                major: false,
            };
        }
        if (d === 4) {
            return {
                message: `New year, new goals${who}!`,
                emoji: "🌟",
                bg: "bg-gradient-to-r from-purple-600 to-pink-500",
                confetti: false,
                major: false,
            };
        }
        if (d === 5) {
            return {
                message: `Fresh start energy${who}!`,
                emoji: "✨",
                bg: "bg-gradient-to-r from-pink-500 to-cyan-500",
                confetti: false,
                major: false,
            };
        }
        if (d === 6) {
            return {
                message: `Happy Epiphany Eve${who}!`,
                emoji: "🌠",
                bg: "bg-gradient-to-r from-cyan-500 to-indigo-600",
                confetti: false,
                major: false,
            };
        }
        if (d === 7) {
            return {
                message: `Last day of the season${who}!`,
                emoji: "🎇",
                bg: "bg-gradient-to-r from-amber-500 via-red-500 to-purple-600",
                confetti: false,
                major: false,
            };
        }
    }

    const line = pickFallbackLine(now);
    return {
        message: `${line.message}${who}`,
        emoji: line.emoji,
        bg: "bg-gradient-to-r from-red-600 via-amber-500 to-emerald-600",
        confetti: false,
        major: false,
    };
}

// ─────────────────────────────────────────────────────────────
// Confetti — only triggered on major days that opt in
// ─────────────────────────────────────────────────────────────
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
        setTimeout(
            () => confetti({ ...base, origin: { x: 0.5, y: 0 }, particleCount: 120 }),
            400
        );
    } catch (e) {
        console.warn("[HolidayRibbon] confetti failed:", e);
    }
}

// ─────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────
interface HolidayPartyRibbonProps {
    userName?: string;
    /** Keep mounted after hiding (default true). */
    mount?: boolean;
}

type Phase = "idle" | "showing" | "hiding" | "hidden";

export function HolidayPartyRibbon({
    userName,
    mount = true,
}: HolidayPartyRibbonProps) {
    const inSeason = useMemo(() => isHolidaySeason(), []);
    const day = useMemo(() => getDayConfig(new Date(), userName), [userName]);

    // Should we even consider showing? Check sessionStorage once.
    const shouldShowInitially = useMemo(() => {
        if (typeof window === "undefined") return false;
        if (!inSeason) return false;
        try {
            return sessionStorage.getItem(SPLASH_SHOWN_KEY) !== "1";
        } catch {
            return true;
        }
    }, [inSeason]);

    const [phase, setPhase] = useState<Phase>(
        shouldShowInitially ? "showing" : "idle"
    );

    const hideTimer = useRef<number | null>(null);
    const hideAnimTimer = useRef<number | null>(null);
    // Idempotent guard — survives re-renders / stale closures.
    const hiddenRef = useRef(false);

    // Mark as "already shown this session" as soon as we decide to show.
    useEffect(() => {
        if (phase !== "showing") return;
        try {
            sessionStorage.setItem(SPLASH_SHOWN_KEY, "1");
        } catch {
            /* ignore */
        }
    }, [phase]);

    // Stable, idempotent hide function.
    const triggerHide = useCallback(() => {
        if (hiddenRef.current) return;
        hiddenRef.current = true;

        if (hideTimer.current) {
            window.clearTimeout(hideTimer.current);
            hideTimer.current = null;
        }

        setPhase("hiding");

        hideAnimTimer.current = window.setTimeout(() => {
            setPhase(mount ? "hidden" : "idle");
        }, HIDE_ANIM_MS);
    }, [mount]);

    // Manual ✕ — same path as auto-hide, but cancels the timer first.
    const handleDismiss = useCallback(() => {
        if (hideTimer.current) {
            window.clearTimeout(hideTimer.current);
            hideTimer.current = null;
        }
        triggerHide();
    }, [triggerHide]);

    // Auto-hide — duration depends on major vs. minor day.
    useEffect(() => {
        if (phase !== "showing") return;
        if (!inSeason) return;
        if (!shouldShowInitially) return; // remounted after being shown — don't re-arm
        if (hiddenRef.current) return;

        const duration = day.major ? MAJOR_AUTO_HIDE_MS : MINOR_AUTO_HIDE_MS;
        hideTimer.current = window.setTimeout(triggerHide, duration);

        return () => {
            if (hideTimer.current) {
                window.clearTimeout(hideTimer.current);
                hideTimer.current = null;
            }
        };
    }, [phase, inSeason, shouldShowInitially, day.major, triggerHide]);

    // Clear the hide-animation timer on unmount.
    useEffect(() => {
        return () => {
            if (hideAnimTimer.current) window.clearTimeout(hideAnimTimer.current);
        };
    }, []);

    // Confetti — only on days that opt in (Dec 25, Jan 1).
    useEffect(() => {
        if (phase !== "showing") return;
        if (!inSeason || !day.confetti) return;
        try {
            const today = new Date().toISOString().split("T")[0];
            if (localStorage.getItem(CONFETTI_KEY) === today) return;
            localStorage.setItem(CONFETTI_KEY, today);
        } catch {
            /* ignore */
        }
        const t = window.setTimeout(fireConfetti, 900);
        return () => window.clearTimeout(t);
    }, [phase, inSeason, day.confetti]);

    // ── Render gates ──
    if (!inSeason) return null;
    // Fully hidden (either unmounted request, or remounted after shown).
    if (phase === "idle") return null;

    const hiding = phase === "hiding";
    const hidden = phase === "hidden";

    // ── MODE 1: MAJOR DAY — full-screen Lottie splash ──
    if (day.major) {
        return (
            <div
                role="dialog"
                aria-modal="true"
                aria-label={`Holiday greeting: ${day.message}`}
                className={`fixed inset-0 z-[9998] flex items-center justify-center
                    px-4 pointer-events-none select-none
                    holiday-splash ${hiding ? "holiday-splash-out" : ""}`}
                style={hidden ? { display: "none" } : undefined}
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

                {/* ✕ Close */}
                <button
                    onClick={handleDismiss}
                    disabled={hiding}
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

                {/* Centered stack — Lottie + message */}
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

    // ── MODE 2: MINOR DAY — centered modal card with Robot_says_hello ──
    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={`Holiday greeting: ${day.message}`}
            className={`fixed inset-0 z-[9998] flex items-center justify-center
                px-4 pointer-events-none select-none
                holiday-modal ${hiding ? "holiday-modal-out" : ""}`}
            style={hidden ? { display: "none" } : undefined}
        >
            {/* Soft backdrop — lighter than major, no blur so page stays readable */}
            <div
                aria-hidden
                className="absolute inset-0"
                style={{
                    background:
                        "radial-gradient(80% 60% at 50% 45%, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.42) 100%)",
                }}
            />

            {/* Modal card — rounded square stage + message pill */}
            <div
                className="holiday-card-in relative pointer-events-auto
                    flex flex-col items-center gap-4
                    w-[min(340px,88vw)]
                    rounded-3xl
                    bg-white/95 dark:bg-slate-900/95
                    shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)]
                    ring-1 ring-black/5
                    px-5 pt-5 pb-6"
            >
                {/* ✕ Close — anchored to the card, not the viewport */}
                <button
                    onClick={handleDismiss}
                    disabled={hiding}
                    aria-label="Close holiday greeting"
                    title="Close"
                    className="absolute -top-3 -right-3 z-20
                     h-9 w-9 rounded-full
                     flex items-center justify-center
                     bg-slate-900/90 hover:bg-slate-900 active:bg-black
                     text-white/90 hover:text-white
                     shadow-lg
                     active:scale-95 transition-all
                     disabled:opacity-50 disabled:pointer-events-none"
                    style={{
                        WebkitTapHighlightColor: "transparent",
                        touchAction: "manipulation",
                    }}
                >
                    <svg
                        viewBox="0 0 24 24"
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                </button>

                {/* Rounded-square Lottie stage */}
                <div className="holiday-lottie-in w-full flex items-center justify-center">
                    <div
                        className="rounded-2xl overflow-hidden
                            w-[220px] h-[220px] sm:w-[240px] sm:h-[240px]
                            flex items-center justify-center
                            bg-gradient-to-br from-slate-50 to-slate-100
                            dark:from-slate-800 dark:to-slate-900"
                    >
                        <Lottie
                            src={robotHello}
                            loop
                            autoplay
                            rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
                            style={{ width: "100%", height: "100%" }}
                        />
                    </div>
                </div>

                {/* Message pill */}
                <div className="holiday-msg-in text-center w-full">
                    <div
                        className={`holiday-msg-pill inline-flex items-center justify-center gap-2
                        px-4 py-2 rounded-sm
                        text-white text-[13px] sm:text-[14px]
                        font-semibold tracking-wide
                        shadow-[0_10px_30px_-10px_rgba(0,0,0,0.5)]
                        max-w-full
                        ${day.bg}`}
                        style={{ backgroundSize: "300% 100%" }}
                    >
                        <span className="text-[15px] shrink-0">{day.emoji}</span>
                        <span className="min-w-0 whitespace-normal break-words text-center leading-snug">
                            {day.message}
                        </span>
                    </div>
                </div>
            </div>

            <style>{`
        .holiday-modal { animation: holiday-modal-in 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
        .holiday-modal-out { animation: holiday-modal-out 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
        @keyframes holiday-modal-in  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes holiday-modal-out { from { opacity: 1; } to { opacity: 0; } }

        .holiday-card-in { animation: holiday-card-in 560ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        @keyframes holiday-card-in {
          0%   { opacity: 0; transform: translateY(18px) scale(0.92); filter: blur(6px); }
          60%  { opacity: 1; transform: translateY(0)    scale(1.02); filter: blur(0); }
          100% { opacity: 1; transform: translateY(0)    scale(1);    filter: blur(0); }
        }

        .holiday-lottie-in { animation: holiday-lottie-in 700ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        @keyframes holiday-lottie-in {
          0%   { opacity: 0; transform: translateY(10px) scale(0.94); }
          60%  { opacity: 1; transform: translateY(0)    scale(1.01); }
          100% { opacity: 1; transform: translateY(0)    scale(1);    }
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
          .holiday-modal, .holiday-modal-out,
          .holiday-card-in, .holiday-lottie-in,
          .holiday-msg-in, .holiday-msg-pill {
            animation: none !important;
          }
        }
      `}</style>
        </div>
    );
}