// src/components/holiday/HolidayPartyRibbon.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";

/**
 * ─────────────────────────────────────────────────────────────
 * Holiday String-Light Ribbon
 * ─────────────────────────────────────────────────────────────
 * Season:   Dec 1  →  Jan 7   (inclusive, either side)
 *
 * Per-day overrides:
 *   Dec 24  Christmas Eve
 *   Dec 25  Merry Christmas           🎊 confetti
 *   Dec 26  Boxing Day
 *   Dec 31  New Year's Eve
 *   Jan 1   Happy New Year            🎊 confetti
 *   Jan 2   Happy 2nd of January
 *   Jan 3   Still celebrating
 *   Jan 4   New year, new goals
 *   Jan 5   Fresh start energy
 *   Jan 6   Happy Epiphany Eve
 *   Jan 7   Last day of the season
 *
 * All OTHER in-season days (Dec 1–23, Dec 27–30):
 *   Rotating "smart" festive line (deterministic by day-of-year)
 *
 * Behavior:
 *   • Scroll DOWN → slides up out of the way
 *   • Scroll UP   → slides back down
 *   • ✕ click     → hidden for this view only (refresh restores it)
 *   • Wrapper is pointer-events-none → never blocks clicks,
 *     except the small ✕ button.
 *   • Confetti fires ONCE per big day (Dec 25, Jan 1).
 * ─────────────────────────────────────────────────────────────
 */

const SCROLL_THRESHOLD = 8;   // px before we react to a scroll
const TUCK_Y = -84;           // how far up to slide when tucked
const CONFETTI_KEY = "holiday_confetti_fired_v1";

// ─────────────────────────────────────────────────────────────
// Season window:  Dec 1  →  Jan 7   (inclusive)
// ─────────────────────────────────────────────────────────────
function getSeasonWindow() {
    const now = new Date();
    const year = now.getFullYear();
    let start: Date, end: Date;

    if (now.getMonth() === 0) {
        // January → season started December of PREVIOUS year
        start = new Date(year - 1, 11, 1, 0, 0, 0);
        end = new Date(year, 0, 7, 23, 59, 59);
    } else if (now.getMonth() === 11) {
        // December → season ends Jan 7 of NEXT year
        start = new Date(year, 11, 1, 0, 0, 0);
        end = new Date(year + 1, 0, 7, 23, 59, 59);
    } else {
        // Feb–Nov → not in season
        start = new Date(year, 11, 1, 0, 0, 0);
        end = new Date(year, 11, 1, 0, 0, 0);
    }
    return { now, start, end };
}

export function isHolidaySeason(): boolean {
    const { now, start, end } = getSeasonWindow();
    return now >= start && now <= end;
}

// ─────────────────────────────────────────────────────────────
// Rotating "smart" fallback lines
// Stable within a day, changes across days.
// ─────────────────────────────────────────────────────────────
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
// Day config
// ─────────────────────────────────────────────────────────────
type DayConfig = {
    message: string;
    emoji: string;
    bg: string;
    confetti: boolean;
    palette: "warm" | "colorful" | "nye";
};

function getDayConfig(now: Date, name?: string): DayConfig {
    const m = now.getMonth(); // 0 = Jan, 11 = Dec
    const d = now.getDate();
    const who = name ? `, ${name}` : "";

    // ── December ──────────────────────────────────────────────
    if (m === 11) {
        if (d === 24)
            return {
                message: `Christmas Eve is here${who}!`,
                emoji: "🎅",
                bg: "bg-gradient-to-r from-red-700 to-red-500",
                confetti: false,
                palette: "warm",
            };
        if (d === 25)
            return {
                message: `Merry Christmas${who}!`,
                emoji: "🎄",
                bg: "bg-gradient-to-r from-red-600 via-emerald-600 to-red-600",
                confetti: true,
                palette: "colorful",
            };
        if (d === 26)
            return {
                message: `Happy Boxing Day${who}!`,
                emoji: "🎁",
                bg: "bg-gradient-to-r from-amber-600 to-red-600",
                confetti: false,
                palette: "warm",
            };
        if (d === 31)
            return {
                message: `New Year's Eve${who} — almost there!`,
                emoji: "🎆",
                bg: "bg-gradient-to-r from-purple-700 to-pink-600",
                confetti: false,
                palette: "nye",
            };

        // 🎯 Dec 1–23 and Dec 27–30 → smart rotating fallback
        const line = pickFallbackLine(now);
        return {
            message: `${line.message}${who}`,
            emoji: line.emoji,
            bg: "bg-gradient-to-r from-red-600 via-amber-500 to-emerald-600",
            confetti: false,
            palette: "colorful",
        };
    }

    // ── January ───────────────────────────────────────────────
    if (m === 0) {
        if (d === 1)
            return {
                message: `Happy New Year${who}!`,
                emoji: "🎉",
                bg: "bg-gradient-to-r from-yellow-500 via-pink-500 to-purple-600",
                confetti: true,
                palette: "nye",
            };
        if (d === 2)
            return {
                message: `Happy 2nd of January${who}!`,
                emoji: "🎊",
                bg: "bg-gradient-to-r from-pink-500 to-indigo-600",
                confetti: false,
                palette: "nye",
            };
        if (d === 3)
            return {
                message: `Still celebrating${who}!`,
                emoji: "🥂",
                bg: "bg-gradient-to-r from-indigo-600 to-purple-600",
                confetti: false,
                palette: "nye",
            };
        if (d === 4)
            return {
                message: `New year, new goals${who}!`,
                emoji: "🌟",
                bg: "bg-gradient-to-r from-purple-600 to-pink-500",
                confetti: false,
                palette: "nye",
            };
        if (d === 5)
            return {
                message: `Fresh start energy${who}!`,
                emoji: "✨",
                bg: "bg-gradient-to-r from-pink-500 to-cyan-500",
                confetti: false,
                palette: "nye",
            };
        if (d === 6)
            return {
                message: `Happy Epiphany Eve${who}!`,
                emoji: "🌠",
                bg: "bg-gradient-to-r from-cyan-500 to-indigo-600",
                confetti: false,
                palette: "nye",
            };
        if (d === 7)
            return {
                message: `Last day of the season${who}!`,
                emoji: "🎇",
                bg: "bg-gradient-to-r from-amber-500 via-red-500 to-purple-600",
                confetti: false,
                palette: "nye",
            };
    }

    // Fallback (outside season — shouldn't render)
    const line = pickFallbackLine(now);
    return {
        message: `${line.message}${who}`,
        emoji: line.emoji,
        bg: "bg-gradient-to-r from-red-600 via-amber-500 to-emerald-600",
        confetti: false,
        palette: "colorful",
    };
}

// ─────────────────────────────────────────────────────────────
// Confetti — once per big day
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
// Bulb palettes
// ─────────────────────────────────────────────────────────────
const PALETTES: Record<DayConfig["palette"], string[]> = {
    warm: ["#ffd166", "#ffb703", "#fb8500", "#ffd60a"],
    colorful: ["#ef4444", "#22c55e", "#f59e0b", "#3b82f6", "#ec4899", "#a855f7"],
    nye: ["#facc15", "#ec4899", "#a855f7", "#22d3ee", "#ffffff"],
};

// ─────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────
export function HolidayPartyRibbon({ userName }: { userName?: string }) {
    const inSeason = useMemo(() => isHolidaySeason(), []);
    const day = useMemo(() => getDayConfig(new Date(), userName), [userName]);

    const [dismissed, setDismissed] = useState(false);
    const [tucked, setTucked] = useState(false);
    const lastY = useRef(0);

    // ── Confetti once per big day ──────────────────────────────
    useEffect(() => {
        if (!inSeason || !day.confetti) return;
        try {
            const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
            if (localStorage.getItem(CONFETTI_KEY) === today) return;
            localStorage.setItem(CONFETTI_KEY, today);
        } catch { /* ignore */ }
        const t = setTimeout(fireConfetti, 900);
        return () => clearTimeout(t);
    }, [inSeason, day.confetti]);

    // ── Scroll tuck ────────────────────────────────────────────
    useEffect(() => {
        if (!inSeason || dismissed) return;

        const onScroll = (e: Event) => {
            const target =
                e.target === document || e.target === window
                    ? null
                    : (e.target as HTMLElement);

            const y = target
                ? target.scrollTop
                : window.scrollY || document.documentElement.scrollTop || 0;

            const dy = y - lastY.current;

            if (y <= 4) {
                setTucked(false);
                lastY.current = y;
                return;
            }
            if (Math.abs(dy) < SCROLL_THRESHOLD) {
                lastY.current = y;
                return;
            }
            setTucked(dy > 0); // down → tuck, up → reveal
            lastY.current = y;
        };

        const seedY =
            window.scrollY ||
            (document.querySelector("[data-scroll-container]") as HTMLElement | null)
                ?.scrollTop ||
            0;
        lastY.current = seedY;
        if (seedY > 4) setTucked(true);

        // capture:true → catches window AND every scrollable <main>/<div>
        window.addEventListener("scroll", onScroll, {
            passive: true,
            capture: true,
        });
        return () => {
            window.removeEventListener("scroll", onScroll, { capture: true } as any);
        };
    }, [inSeason, dismissed]);

    const handleDismiss = () => setDismissed(true);

    if (!inSeason || dismissed) return null;

    const bulbColors = PALETTES[day.palette];
    const bulbCount = 22;

    return (
        <motion.div
            key="holiday-ribbon"
            initial={false}
            animate={{ y: tucked ? TUCK_Y : 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="fixed top-0 left-0 right-0 z-[9998] pointer-events-none select-none"
            aria-hidden="true"
        >
            <div className="relative w-full">
                {/* ── String-light wire + hanging bulbs ───────────── */}
                <div className="relative w-full h-[64px]">
                    {/* Sagging wire — SVG quadratic curves */}
                    <svg
                        className="absolute inset-0 w-full h-full"
                        viewBox="0 0 1000 64"
                        preserveAspectRatio="none"
                    >
                        <defs>
                            <linearGradient id="wireGrad" x1="0" x2="1">
                                <stop offset="0%" stopColor="#3f3f46" />
                                <stop offset="50%" stopColor="#52525b" />
                                <stop offset="100%" stopColor="#3f3f46" />
                            </linearGradient>
                        </defs>
                        <path
                            d="M 0 4 Q 250 26 500 18 T 1000 4"
                            fill="none"
                            stroke="url(#wireGrad)"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                        />
                        <path
                            d="M 0 6 Q 250 30 500 22 T 1000 6"
                            fill="none"
                            stroke="rgba(0,0,0,0.15)"
                            strokeWidth="1"
                        />
                    </svg>

                    {/* Hanging bulbs on pigtails */}
                    {Array.from({ length: bulbCount }).map((_, i) => {
                        const t = (i + 0.5) / bulbCount;
                        const wireY =
                            4 + 22 * Math.sin(Math.PI * t) - 6 * Math.sin(2 * Math.PI * t);
                        const stemH = 10 + (i % 3) * 3;
                        const color = bulbColors[i % bulbColors.length];
                        const delay = (i * 0.17) % 2.4;

                        return (
                            <div
                                key={i}
                                className="absolute"
                                style={{
                                    left: `${t * 100}%`,
                                    top: 0,
                                    transform: "translateX(-50%)",
                                }}
                            >
                                {/* Pigtail stem */}
                                <div
                                    className="mx-auto"
                                    style={{
                                        width: 1,
                                        height: stemH,
                                        backgroundColor: "#3f3f46",
                                    }}
                                />
                                {/* Bulb — teardrop with glow */}
                                <motion.div
                                    className="mx-auto relative"
                                    style={{ width: 10, height: 14 }}
                                    animate={{
                                        opacity: [0.75, 1, 0.75],
                                        filter: [
                                            `drop-shadow(0 0 3px ${color})`,
                                            `drop-shadow(0 0 10px ${color})`,
                                            `drop-shadow(0 0 3px ${color})`,
                                        ],
                                    }}
                                    transition={{
                                        duration: 2,
                                        repeat: Infinity,
                                        delay,
                                        ease: "easeInOut",
                                    }}
                                >
                                    <div
                                        className="absolute inset-0"
                                        style={{
                                            background: `radial-gradient(circle at 50% 35%, #ffffff 0%, ${color} 45%, ${color} 100%)`,
                                            borderRadius: "50% 50% 50% 50% / 60% 60% 40% 40%",
                                            boxShadow: `0 0 6px ${color}, 0 0 14px ${color}66`,
                                        }}
                                    />
                                    {/* Bulb cap */}
                                    <div
                                        className="absolute left-1/2 -translate-x-1/2"
                                        style={{
                                            top: -2,
                                            width: 4,
                                            height: 3,
                                            backgroundColor: "#52525b",
                                            borderRadius: 1,
                                        }}
                                    />
                                </motion.div>
                            </div>
                        );
                    })}
                </div>

                {/* ── Day-aware banner ──────────────────────────── */}
                <div
                    className={`mx-auto mt-[-2px] w-fit rounded-b-2xl ${day.bg} px-4 py-1 text-[11px] sm:text-xs font-semibold tracking-wide text-white shadow-lg flex items-center gap-2`}
                >
                    <span>
                        {day.emoji} {day.message}
                    </span>
                    <button
                        onClick={handleDismiss}
                        className="ml-1 rounded-full bg-white/20 hover:bg-white/30 px-2 py-0.5 text-[10px] transition-colors pointer-events-auto"
                        aria-label="Dismiss holiday ribbon"
                    >
                        ✕
                    </button>
                </div>
            </div>
        </motion.div>
    );
}