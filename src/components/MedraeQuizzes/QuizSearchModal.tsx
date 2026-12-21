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
import { CenteredModal } from "@/components/ui/CenteredModal";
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
    const countByCode = useMemo(() => {
        const m = new Map<string, number>();
        for (const { unit } of allUnits) {
            m.set(unit.code, questionCountFor(unit.code));
        }
        return m;
    }, [allUnits, questionCountFor]);

    // Single filter pass → { results, totalMatches }.
    // Was two full passes per keystroke (results + totalMatches). Now one.
    const { results, totalMatches } = useMemo(() => {
        const q = deferredQuery.trim().toLowerCase();
        if (!q) {
            return {
                results: allUnits.slice(0, 40),
                totalMatches: allUnits.length,
            };
        }
        const matched: { unit: Unit; paperLabel: string }[] = [];
        let total = 0;
        for (const item of allUnits) {
            const { unit } = item;
            if (
                (unit.title ?? "").toLowerCase().includes(q) ||
                (unit.code ?? "").toLowerCase().includes(q) ||
                (unit.description ?? "").toLowerCase().includes(q) ||
                (unit.topic ?? "").toLowerCase().includes(q)
            ) {
                total++;
                if (matched.length < 60) matched.push(item);
            }
        }
        return { results: matched, totalMatches: total };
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

    // Reset when opening — only fires on the false → true transition, so a
    // new initialQuery identity while the modal is already open does not
    // wipe the input.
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
    // Escape is handled by CenteredModal, so it is NOT handled here.
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "ArrowDown") {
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

    const truncated = totalMatches > results.length;

    return (
        <CenteredModal
            open={open}
            onClose={onClose}
            hideHeader
            maxWidthClass="sm:max-w-2xl"
            maxHeight="80vh"
            noScrollBody
            bodyClassName="min-h-0"
        >
            {/* Search bar — pinned at the top of the modal body */}
            <div className="flex items-center gap-2 px-3 sm:px-4 py-3 border-b border-gray-100 dark:border-white/10 shrink-0">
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

            {/* Results — the only scrollable region */}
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

            {/* Footer — pinned at the bottom */}
            <div className="shrink-0 px-3 sm:px-4 py-2 border-t border-gray-100 dark:border-white/10 flex items-center justify-between text-[10px] text-gray-400">
                <span className="hidden sm:inline">
                    <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↑</kbd>{" "}
                    <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↓</kbd> to navigate ·{" "}
                    <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↵</kbd> to open
                </span>
                <span>
                    {truncated
                        ? `${results.length} of ${totalMatches} result${totalMatches === 1 ? "" : "s"}`
                        : `${results.length} result${results.length === 1 ? "" : "s"}`}
                </span>
            </div>

            <style>{`
                .no-scrollbar::-webkit-scrollbar { display: none; }
                .no-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
            `}</style>
        </CenteredModal>
    );
}