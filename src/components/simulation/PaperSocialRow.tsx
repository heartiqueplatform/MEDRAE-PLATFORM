// src/components/simulation/PaperSocialRow.tsx
"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Flame, Heart, Sparkles, Star, ThumbsUp, Zap, MessageCircle } from "lucide-react";
import type { PaperStats, ReactionKind } from "./types";

const REACTIONS: {
    kind: ReactionKind;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    label: string;
    color: string;
    ring: string;
}[] = [
        { kind: "like", Icon: ThumbsUp, label: "Like", color: "text-blue-600", ring: "border-blue-400" },
        { kind: "love", Icon: Heart, label: "Love", color: "text-rose-600", ring: "border-rose-400" },
        { kind: "fire", Icon: Flame, label: "Fire", color: "text-orange-500", ring: "border-orange-400" },
        { kind: "clap", Icon: Sparkles, label: "Clap", color: "text-violet-600", ring: "border-violet-400" },
        { kind: "wow", Icon: Zap, label: "Wow", color: "text-amber-500", ring: "border-amber-400" },
    ];

function SplashRing({ ring }: { ring: string }) {
    return (
        <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <motion.span
                initial={{ scale: 0.3, opacity: 0.6 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className={`absolute h-8 w-8 rounded-full border-2 ${ring}`}
            />
            <motion.span
                initial={{ scale: 0.2, opacity: 0.5 }}
                animate={{ scale: 1.3, opacity: 0 }}
                transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
                className={`absolute h-8 w-8 rounded-full bg-current ${ring.replace("border-", "bg-")} opacity-30`}
            />
        </span>
    );
}

export function PaperSocialRow({
    paperId,
    stats,
    currentUserId,
    onRefreshStats,
    onOpenComments,
    variant = "full",
}: {
    paperId: string;
    stats?: PaperStats | null;
    currentUserId?: string | null;
    onRefreshStats?: (paperId: string) => void;
    onOpenComments?: () => void;
    /** "full" — icons + words (Simulation page); "compact" — icons only (dashboard). */
    variant?: "full" | "compact";
}) {
    const [localReactions, setLocalReactions] = useState<ReactionKind[]>(
        stats?.my_reaction_kinds ?? []
    );
    const [localRating, setLocalRating] = useState<number | null>(
        stats?.my_rating ?? null
    );
    const [splashKey, setSplashKey] = useState<Record<string, number>>({});
    const splashTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

    const triggerSplash = (kind: ReactionKind) => {
        setSplashKey((prev) => ({ ...prev, [kind]: (prev[kind] ?? 0) + 1 }));
        if (splashTimers.current[kind]) clearTimeout(splashTimers.current[kind]);
        splashTimers.current[kind] = setTimeout(() => {
            setSplashKey((prev) => {
                const next = { ...prev };
                delete next[kind];
                return next;
            });
        }, 650);
    };

    const likeCount = stats?.like_count ?? 0;
    const commentCount = stats?.comment_count ?? 0;
    const ratingAvg = stats?.rating_avg ?? 0;
    const ratingCount = stats?.rating_count ?? 0;

    const toggleReaction = async (kind: ReactionKind) => {
        if (!currentUserId) return;
        const was = localReactions.includes(kind);
        setLocalReactions((prev) =>
            was ? prev.filter((k) => k !== kind) : [...prev, kind]
        );
        triggerSplash(kind);
        const { togglePaperReaction } = await import("./hooks/paperReactions");
        const ok = await togglePaperReaction(paperId, kind, currentUserId, was);
        if (!ok) {
            setLocalReactions((prev) =>
                was ? [...prev, kind] : prev.filter((k) => k !== kind)
            );
            return;
        }
        onRefreshStats?.(paperId);
    };

    const setRating = async (value: number) => {
        if (!currentUserId) return;
        const prev = localRating;
        setLocalRating(value);
        const { setPaperRating } = await import("./hooks/paperReactions");
        const ok = await setPaperRating(paperId, value, currentUserId);
        if (!ok) {
            setLocalRating(prev);
            return;
        }
        onRefreshStats?.(paperId);
    };

    const compact = variant === "compact";

    return (
        <div className="space-y-2">
            {/* Reactions */}
            <div className="flex items-center gap-1.5 flex-wrap">
                {REACTIONS.map(({ kind, Icon, label, color, ring }) => {
                    const active = localReactions.includes(kind);
                    const splashing = !!splashKey[kind];
                    return (
                        <motion.button
                            key={kind}
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                void toggleReaction(kind);
                            }}
                            aria-pressed={active}
                            aria-label={label}
                            whileTap={{ scale: 0.9 }}
                            className={`relative overflow-visible h-8 rounded-full flex items-center justify-center gap-1 transition-colors ${compact ? "w-8" : "pl-2 pr-2.5"
                                } ${active
                                    ? `bg-white ring-1 ring-slate-200 shadow-sm ${color}`
                                    : "bg-slate-100 hover:bg-slate-200 text-slate-500"
                                }`}
                        >
                            <motion.span
                                animate={active ? { scale: [1, 1.2, 1] } : { scale: 1 }}
                                transition={{ duration: 0.35, ease: "easeOut" }}
                                className="inline-flex"
                            >
                                <Icon
                                    className={`${compact ? "w-4 h-4" : "w-3.5 h-3.5"} ${active ? "fill-current" : ""}`}
                                    strokeWidth={2.2}
                                />
                            </motion.span>
                            {!compact && (
                                <span className="text-[11px] font-bold leading-none">
                                    {label}
                                </span>
                            )}

                            <AnimatePresence>
                                {splashing && (
                                    <motion.span
                                        key={splashKey[kind]}
                                        className="pointer-events-none absolute inset-0"
                                    >
                                        <SplashRing ring={ring} />
                                    </motion.span>
                                )}
                            </AnimatePresence>
                        </motion.button>
                    );
                })}
                {likeCount > 0 && (
                    <span className="ml-1 text-[11px] font-bold text-slate-500 tabular-nums">
                        {likeCount}
                    </span>
                )}
            </div>

            {/* Stars */}
            <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => {
                    const filled = (localRating ?? 0) >= n;
                    return (
                        <button
                            key={n}
                            onClick={(e) => {
                                e.stopPropagation();
                                void setRating(n);
                            }}
                            aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
                            className="transition-transform active:scale-90"
                        >
                            <Star
                                className={`w-3.5 h-3.5 ${filled ? "fill-amber-400 text-amber-400" : "text-slate-300"}`}
                            />
                        </button>
                    );
                })}
                {ratingCount > 0 && (
                    <span className="ml-1 text-[11px] font-bold text-slate-500 tabular-nums">
                        {ratingAvg.toFixed(1)} ({ratingCount})
                    </span>
                )}
            </div>

            {/* Comments button */}
            {onOpenComments && (
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        onOpenComments();
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 hover:text-blue-600 transition-colors"
                >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {commentCount === 0
                        ? "Add a comment"
                        : `${commentCount} comment${commentCount === 1 ? "" : "s"}`}
                </button>
            )}
        </div>
    );
}