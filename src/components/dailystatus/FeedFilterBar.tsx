// src/components/dailystatus/FeedFilterBar.tsx
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Filter } from "lucide-react";
import { FILTER_META, type FeedFilter } from "./types";

export function FeedFilterBar({
    filter,
    setFilter,
    counts,
    hiddenOtherCount,
    showSeen,
    setShowSeen,
}: {
    filter: FeedFilter;
    setFilter: (f: FeedFilter) => void;
    counts: Record<FeedFilter, number>;
    hiddenOtherCount: number;
    showSeen: boolean;
    setShowSeen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!menuOpen) return;
        const onDown = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setMenuOpen(false);
            }
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setMenuOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [menuOpen]);

    const primary: { key: FeedFilter; count?: number; tone?: string }[] = [
        { key: "all" },
        { key: "mine", count: counts.mine },
        { key: "unseen" },
    ];

    const more: { key: FeedFilter; count?: number }[] = [
        { key: "seen", count: counts.seen },
        { key: "liked", count: counts.liked },
        { key: "with_image", count: counts.with_image },
        { key: "with_comments", count: counts.with_comments },
    ];

    const renderPill = (
        key: FeedFilter,
        count?: number,
        tone: string = "default"
    ) => {
        const active = filter === key;
        const base =
            "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold transition whitespace-nowrap";
        const cls = active
            ? tone === "mine"
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm"
            : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5";
        return (
            <button
                key={key}
                onClick={() => setFilter(key)}
                className={`${base} ${cls}`}
                aria-pressed={active}
                title={FILTER_META[key].label}
            >
                {FILTER_META[key].short}
                {typeof count === "number" && count > 0 && (
                    <span
                        className={`text-[9px] rounded-full px-1 tabular-nums ${active
                                ? "bg-white/20"
                                : "bg-slate-200/70 dark:bg-white/10"
                            }`}
                    >
                        {count}
                    </span>
                )}
            </button>
        );
    };

    return (
        <div className="px-4 sm:px-0 sm:max-w-[680px] sm:mx-auto">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-1">
                {primary.map((p) =>
                    renderPill(p.key, p.count, p.key === "mine" ? "mine" : "default")
                )}

                <div className="relative shrink-0" ref={menuRef}>
                    <button
                        onClick={() => setMenuOpen((v) => !v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold transition whitespace-nowrap ${["seen", "liked", "with_image", "with_comments"].includes(filter)
                                ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm"
                                : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                            }`}
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                    >
                        <Filter className="w-3 h-3" />
                        More
                    </button>

                    <AnimatePresence>
                        {menuOpen && (
                            <motion.div
                                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                                transition={{ duration: 0.14 }}
                                className="absolute left-0 top-full mt-1.5 z-50 w-56 rounded-xl bg-white dark:bg-[#1f2630] shadow-xl ring-1 ring-black/5 dark:ring-white/10 overflow-hidden"
                                role="menu"
                            >
                                {more.map((m) => {
                                    const active = filter === m.key;
                                    return (
                                        <button
                                            key={m.key}
                                            role="menuitemradio"
                                            aria-checked={active}
                                            onClick={() => {
                                                setFilter(m.key);
                                                setMenuOpen(false);
                                            }}
                                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold transition-colors ${active
                                                    ? "bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                                                }`}
                                        >
                                            <span>{FILTER_META[m.key].label}</span>
                                            <span className="flex items-center gap-1.5">
                                                {typeof m.count === "number" && m.count > 0 && (
                                                    <span className="text-[10px] text-slate-400 tabular-nums">
                                                        {m.count}
                                                    </span>
                                                )}
                                                {active && <Check className="w-3 h-3" />}
                                            </span>
                                        </button>
                                    );
                                })}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <div className="flex-1" />

                {hiddenOtherCount > 0 && (
                    <button
                        onClick={() => setShowSeen((v) => !v)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 transition whitespace-nowrap"
                        title="Your own posts always stay visible. This only affects other people's seen posts."
                    >
                        {showSeen ? "Hide seen" : `+${hiddenOtherCount} seen`}
                    </button>
                )}
            </div>
        </div>
    );
}