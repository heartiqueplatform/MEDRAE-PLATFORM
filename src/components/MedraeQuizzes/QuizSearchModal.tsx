// components/MedraeQuizzes/QuizSearchModal.tsx
"use client";

import React, {
    useEffect,
    useMemo,
    useRef,
    useState,
    useDeferredValue,
    useCallback,
    memo,
} from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
    Search,
    X,
    ArrowRight,
    BookOpen,
    HelpCircle,
    Shuffle,
    Compass,
    Sparkles,
} from "lucide-react";
import type { Unit, PaperData } from "../../hooks/useUnits";

/* ─── haptics ────────────────────────────────────────────── */
const vibrate = (pattern: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
            navigator.vibrate(pattern);
        } catch {
            /* silent */
        }
    }
};

interface QuizSearchModalProps {
    open: boolean;
    onClose: () => void;
    papers: PaperData[];
    questionCountFor: (code: string) => number;
    onSelectUnit: (unit: Unit) => void;
    initialQuery?: string;
    onRandom?: () => void;
    onRecommend?: () => void;
}

/* ─── memoized row — the biggest perf win ────────────────── */
type RowProps = {
    idx: number;
    active: boolean;
    title: string;
    subtitle: string;
    onHover: (idx: number) => void;
    onPick: (idx: number) => void;
};

const ResultRow = memo(function ResultRow({
    idx,
    active,
    title,
    subtitle,
    onHover,
    onPick,
}: RowProps) {
    return (
        <button
            data-idx={idx}
            onMouseEnter={() => onHover(idx)}
            onClick={() => onPick(idx)}
            className={`w-full flex items-center gap-3 px-2.5 sm:px-3 py-2.5 rounded-xl text-left transition-colors ${active
                ? "bg-blue-50 dark:bg-blue-500/10"
                : "hover:bg-gray-50 dark:hover:bg-white/5"
                }`}
        >
            <div className="h-9 w-9 shrink-0 rounded-lg bg-gradient-to-br from-blue-500/10 to-emerald-500/10 flex items-center justify-center">
                <BookOpen className="w-4 h-4 text-blue-500" />
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-gray-900 dark:text-white truncate">
                    {title}
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                    {subtitle}
                </p>
            </div>
            <ArrowRight className="w-4 h-4 text-gray-300 shrink-0" />
        </button>
    );
});

export function QuizSearchModal({
    open,
    onClose,
    papers,
    questionCountFor,
    onSelectUnit,
    initialQuery = "",
    onRandom,
    onRecommend,
}: QuizSearchModalProps) {
    const [query, setQuery] = useState(initialQuery);
    const [activeIdx, setActiveIdx] = useState(0);
    const [showHelp, setShowHelp] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const wasOpenRef = useRef(false);

    // ✅ Defer filtering so typing stays 60fps
    const deferredQuery = useDeferredValue(query);

    // Flatten once per papers change
    const allUnits = useMemo(() => {
        const out: { unit: Unit; paperLabel: string }[] = [];
        for (const p of papers) {
            for (const u of p.units) {
                out.push({ unit: u, paperLabel: p.paper });
            }
        }
        return out;
    }, [papers]);

    // Precompute question counts per unit code once per allUnits change.
    // Turns O(rows × units) linear scans into O(1) lookups on every render.
    const countByCode = useMemo(() => {
        const m = new Map<string, number>();
        for (const { unit } of allUnits) {
            m.set(unit.code, questionCountFor(unit.code));
        }
        return m;
    }, [allUnits, questionCountFor]);

    const results = useMemo(() => {
        const q = deferredQuery.trim().toLowerCase();
        if (!q) return allUnits.slice(0, 40);
        return allUnits
            .filter(({ unit }) =>
                (unit.title ?? "").toLowerCase().includes(q) ||
                (unit.code ?? "").toLowerCase().includes(q) ||
                (unit.description ?? "").toLowerCase().includes(q) ||
                (unit.topic ?? "").toLowerCase().includes(q)
            )
            .slice(0, 60);
    }, [allUnits, deferredQuery]);

    // Total match count before slicing — used to tell the user when the list
    // is truncated. Cheap: same filter, no slice. Reuses the same predicate.
    const totalMatches = useMemo(() => {
        const q = deferredQuery.trim().toLowerCase();
        if (!q) return allUnits.length;
        let n = 0;
        for (const { unit } of allUnits) {
            if (
                (unit.title ?? "").toLowerCase().includes(q) ||
                (unit.code ?? "").toLowerCase().includes(q) ||
                (unit.description ?? "").toLowerCase().includes(q) ||
                (unit.topic ?? "").toLowerCase().includes(q)
            ) n++;
        }
        return n;
    }, [allUnits, deferredQuery]);

    // Refs mirrored for the keyboard handler so it can be registered once
    // per `open` transition instead of on every keystroke / arrow press.
    const resultsRef = useRef(results);
    resultsRef.current = results;
    const activeIdxRef = useRef(activeIdx);
    activeIdxRef.current = activeIdx;

    // Derived clamp — prevents a one-frame "no row highlighted" flicker
    // when the list shrinks and activeIdx is temporarily out of range.
    const safeActiveIdx =
        results.length === 0
            ? -1
            : Math.min(activeIdx, results.length - 1);

    // Reset when opening — ✅ vibrate + rAF focus (no janky setTimeout)
    // Only fires on the false → true transition, so a new initialQuery
    // identity while the modal is already open does not wipe the input.
    useEffect(() => {
        if (open && !wasOpenRef.current) {
            setQuery(initialQuery);
            setActiveIdx(0);
            setShowHelp(false);
            vibrate(12);
            const id = requestAnimationFrame(() => inputRef.current?.focus());
            wasOpenRef.current = true;
            return () => cancelAnimationFrame(id);
        }
        if (!open) {
            wasOpenRef.current = false;
        }
    }, [open, initialQuery]);

    // Keep activeIdx in-range in state (so the next arrow press starts from
    // the clamped value). The render uses safeActiveIdx so there is no
    // flicker frame in between.
    useEffect(() => {
        if (results.length === 0) {
            if (activeIdx !== 0) setActiveIdx(0);
            return;
        }
        if (activeIdx >= results.length) {
            setActiveIdx(results.length - 1);
        }
    }, [results.length, activeIdx]);

    // Scroll active row into view — only when activeIdx REALLY changes,
    // and only while the modal is open (not while it animates out).
    useEffect(() => {
        if (!open) return;
        if (!listRef.current) return;
        if (safeActiveIdx < 0) return;
        const el = listRef.current.querySelector<HTMLElement>(
            `[data-idx="${safeActiveIdx}"]`
        );
        el?.scrollIntoView({ block: "nearest" });
    }, [open, safeActiveIdx]);

    // Keyboard nav — listener registered once per open transition.
    // Reads latest results / activeIdx from refs, so no churn on keystrokes.
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                onClose();
            } else if (e.key === "ArrowDown") {
                e.preventDefault();
                const len = resultsRef.current.length;
                if (len === 0) return;
                setActiveIdx((i) => Math.min(len - 1, i + 1));
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
                const idx = Math.min(
                    activeIdxRef.current,
                    resultsRef.current.length - 1
                );
                const pick = resultsRef.current[idx];
                if (pick) {
                    e.preventDefault();
                    vibrate(10);
                    onSelectUnit(pick.unit);
                    onClose();
                }
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onSelectUnit, onClose]);

    // Scroll lock
    useEffect(() => {
        if (!open) return;
        const prevBody = document.body.style.overflow;
        const prevHtml = document.documentElement.style.overflow;
        document.body.style.overflow = "hidden";
        document.documentElement.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prevBody;
            document.documentElement.style.overflow = prevHtml;
        };
    }, [open]);

    // Stable pick handler — ResultRow's memo stays effective across keystrokes.
    const handlePick = useCallback(
        (idx: number) => {
            const pick = resultsRef.current[idx];
            if (!pick) return;
            vibrate(10);
            onSelectUnit(pick.unit);
            onClose();
        },
        [onSelectUnit, onClose]
    );

    if (typeof document === "undefined") return null;

    const truncated = totalMatches > results.length;

    return createPortal(
        <AnimatePresence>
            {open && (
                <motion.div
                    key="quiz-search-modal"
                    className="fixed inset-0 z-[200] flex items-start justify-center px-0 sm:px-4 pt-0 sm:pt-[8vh]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    onClick={onClose}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Search quizzes"
                >
                    <div
                        aria-hidden
                        className="absolute inset-0 bg-black/55 backdrop-blur-sm"
                    />

                    <motion.div
                        initial={{ y: -8, opacity: 0, scale: 0.99 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: -6, opacity: 0, scale: 0.99 }}
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="relative w-full sm:max-w-2xl h-[100dvh] sm:h-auto
                                   sm:max-h-[80vh] bg-white dark:bg-[#0f141b]
                                   sm:rounded-2xl shadow-2xl
                                   border-0
                                   overflow-hidden flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Search bar */}
                        <div className="flex items-center gap-2 px-3 sm:px-4 py-3 border-b border-gray-100 dark:border-white/10 shrink-0 safe-top">
                            <Search className="w-4 h-4 text-gray-400 shrink-0" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={query}
                                onChange={(e) => {
                                    setQuery(e.target.value);
                                    setActiveIdx(0);
                                }}
                                placeholder="Search units, topics, descriptions…"
                                autoComplete="off"
                                className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none"
                            />
                            {query ? (
                                <button
                                    onClick={() => {
                                        vibrate(8);
                                        setQuery("");
                                        setActiveIdx(0);
                                        inputRef.current?.focus();
                                    }}
                                    className="p-1 rounded-md text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5"
                                    aria-label="Clear search"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            ) : null}
                            <button
                                onClick={() => {
                                    vibrate(8);
                                    onClose();
                                }}
                                className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5"
                                aria-label="Close search"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Explore strip */}
                        <div className="shrink-0 px-3 sm:px-4 py-2 border-b border-gray-100 dark:border-white/10">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                    <Sparkles className="w-3 h-3 text-blue-500" />
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                        Explore
                                    </span>
                                </div>
                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={() => {
                                            vibrate(8);
                                            setShowHelp((v) => !v);
                                        }}
                                        aria-label="Search tips"
                                        className={`p-1.5 rounded-lg transition-colors ${showHelp
                                            ? "text-blue-600 bg-blue-50 dark:bg-blue-500/10"
                                            : "text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5"
                                            }`}
                                    >
                                        <HelpCircle className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={() => {
                                            vibrate(10);
                                            onRandom?.();
                                            onClose();
                                        }}
                                        disabled={!onRandom}
                                        aria-label="Random unit"
                                        className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-gray-100 dark:hover:bg-white/5 disabled:opacity-40"
                                    >
                                        <Shuffle className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={() => {
                                            vibrate(10);
                                            onRecommend?.();
                                            onClose();
                                        }}
                                        disabled={!onRecommend}
                                        aria-label="Recommended unit"
                                        className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-gray-100 dark:hover:bg-white/5 disabled:opacity-40"
                                    >
                                        <Compass className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            <AnimatePresence>
                                {showHelp && (
                                    <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: "auto" }}
                                        exit={{ opacity: 0, height: 0 }}
                                        transition={{ duration: 0.15 }}
                                        className="overflow-hidden"
                                    >
                                        <div className="mt-2 rounded-xl bg-gray-50 dark:bg-white/[0.04] p-3 space-y-2 text-xs">
                                            <div className="flex gap-2">
                                                <Shuffle className="w-4 h-4 text-blue-500 shrink-0" />
                                                <p className="text-gray-600 dark:text-gray-300">
                                                    <span className="font-bold text-gray-900 dark:text-white">
                                                        Random:
                                                    </span>{" "}
                                                    picks a surprise unit.
                                                </p>
                                            </div>
                                            <div className="flex gap-2">
                                                <Compass className="w-4 h-4 text-emerald-500 shrink-0" />
                                                <p className="text-gray-600 dark:text-gray-300">
                                                    <span className="font-bold text-gray-900 dark:text-white">
                                                        Recommend:
                                                    </span>{" "}
                                                    units you haven't completed.
                                                </p>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Results */}
                        <div
                            ref={listRef}
                            className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-2 sm:px-3 py-2"
                        >
                            {results.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
                                    <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-white/5 flex items-center justify-center mb-3">
                                        <Search className="w-5 h-5 text-gray-400" />
                                    </div>
                                    <p className="text-sm font-semibold text-gray-900 dark:text-white">
                                        No matches
                                    </p>
                                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                        Try a different keyword — e.g. “cardiac”, “paper 2”, or a unit code.
                                    </p>
                                </div>
                            ) : (
                                results.map(({ unit, paperLabel }, idx) => {
                                    const count = countByCode.get(unit.code) ?? 0;
                                    const subtitle =
                                        `${unit.code}${paperLabel ? ` · ${paperLabel}` : ""
                                        }${count > 0 ? ` · ${count} Qs` : ""}`;
                                    return (
                                        <ResultRow
                                            key={unit.id ?? unit.code}
                                            idx={idx}
                                            active={idx === safeActiveIdx}
                                            title={unit.title || unit.code}
                                            subtitle={subtitle}
                                            onHover={setActiveIdx}
                                            onPick={handlePick}
                                        />
                                    );
                                })
                            )}
                        </div>

                        {/* Footer */}
                        <div className="shrink-0 px-3 sm:px-4 py-2 border-t border-gray-100 dark:border-white/10 flex items-center justify-between text-[10px] text-gray-400">
                            <span className="hidden sm:inline">
                                <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↑</kbd>{" "}
                                <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↓</kbd> to navigate ·{" "}
                                <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↵</kbd> to open
                            </span>
                            <span>
                                {/* Footer count: shows "N of M results" when the
                                    list is truncated, otherwise "N results".
                                    To revert to the old text, replace the
                                    expression below with:
                                      {results.length} result{results.length === 1 ? "" : "s"} */}
                                {truncated
                                    ? `${results.length} of ${totalMatches} result${totalMatches === 1 ? "" : "s"}`
                                    : `${results.length} result${results.length === 1 ? "" : "s"}`}
                            </span>
                        </div>

                        <style>{`
                            .no-scrollbar::-webkit-scrollbar { display: none; }
                            .no-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
                        `}</style>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
}