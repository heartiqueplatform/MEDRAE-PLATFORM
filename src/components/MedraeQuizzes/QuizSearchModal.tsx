// components/MedraeQuizzes/QuizSearchModal.tsx
"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Search, X, ArrowRight, BookOpen, Loader2 } from "lucide-react";
import type { Unit, PaperData } from "../../hooks/useUnits";

interface QuizSearchModalProps {
    open: boolean;
    onClose: () => void;
    papers: PaperData[];
    questionCountFor: (code: string) => number;
    onSelectUnit: (unit: Unit) => void;
    /** Optional: pre-fill the query (e.g. from a deep link). */
    initialQuery?: string;
}

export function QuizSearchModal({
    open,
    onClose,
    papers,
    questionCountFor,
    onSelectUnit,
    initialQuery = "",
}: QuizSearchModalProps) {
    const [query, setQuery] = useState(initialQuery);
    const [activeIdx, setActiveIdx] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    // Flatten all units once per papers change.
    const allUnits = useMemo(() => {
        const out: { unit: Unit; paperNumber: number; paperLabel: string }[] = [];
        for (const p of papers) {
            for (const u of p.units) {
                out.push({ unit: u, paperNumber: p.paperNumber, paperLabel: p.paper });
            }
        }
        return out;
    }, [papers]);

    const results = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return allUnits.slice(0, 40);
        return allUnits
            .filter(({ unit }) =>
                (unit.title ?? "").toLowerCase().includes(q) ||
                (unit.code ?? "").toLowerCase().includes(q) ||
                (unit.description ?? "").toLowerCase().includes(q) ||
                (unit.topic ?? "").toLowerCase().includes(q)
            )
            .slice(0, 60);
    }, [allUnits, query]);

    // Reset when opening/closing
    useEffect(() => {
        if (open) {
            setQuery(initialQuery);
            setActiveIdx(0);
            // Focus after paint so the animation doesn't steal it
            const t = setTimeout(() => inputRef.current?.focus(), 60);
            return () => clearTimeout(t);
        }
    }, [open, initialQuery]);

    // Keep activeIdx valid when results shrink
    useEffect(() => {
        if (activeIdx >= results.length) setActiveIdx(Math.max(0, results.length - 1));
    }, [results.length, activeIdx]);

    // Scroll active row into view
    useEffect(() => {
        if (!listRef.current) return;
        const el = listRef.current.querySelector<HTMLElement>(
            `[data-idx="${activeIdx}"]`
        );
        el?.scrollIntoView({ block: "nearest" });
    }, [activeIdx]);

    // Escape / arrow keys / Enter
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                onClose();
            } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => Math.min(results.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
                const pick = results[activeIdx];
                if (pick) {
                    e.preventDefault();
                    onSelectUnit(pick.unit);
                    onClose();
                }
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, results, activeIdx, onSelectUnit, onClose]);

    // Scroll lock while open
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

    if (typeof document === "undefined") return null;

    return createPortal(
        <AnimatePresence>
            {open && (
                <motion.div
                    key="quiz-search-modal"
                    className="fixed inset-0 z-[200] flex items-start justify-center px-0 sm:px-4 pt-0 sm:pt-[8vh]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    onClick={onClose}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Search quizzes"
                >
                    {/* Backdrop */}
                    <div
                        aria-hidden
                        className="absolute inset-0 bg-black/55 backdrop-blur-sm"
                    />

                    {/* Panel */}
                    <motion.div
                        initial={{ y: -12, opacity: 0, scale: 0.985 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: -8, opacity: 0, scale: 0.985 }}
                        transition={{ type: "spring", stiffness: 320, damping: 30 }}
                        className="relative w-full sm:max-w-2xl h-[100dvh] sm:h-auto
                                   sm:max-h-[80vh] bg-white dark:bg-[#0f141b]
                                   sm:rounded-2xl shadow-2xl
                                   border-0
                                   overflow-hidden flex flex-col"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Search bar row */}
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
                                onClick={onClose}
                                className="p-1.5 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5"
                                aria-label="Close search"
                            >
                                <X className="w-4 h-4" />
                            </button>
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
                                    const active = idx === activeIdx;
                                    const count = questionCountFor(unit.code);
                                    return (
                                        <button
                                            key={`${unit.id ?? unit.code}-${idx}`}
                                            data-idx={idx}
                                            onMouseEnter={() => setActiveIdx(idx)}
                                            onClick={() => {
                                                onSelectUnit(unit);
                                                onClose();
                                            }}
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
                                                    {unit.title || unit.code}
                                                </p>
                                                <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                                    {unit.code}
                                                    {paperLabel ? ` · ${paperLabel}` : ""}
                                                    {count > 0 ? ` · ${count} Qs` : ""}
                                                </p>
                                            </div>
                                            <ArrowRight className="w-4 h-4 text-gray-300 shrink-0" />
                                        </button>
                                    );
                                })
                            )}
                        </div>

                        {/* Footer hint */}
                        <div className="shrink-0 px-3 sm:px-4 py-2 border-t border-gray-100 dark:border-white/10 flex items-center justify-between text-[10px] text-gray-400">
                            <span className="hidden sm:inline">
                                <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↑</kbd>{" "}
                                <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↓</kbd> to navigate ·{" "}
                                <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10">↵</kbd> to open
                            </span>
                            <span>
                                {results.length} result{results.length === 1 ? "" : "s"}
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