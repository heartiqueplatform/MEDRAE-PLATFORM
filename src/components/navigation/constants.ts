import type { IconTone } from "./types";

export const ICON_TONE_STYLES: Record<IconTone, { box: string; icon: string }> = {
    neutral: { box: "bg-gradient-to-br from-slate-500 to-slate-700 shadow-sm shadow-slate-500/30", icon: "text-white" },
    ai: { box: "bg-gradient-to-br from-purple-500 to-purple-700 shadow-sm shadow-purple-500/30", icon: "text-white" },
    learning: { box: "bg-gradient-to-br from-blue-500 to-blue-700 shadow-sm shadow-blue-500/30", icon: "text-white" },
    progress: { box: "bg-gradient-to-br from-emerald-500 to-emerald-700 shadow-sm shadow-emerald-500/30", icon: "text-white" },
    practice: { box: "bg-gradient-to-br from-rose-500 to-rose-700 shadow-sm shadow-rose-500/30", icon: "text-white" },
    alert: { box: "bg-gradient-to-br from-amber-500 to-orange-600 shadow-sm shadow-amber-500/30", icon: "text-white" },
    communication: { box: "bg-gradient-to-br from-cyan-500 to-cyan-700 shadow-sm shadow-cyan-500/30", icon: "text-white" },
    media: { box: "bg-gradient-to-br from-violet-500 to-violet-700 shadow-sm shadow-violet-500/30", icon: "text-white" },
    finance: { box: "bg-gradient-to-br from-teal-500 to-teal-700 shadow-sm shadow-teal-500/30", icon: "text-white" },
    system: { box: "bg-gradient-to-br from-gray-500 to-gray-700 shadow-sm shadow-gray-500/30", icon: "text-white" },
    people: { box: "bg-gradient-to-br from-indigo-500 to-indigo-700 shadow-sm shadow-indigo-500/30", icon: "text-white" },
    content: { box: "bg-gradient-to-br from-fuchsia-500 to-fuchsia-700 shadow-sm shadow-fuchsia-500/30", icon: "text-white" },
    premium: { box: "bg-gradient-to-br from-amber-400 via-amber-500 to-yellow-600 shadow-md shadow-amber-500/40", icon: "text-white" },
};

export const NATIVE_EASE = [0.32, 0.72, 0, 1];
export const PAGE_VARIANTS = {
    hidden: { y: "100%", opacity: 0.6, transition: { duration: 0.18, ease: "easeInOut" } },
    visible: { y: 0, opacity: 1, transition: { duration: 0.26, ease: NATIVE_EASE } },
};

export const CACHE_EXPIRY = 24 * 60 * 60 * 1000;

export const KEYS = {
    STREAK_SUMMARY: "sidebar_cache_streak_summary", // legacy — kept for backward compat but unused after refactor
    MISTAKE_COUNT: "sidebar_cache_mistake_count",
    EPISODES_COUNT: "sidebar_cache_episodes_count",
    ANNOUNCEMENTS: "sidebar_cache_announcements",
    COINS_BALANCE: "sidebar_cache_coins",
    IS_COINS_ADMIN: "sidebar_cache_is_coins_admin",
} as const;