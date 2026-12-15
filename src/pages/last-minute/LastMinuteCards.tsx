// src/pages/last-minute/LastMinuteCards.tsx
//
// The cards grid: the Premium upsell card (student + non-premium) + the
// paper cards. Includes:
//   - BubblePop (the floating emoji burst on rate/bookmark)
//   - CoverImage (onError fallback — replaces the DOM-mutating onError)
//   - PaperCreatorStrip, UserProfileModal wiring, all icons, all classes.

import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
    BookOpen, Lock, Unlock, Star, Play, Eye, Clock, Flame, Sparkles,
    Bookmark, Share2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { playSound } from "@/lib/soundManager";
import UpgradeLottie from "@/components/UpgradeLottie";
import { PaperCreatorStrip } from "@/components/last-minute/PaperCreatorStrip";
import type { Paper, UserState } from "./lastMinuteTypes";
import { fmt } from "./lastMinuteTypes";

// ── BubblePop — preserved verbatim from original ───────────
function BubblePop({ color = "#F59E0B", emoji }: { color?: string; emoji?: string }) {
    const particles = Array.from({ length: 6 });
    return (
        <span className="pointer-events-none absolute inset-0 overflow-visible z-20">
            {particles.map((_, i) => {
                const angle = (i / particles.length) * Math.PI * 2;
                const dist = 18 + (i % 3) * 4;
                const x = Math.cos(angle) * dist;
                const y = Math.sin(angle) * dist;
                return (
                    <motion.span
                        key={i}
                        initial={{ opacity: 1, x: 0, y: 0, scale: 0.5 }}
                        animate={{ opacity: 0, x, y, scale: 1.3 }}
                        transition={{ duration: 0.5, ease: "easeOut" }}
                        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] leading-none"
                        style={{ color }}
                    >
                        {emoji ?? "•"}
                    </motion.span>
                );
            })}
        </span>
    );
}

// ── CoverImage — onError fallback (replaces DOM-mutating onError) ──
function CoverImage({ src, alt }: { src?: string | null; alt: string }) {
    const [failed, setFailed] = useState(false);
    useEffect(() => { setFailed(false); }, [src]);

    if (!src || failed) {
        return (
            <div className="h-full w-full bg-slate-100 dark:bg-[#0d1117] flex items-center justify-center">
                <BookOpen className="w-12 h-12 text-slate-400 dark:text-slate-600" />
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt}
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
    );
}

interface CardsProps {
    filtered: Paper[];
    state: Record<string, UserState>;
    mode: "student" | "tutor";
    isPremium: boolean;
    bubbleKey: string | null;
    copy: any;   // LastMinuteCopy — passed through from the page
    onSelectCreator: (id: string) => void;
    onOpenPaper: (p: Paper) => void;
    onToggleBookmark: (p: Paper) => void;
    onRate: (p: Paper, n: number) => void;
    onShare: (p: Paper) => void;
    onSubscribeClick: () => void;
}

export function LastMinuteCards({
    filtered,
    state,
    mode,
    isPremium,
    bubbleKey,
    copy,
    onSelectCreator,
    onOpenPaper,
    onToggleBookmark,
    onRate,
    onShare,
    onSubscribeClick,
}: CardsProps) {
    return (
        <div className="grid gap-[8px] sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 w-full">
            {mode === "student" && !isPremium && (
                <div
                    className="group relative overflow-hidden rounded-2xl
                        bg-gradient-to-br from-amber-50 to-yellow-50
                        dark:from-amber-400/10 dark:to-yellow-400/5
                        cursor-pointer p-0
                        active:scale-[0.99] transition-transform
                        flex flex-col"
                    onClick={() => {
                        playSound("tap");
                        if (navigator.vibrate) navigator.vibrate(20);
                        onSubscribeClick();
                    }}
                    style={{ touchAction: "manipulation" }}
                >
                    <div className="relative h-60 sm:h-64 w-full overflow-hidden
                        bg-gradient-to-br from-amber-100 to-yellow-100
                        dark:from-amber-400/15 dark:to-yellow-400/10
                        flex items-center justify-center">
                        <div className="w-40 h-40 sm:w-48 sm:h-48">
                            <UpgradeLottie />
                        </div>
                        <div className="absolute top-3 left-3 bg-amber-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> PREMIUM
                        </div>
                    </div>

                    <div className="pb-2 pt-3 px-4">
                        <div className="flex items-center gap-2 flex-wrap mb-2 min-h-[20px]">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                <Star size={11} fill="currentColor" /> Best value
                            </span>
                        </div>
                        <h3 className="text-lg font-bold leading-tight text-gray-900 dark:text-gray-100 min-h-[3rem] line-clamp-2">
                            Subscribe once. Unlock every paper.
                        </h3>
                    </div>

                    <div className="px-4 pb-4 flex-1 flex flex-col">
                        <div className="flex flex-col gap-3 flex-1">
                            <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed line-clamp-2">
                                Premium members get all Last-Minute papers free, no per-paper payments.
                            </p>

                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300">
                                    All papers
                                </span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 flex items-center gap-1">
                                    <Clock className="w-3 h-3" /> Always
                                </span>
                            </div>

                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    playSound("tap");
                                    if (navigator.vibrate) navigator.vibrate(20);
                                    onSubscribeClick();
                                }}
                                className="mt-auto w-full h-12 rounded-2xl font-bold transition-all flex items-center justify-center gap-2
                                    bg-amber-600 hover:bg-amber-700 text-white
                                    shadow-lg shadow-amber-200 dark:shadow-none"
                            >
                                <Sparkles className="h-4 w-4" /> Subscribe
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {filtered.map((p) => {
                const s = state[p.id];
                const entitled = !!s?.is_entitled;
                const days = s?.expires_at
                    ? Math.max(0, Math.ceil((new Date(s.expires_at).getTime() - Date.now()) / 86400000))
                    : 0;
                const bookmarked = !!s?.is_bookmarked;
                const myRating = s?.my_rating ?? 0;
                const isHot = p.hot_score >= 20;

                const priceLabel =
                    p.access_type === "free"
                        ? "Free"
                        : p.access_type === "token"
                            ? `${p.token_cost} tk`
                            : `KSh ${p.price_kes.toLocaleString()}`;

                return (
                    <div
                        key={p.id}
                        onClick={() => onOpenPaper(p)}
                        className="group relative overflow-hidden rounded-2xl
                            bg-white dark:bg-[#161b22]
                            cursor-pointer p-0
                            active:scale-[0.99] transition-transform"
                        style={{ touchAction: "manipulation" }}
                    >
                        {/* IMAGE */}
                        <div className="relative h-60 sm:h-64 w-full overflow-hidden">
                            <CoverImage src={p.cover_image_url} alt={p.title} />

                            {p.urgency_label && (
                                <div className="absolute top-3 left-3 bg-rose-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                                    <Flame className="w-3 h-3" /> {p.urgency_label}
                                </div>
                            )}

                            <div className="absolute top-3 right-3">
                                {entitled ? (
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-white/95 backdrop-blur-md px-2 py-1 rounded-lg shadow">
                                        <Unlock className="w-3 h-3" /> {days}d LEFT
                                    </div>
                                ) : p.access_type === "free" ? (
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-white/95 backdrop-blur-md px-2 py-1 rounded-lg shadow">
                                        <Sparkles className="w-3 h-3" /> FREE
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-white/95 backdrop-blur-md px-2 py-1 rounded-lg shadow">
                                        <Lock className="w-3 h-3" /> {priceLabel}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* HEADER ROW */}
                        <div className="pb-2 pt-3 px-4">
                            <div className="flex items-center gap-2 flex-wrap mb-2 min-h-[20px]">
                                {p.rating_count > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                        <Star size={11} fill="currentColor" />
                                        {p.rating_avg.toFixed(1)}
                                        <span className="text-gray-400 font-medium">({p.rating_count})</span>
                                    </span>
                                )}
                                {p.opens_count > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                                        <Eye size={11} /> {fmt(p.opens_count)} opened
                                    </span>
                                )}
                                {isHot && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-orange-600 dark:text-orange-400">
                                        <Flame size={11} /> HOT
                                    </span>
                                )}
                            </div>

                            <h3 className="text-lg font-bold leading-tight text-gray-900 dark:text-gray-100 min-h-[3rem] line-clamp-2">
                                {p.title}
                            </h3>

                            <PaperCreatorStrip
                                creator={p.creator}
                                onSelect={(id) => onSelectCreator(id)}
                                variant="card"
                            />
                        </div>

                        {/* BODY */}
                        <div className="px-4 pb-4">
                            <div className="flex flex-col gap-3">
                                {(p.tagline || p.description) && (
                                    <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed line-clamp-2">
                                        {p.tagline || p.description}
                                    </p>
                                )}

                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                                        {p.question_count} Questions
                                    </span>
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 flex items-center gap-1">
                                        <Clock className="w-3 h-3" /> {p.duration_days}d
                                    </span>
                                    {p.exam_board && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                                            {p.exam_board}
                                        </span>
                                    )}
                                </div>

                                <button
                                    onClick={(e) => { e.stopPropagation(); onOpenPaper(p); }}
                                    className={cn(
                                        "w-full h-12 rounded-2xl font-bold transition-all flex items-center justify-center gap-2",
                                        entitled
                                            ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-200 dark:shadow-none"
                                            : "bg-primary hover:opacity-90 text-primary-foreground"
                                    )}
                                >
                                    {entitled ? (
                                        <><Play className="h-4 w-4 fill-current" /> {copy.openCta}</>
                                    ) : (
                                        <><Lock className="h-4 w-4" /> {copy.unlockCta(priceLabel)}</>
                                    )}
                                </button>
                            </div>

                            {/* ACTION ROW */}
                            <div className="pt-3 mt-1">
                                <div className="flex flex-col items-center gap-1.5 mb-2">
                                    <p className="text-[10px] font-bold uppercase tracking-wider
                                        text-slate-500 dark:text-slate-400 text-center">
                                        {myRating > 0
                                            ? copy.ratePrompt(myRating)
                                            : copy.ratePromptEmpty}
                                    </p>
                                    <div className="flex items-center justify-center gap-1">
                                        {[1, 2, 3, 4, 5].map((n) => {
                                            const filled = myRating >= n;
                                            return (
                                                <button
                                                    key={n}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        const nextRating = myRating === n ? 0 : n;
                                                        onRate(p, nextRating);
                                                    }}
                                                    className="relative flex items-center justify-center h-9 w-9 rounded-lg
                                                        bg-slate-50 dark:bg-white/[0.04]
                                                        active:scale-[0.95] transition-transform"
                                                    style={{ touchAction: "manipulation" }}
                                                    aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
                                                >
                                                    {bubbleKey === `rt:${p.id}:${n}` && <BubblePop color="#F59E0B" emoji="⭐" />}
                                                    <Star
                                                        size={18}
                                                        fill={filled ? "currentColor" : "none"}
                                                        strokeWidth={2}
                                                        className={cn(
                                                            "relative z-10 transition-colors",
                                                            filled
                                                                ? "text-amber-500"
                                                                : "text-slate-300 dark:text-slate-600"
                                                        )}
                                                    />
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onToggleBookmark(p); }}
                                        className={cn(
                                            "relative flex-1 h-9 rounded-lg flex items-center justify-center gap-1.5",
                                            "text-[10px] font-bold uppercase tracking-wider",
                                            "active:scale-[0.97] transition-transform",
                                            bookmarked
                                                ? "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-600 dark:text-emerald-400"
                                                : "bg-slate-50 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300"
                                        )}
                                        style={{ touchAction: "manipulation" }}
                                        aria-label={bookmarked ? "Remove bookmark" : "Bookmark this paper"}
                                    >
                                        {bubbleKey === `bm:${p.id}` && <BubblePop color="#10B981" emoji="🔖" />}
                                        <Bookmark size={14} fill={bookmarked ? "currentColor" : "none"} className="relative z-10" />
                                        <span className="relative z-10">{bookmarked ? copy.saveLabel.on : copy.saveLabel.off}</span>
                                    </button>

                                    <button
                                        onClick={(e) => { e.stopPropagation(); onShare(p); }}
                                        className="flex-1 h-9 rounded-lg flex items-center justify-center gap-1.5
                                            bg-slate-50 dark:bg-white/[0.04]
                                            text-slate-600 dark:text-slate-300
                                            text-[10px] font-bold uppercase tracking-wider
                                            active:scale-[0.97] transition-transform"
                                        style={{ touchAction: "manipulation" }}
                                        aria-label="Share this paper"
                                    >
                                        <Share2 size={14} />
                                        <span>{copy.shareLabel}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}