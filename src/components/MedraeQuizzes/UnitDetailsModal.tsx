import React from "react";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
    Play, BookOpen, CheckCircle2, Lock, Sparkles,
    BookMarked, Layers, Tag, Star, Bookmark, Share2,
} from "lucide-react";
import { useUser } from "@supabase/auth-helpers-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { playSound } from "@/lib/soundManager";
import type { Unit } from "@/hooks/useUnits";
import { getLevelVariant, getQuizTypeColor, getRoleLabel, markUnitStarted } from "./shared";

type LocalState = {
    bookmarked?: boolean;
    rating?: number;
    difficultyVote?: "easy" | "ok" | "hard";
};

type Props = {
    unit: Unit | null;
    onClose: () => void;
    questionCount: number;
    isPremium: boolean;
    freeUnits: string[];
    getLocal: (id: string) => LocalState;
    isBubble: (key: string) => boolean;
    difficultyBubble: string | null;
    onBubble: (key: string) => void;
    onDifficultyBubble: (key: string | null) => void;
    onPatchMirror: (id: string, patch: LocalState) => void;
    onRate: (id: string, stars: number) => void;
    onToggleBookmark: (id: string) => void;
    onReportShare: (id: string) => void;
    onVoteDifficulty: (id: string, key: "easy" | "ok" | "hard") => void;
    onCreatorSelect: (userId: string) => void;
    BubblePop: React.ComponentType<{ color?: string; emoji?: string }>;
};

export function UnitDetailsModal({
    unit, onClose, questionCount, isPremium, freeUnits,
    getLocal, isBubble, difficultyBubble,
    onBubble, onDifficultyBubble, onPatchMirror,
    onRate, onToggleBookmark, onReportShare, onVoteDifficulty,
    onCreatorSelect, BubblePop,
}: Props) {
    const user = useUser();
    const navigate = useNavigate();

    return (
        <CenteredModal
            open={!!unit}
            onClose={onClose}
            title={unit?.title ?? "Unit details"}
            maxWidthClass="max-w-md"
            maxHeight="90vh"
        >
            {unit && (
                <div className="px-4 pt-3 pb-4 space-y-3">
                    {unit.description && (
                        <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">{unit.description}</p>
                    )}

                    {unit.creator_name && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                if (!unit.created_by) return;
                                if (navigator.vibrate) navigator.vibrate(20);
                                onClose();
                                onCreatorSelect(unit.created_by);
                            }}
                            disabled={!unit.created_by}
                            className="w-full flex items-center gap-3 text-left rounded-lg -m-1 p-1 hover:bg-white dark:hover:bg-white/[0.04] active:scale-[0.985] transition-all touch-manipulation disabled:cursor-default disabled:hover:bg-transparent"
                        >
                            {unit.creator_avatar ? (
                                <img
                                    src={unit.creator_avatar}
                                    alt={unit.creator_name}
                                    className="h-11 w-11 rounded-full object-cover shrink-0 ring-2 ring-slate-200 dark:ring-white/[0.08]"
                                    onError={(e) => (e.currentTarget.style.display = "none")}
                                />
                            ) : (
                                <div className="h-11 w-11 rounded-full bg-slate-200 dark:bg-white/[0.08] flex items-center justify-center text-base font-bold text-slate-500 dark:text-slate-400 shrink-0 ring-2 ring-slate-200 dark:ring-white/[0.08]">
                                    {unit.creator_name.charAt(0).toUpperCase()}
                                </div>
                            )}
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Created by</p>
                                <p className="text-[15px] font-bold text-slate-900 dark:text-white truncate">{unit.creator_name}</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {getRoleLabel(unit.creator_role)}
                                    {unit.creator_institution && ` · ${unit.creator_institution}`}
                                </p>
                                {(unit.creator_verified || unit.creator_nck_verified || unit.creator_tier) && (
                                    <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                                        {unit.creator_tier === "gold" && (
                                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">Gold</span>
                                        )}
                                        {unit.creator_nck_verified && (
                                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">NCK ✓</span>
                                        )}
                                        {unit.creator_verified && (
                                            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
                                                <CheckCircle2 size={20} strokeWidth={2.5} /> Verified
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                            {user?.id === unit.created_by && (
                                <span className="shrink-0 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500 text-white shadow-sm shadow-emerald-500/30">You</span>
                            )}
                        </button>
                    )}

                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Details</p>
                        <div className="grid grid-cols-2 gap-2">
                            {unit.topic && (
                                <div className="flex items-center gap-2.5 rounded-xl bg-blue-50 dark:bg-blue-400/10 px-3 py-2.5">
                                    <div className="h-8 w-8 rounded-full bg-blue-100 dark:bg-blue-400/[0.12] flex items-center justify-center shrink-0">
                                        <Tag className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Topic</p>
                                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{unit.topic}</p>
                                    </div>
                                </div>
                            )}
                            {unit.course && (
                                <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-400/10 px-3 py-2.5">
                                    <div className="h-8 w-8 rounded-full bg-emerald-100 dark:bg-emerald-400/[0.12] flex items-center justify-center shrink-0">
                                        <BookMarked className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Course</p>
                                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{unit.course}</p>
                                    </div>
                                </div>
                            )}
                            {unit.block && (
                                <div className="flex items-center gap-2.5 rounded-xl bg-violet-50 dark:bg-violet-400/10 px-3 py-2.5">
                                    <div className="h-8 w-8 rounded-full bg-violet-100 dark:bg-violet-400/[0.12] flex items-center justify-center shrink-0">
                                        <Layers className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Block</p>
                                        <p className="text-xs font-bold text-slate-900 dark:text-white">Block {unit.block}</p>
                                    </div>
                                </div>
                            )}
                            {unit.unit && (
                                <div className="flex items-center gap-2.5 rounded-xl bg-amber-50 dark:bg-amber-400/10 px-3 py-2.5">
                                    <div className="h-8 w-8 rounded-full bg-amber-100 dark:bg-amber-400/[0.12] flex items-center justify-center shrink-0">
                                        <BookOpen className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Unit</p>
                                        <p className="text-xs font-bold text-slate-900 dark:text-white">Unit {unit.unit}</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={getLevelVariant(unit.level)} className="font-bold">{unit.level}</Badge>
                        {unit.paperNumber !== 6 && (
                            <Badge variant="secondary" className="bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-none font-bold">
                                {questionCount} Questions
                            </Badge>
                        )}
                        {unit.quiz_type && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getQuizTypeColor(unit.quiz_type)}`}>
                                {unit.quiz_type.toUpperCase()}
                            </span>
                        )}
                        {(() => {
                            const cs = Array.isArray(unit.curricula) && unit.curricula.length > 0
                                ? unit.curricula.filter((c) => c === "BSN" || c === "KRCHN")
                                : (unit.curricula_count ?? 1) >= 2
                                    ? (["BSN", "KRCHN"] as const)
                                    : [];

                            if (cs.length >= 2) {
                                return (
                                    <span
                                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300"
                                        title="This unit is available in both BSN and KRCHN"
                                    >
                                        <Layers size={10} className="shrink-0" />
                                        BSN <span className="opacity-50">+</span> KRCHN
                                    </span>
                                );
                            }
                            if (cs.length === 1) {
                                const only = cs[0];
                                const cls = only === "BSN"
                                    ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-400/10 dark:text-indigo-300"
                                    : "bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300";
                                return (
                                    <span
                                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cls}`}
                                        title={`Available in ${only} only`}
                                    >
                                        {only} only
                                    </span>
                                );
                            }
                            return null;
                        })()}
                    </div>

                    {unit.id && (
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">How hard was this?</p>
                            <div className="flex gap-2">
                                {[
                                    { key: "easy" as const, label: "Too Easy", emoji: "😌", color: "#10B981" },
                                    { key: "ok" as const, label: "Just Right", emoji: "🎯", color: "#3B82F6" },
                                    { key: "hard" as const, label: "Tough", emoji: "🔥", color: "#EA580C" },
                                ].map(({ key, label, emoji, color }) => {
                                    const selected = getLocal(unit.id!).difficultyVote === key;
                                    const isBubbling = difficultyBubble === key;
                                    return (
                                        <button
                                            key={key}
                                            onClick={() => {
                                                if (navigator.vibrate) navigator.vibrate([20, 30, 40]);
                                                onDifficultyBubble(key);
                                                onPatchMirror(unit.id!, { difficultyVote: key });
                                                onVoteDifficulty(unit.id!, key);
                                            }}
                                            className={`relative flex-1 py-2.5 rounded-xl text-xs font-bold transition-all overflow-visible active:scale-[0.97] ${selected
                                                ? "bg-blue-50 dark:bg-blue-400/10 text-blue-700 dark:text-blue-300"
                                                : "bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"}`}
                                            style={{ touchAction: "manipulation" }}
                                        >
                                            {isBubbling && <BubblePop color={color} emoji={emoji} />}
                                            <motion.span
                                                key={selected ? "on" : "off"}
                                                initial={{ scale: 1 }}
                                                animate={isBubbling ? { scale: [1, 1.35, 1] } : { scale: 1 }}
                                                transition={{ duration: 0.35 }}
                                                className="relative z-10 block text-base mb-0.5"
                                            >
                                                {emoji}
                                            </motion.span>
                                            <span className="relative z-10">{label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {unit.paperNumber !== 6 && unit.id && (
                        <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-3 space-y-3">
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 text-center">
                                    {getLocal(unit.id).rating
                                        ? `You rated ${getLocal(unit.id).rating} ${getLocal(unit.id).rating === 1 ? "star" : "stars"} · tap again to clear`
                                        : "Tap a star to rate"}
                                </p>
                                <div className="flex items-center justify-center gap-0">
                                    {[1, 2, 3, 4, 5].map((n) => {
                                        const filled = (getLocal(unit.id!).rating ?? 0) >= n;
                                        return (
                                            <button
                                                key={n}
                                                onClick={() => {
                                                    const current = getLocal(unit.id!).rating ?? 0;
                                                    const next = current === n ? 0 : n;
                                                    onBubble(`rt:${unit.code}:${n}`);
                                                    onPatchMirror(unit.id!, { rating: next === 0 ? undefined : next });
                                                    onRate(unit.id!, next);
                                                    if (navigator.vibrate) navigator.vibrate(20);
                                                }}
                                                className="relative flex items-center justify-center h-11 w-11 rounded-md active:scale-[0.92] transition-transform touch-manipulation"
                                                style={{ touchAction: "manipulation" }}
                                                aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
                                            >
                                                {isBubble(`rt:${unit.code}:${n}`) && <BubblePop color="#F59E0B" emoji="⭐" />}
                                                <Star
                                                    size={26}
                                                    fill={filled ? "currentColor" : "none"}
                                                    strokeWidth={1.75}
                                                    className={`relative z-10 transition-colors ${filled ? "text-amber-500" : "text-slate-300 dark:text-slate-600"}`}
                                                />
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => {
                                        onBubble(`bm:${unit.code}`);
                                        const next = !getLocal(unit.id!).bookmarked;
                                        onPatchMirror(unit.id!, { bookmarked: next });
                                        onToggleBookmark(unit.id!);
                                        if (navigator.vibrate) navigator.vibrate(30);
                                    }}
                                    className={`relative flex-1 flex items-center justify-center gap-1.5 h-11 rounded-xl text-[12px] font-bold transition-colors active:scale-[0.97] touch-manipulation ${getLocal(unit.id).bookmarked
                                        ? "bg-emerald-100 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400"
                                        : "bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"}`}
                                >
                                    {isBubble(`bm:${unit.code}`) && <BubblePop color="#10B981" emoji="🔖" />}
                                    <Bookmark
                                        size={15}
                                        fill={getLocal(unit.id).bookmarked ? "currentColor" : "none"}
                                        className="relative z-10 shrink-0"
                                    />
                                    <span className="relative z-10">{getLocal(unit.id).bookmarked ? "Saved" : "Save"}</span>
                                </button>

                                <button
                                    onClick={async () => {
                                        const url = `${window.location.origin}/quiz?unit=${encodeURIComponent(unit.title)}`;
                                        try {
                                            if (navigator.share) await navigator.share({ title: unit.title, url });
                                            else await navigator.clipboard.writeText(url);
                                            onReportShare(unit.id!);
                                        } catch { /* cancelled */ }
                                    }}
                                    className="flex-1 flex items-center justify-center gap-1.5 h-11 rounded-xl text-[12px] font-bold bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 active:scale-[0.97] transition-transform touch-manipulation"
                                >
                                    <Share2 size={15} className="shrink-0" />
                                    <span>Share</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {unit.paperNumber === 6 ? (
                        <button
                            onClick={() => {
                                onClose();
                                playSound("tap");
                                if (navigator.vibrate) navigator.vibrate(50);
                                navigate(`/guide?unit=${encodeURIComponent(unit.code)}`);
                            }}
                            className="w-full h-11 rounded-xl bg-amber-500 text-white text-sm font-bold active:scale-[0.97] transition-transform flex items-center justify-center gap-2"
                            style={{ touchAction: "manipulation" }}
                        >
                            <BookOpen className="h-4 w-4" /> Read guide
                        </button>
                    ) : isPremium || freeUnits.includes(unit.code?.trim() || "") || unit.is_free ? (
                        <button
                            onClick={() => {
                                onClose();
                                markUnitStarted(unit.code);
                                playSound("start");
                                if (navigator.vibrate) navigator.vibrate(50);
                                navigate(`/quiz?unit=${encodeURIComponent(unit.title)}`);
                            }}
                            className={`w-full h-11 rounded-xl text-white text-sm font-bold active:scale-[0.97] transition-transform flex items-center justify-center gap-2 ${unit.paperNumber === 1.5 ? "bg-sky-600" : "bg-blue-600"}`}
                            style={{ touchAction: "manipulation" }}
                        >
                            {unit.paperNumber === 1.5 ? <Sparkles className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                            {unit.paperNumber === 1.5 ? "Take a break" : "Start quiz"}
                        </button>
                    ) : (
                        <button
                            className="w-full h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-400 dark:text-slate-500 text-sm font-bold cursor-not-allowed flex items-center justify-center gap-2"
                            disabled
                        >
                            <Lock className="h-4 w-4" /> Premium content
                        </button>
                    )}
                </div>
            )}
        </CenteredModal>
    );
}