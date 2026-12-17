import React, { useState, useEffect, memo } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Link } from "react-router-dom";
import {
    Play, BookOpen, CheckCircle2, Zap, Lock, Sparkles, HelpCircle,
    Star, Flame, Users,
    Layers,
} from "lucide-react";
import { playSound } from "@/lib/soundManager";
import type { Unit, PaperData } from "@/hooks/useUnits";
import { useAuth } from "@/context/AuthProvider";
import { UserAvatar } from "@/components/ui/Avatar";
import {
    getAccentGradient, getLevelVariant, getQuizTypeColor,
    hasStartedQuiz, markUnitStarted,
} from "./shared";

type Stats = {
    ratingAvg: number;
    ratingCount: number;
    startCount: number;
    recentStarts24h: number;
} | null;

type Props = {
    unit: Unit;
    paper: PaperData;
    index: number;
    questionCount: number;
    isUnitFree: boolean;
    isPremium: boolean;
    stats: Stats;
    bookmarked: boolean;
    isHot: boolean;
    isBubble: (key: string) => boolean;
    onSelectUnit: (unit: Unit) => void;
    onCreatorSelect: (userId: string) => void;
    onBubble: (key: string) => void;
    onReportStart: (quizId: string) => void;
    BubblePop: React.ComponentType<{ color?: string; emoji?: string }>;
};

function UnitCardInner({
    unit, paper, questionCount, isUnitFree, isPremium,
    stats, isHot, isBubble, onSelectUnit, onCreatorSelect, onBubble, onReportStart, BubblePop,
}: Props) {
    const { user } = useAuth();
    const hasStarted = hasStartedQuiz(unit.code);
    const isHelpUnit = paper.paperNumber === 6;

    // Track image load failure per unit. Reset when the URL changes so a
    // recycled card for a different unit does not keep the old error state.
    const [imgError, setImgError] = useState(false);
    useEffect(() => {
        setImgError(false);
    }, [unit.image_url]);

    const showImage = !!unit.image_url && !imgError;

    return (
        <Card
            className="group relative overflow-hidden transition-all duration-300
        rounded-2xl border-0 bg-white dark:bg-[#161b22] shadow-sm cursor-pointer p-0
        active:scale-[0.995]"
            onClick={() => onSelectUnit(unit)}
        >
            <div className="relative h-60 sm:h-64 w-full overflow-hidden">
                {showImage ? (
                    <img
                        src={unit.image_url as string}
                        alt={unit.image_alt ?? unit.title}
                        loading="lazy"
                        decoding="async"
                        width={640}
                        height={420}
                        onError={() => setImgError(true)}
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                ) : (
                    <div className={`h-full w-full bg-gradient-to-br ${getAccentGradient(unit.accent_color ?? paper.color)} flex items-center justify-center`}>
                        {isHelpUnit ? <HelpCircle className="w-12 h-12 text-white/60" /> : <BookOpen className="w-12 h-12 text-white/60" />}
                    </div>
                )}

                {paper.paperNumber === 4 && (
                    <div className="absolute top-3 left-3 bg-emerald-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md">NEW</div>
                )}
                {paper.paperNumber === 1.5 && (
                    <div className="absolute top-3 left-3 bg-sky-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> FUN
                    </div>
                )}
                {isHelpUnit && (
                    <div className="absolute top-3 left-3 bg-yellow-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                        <HelpCircle className="w-3 h-3" /> GUIDE
                    </div>
                )}

                <div className="absolute top-3 right-3">
                    {isHelpUnit ? (
                        <div className="flex items-center gap-1 text-[10px] font-bold text-yellow-700 bg-white/95 backdrop-blur-md px-2 py-1 rounded-lg shadow">
                            <BookOpen className="w-3 h-3" /> READ
                        </div>
                    ) : isPremium ? (
                        <div className="flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-white/90 dark:bg-[#0d1117]/90 backdrop-blur-md text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" /> UNLOCKED
                        </div>
                    ) : isUnitFree ? (
                        <div className="flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-white/95 backdrop-blur-md px-2 py-1 rounded-lg shadow">
                            <Sparkles className="w-3 h-3" /> FREE
                        </div>
                    ) : (
                        <div className="flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-white/95 backdrop-blur-md px-2 py-1 rounded-lg shadow">
                            <Lock className="w-3 h-3" /> PREMIUM
                        </div>
                    )}
                </div>
            </div>

            <CardHeader className="pb-3 pt-3 px-2">
                <div className="flex items-center gap-2 flex-wrap mb-2 min-h-[20px]">
                    {stats && stats.ratingCount > 0 && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                if (!unit.id) return;
                                onBubble(`bd:${unit.code}:rating`);
                                if (navigator.vibrate) navigator.vibrate(15);
                                setTimeout(() => onSelectUnit(unit), 220);
                            }}
                            className="relative inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 px-1.5 py-0.5 -mx-1.5 -my-0.5 rounded-md hover:bg-amber-50 dark:hover:bg-amber-950/30 active:scale-95 transition-all touch-manipulation"
                            title={`${stats.ratingAvg.toFixed(1)} average · ${stats.ratingCount} ${stats.ratingCount === 1 ? "rating" : "ratings"}`}
                        >
                            {isBubble(`bd:${unit.code}:rating`) && <BubblePop color="#F59E0B" emoji="⭐" />}
                            <Star size={11} fill="currentColor" className="relative z-10" />
                            <span className="relative z-10">{stats.ratingAvg.toFixed(1)}</span>
                            <span className="text-gray-400 font-medium relative z-10">({stats.ratingCount})</span>
                        </button>
                    )}
                    {stats && stats.startCount > 0 && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                if (!unit.id) return;
                                onBubble(`bd:${unit.code}:starts`);
                                if (navigator.vibrate) navigator.vibrate(15);
                            }}
                            className="relative inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400 px-1.5 py-0.5 -mx-1.5 -my-0.5 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/30 active:scale-95 transition-all touch-manipulation"
                        >
                            {isBubble(`bd:${unit.code}:starts`) && <BubblePop color="#3B82F6" emoji="👥" />}
                            <Users size={11} className="relative z-10" />
                            <span className="relative z-10">
                                {stats.startCount >= 1000 ? `${(stats.startCount / 1000).toFixed(1)}K` : stats.startCount} started
                            </span>
                        </button>
                    )}
                    {isHot && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                if (!unit.id) return;
                                onBubble(`bd:${unit.code}:hot`);
                                if (navigator.vibrate) navigator.vibrate(15);
                            }}
                            className="relative inline-flex items-center gap-0.5 text-[10px] font-bold text-orange-600 dark:text-orange-400 px-1.5 py-0.5 -mx-1.5 -my-0.5 rounded-md active:scale-95 transition-transform touch-manipulation"
                        >
                            {isBubble(`bd:${unit.code}:hot`) && <BubblePop color="#EA580C" emoji="🔥" />}
                            <Flame size={11} className="relative z-10" />
                            <span className="relative z-10">HOT</span>
                        </button>
                    )}
                </div>

                <CardTitle className="text-lg font-bold leading-tight text-gray-900 dark:text-gray-100 min-h-[3rem] line-clamp-2">
                    {unit.title}
                </CardTitle>

                {unit.creator_name && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            if (!unit.created_by) return;
                            if (navigator.vibrate) navigator.vibrate(20);
                            onCreatorSelect(unit.created_by);
                        }}
                        disabled={!unit.created_by}
                        className="mt-2 flex items-center gap-2 flex-wrap text-left rounded-lg -mx-1 px-1 py-1 hover:bg-slate-50 dark:hover:bg-white/[0.04] active:scale-[0.985] transition-all touch-manipulation disabled:cursor-default disabled:hover:bg-transparent"
                    >
                        <UserAvatar
                            src={unit.creator_avatar}
                            name={unit.creator_name}
                            size="sm"
                            className="ring-1 ring-slate-200 dark:ring-white/[0.08]"
                        />
                        <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[140px] group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                            {unit.creator_name}
                        </span>
                        {unit.creator_role === "tutor" && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-400/10 dark:text-indigo-300">Tutor</span>
                        )}
                        {unit.creator_tier === "gold" && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">Gold</span>
                        )}
                        {unit.creator_nck_verified && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">NCK ✓</span>
                        )}
                        {unit.creator_verified && (
                            <CheckCircle2 size={20} className="text-emerald-500 shrink-0" strokeWidth={2.5} />
                        )}
                        {user?.id === unit.created_by && (
                            <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500 text-white shadow-sm shadow-emerald-500/30">You</span>
                        )}
                    </button>
                )}
            </CardHeader>

            <CardContent className="px-2 pb-4">
                <div className="flex flex-col gap-3">
                    {unit.description && (
                        <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed line-clamp-2">{unit.description}</p>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                        {!isHelpUnit && (
                            <Badge variant="secondary" className="bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-none font-bold">
                                {questionCount} Questions
                            </Badge>
                        )}
                        {unit.quiz_type && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getQuizTypeColor(unit.quiz_type)}`}>
                                {unit.quiz_type.toUpperCase()}
                            </span>
                        )}
                        <Badge variant="secondary" className="bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-none font-bold text-[8px] px-1.5 py-0 leading-none h-4">
                            {unit.code}
                        </Badge>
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
                        <Badge variant={getLevelVariant(unit.level)} className="font-bold border-none">
                            {unit.level}
                        </Badge>
                    </div>

                    {isHelpUnit ? (
                        <Button
                            onClick={(e) => { e.stopPropagation(); playSound("tap"); onSelectUnit(unit); }}
                            className="w-full h-12 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 bg-yellow-500 hover:bg-yellow-600 text-white"
                        >
                            <BookOpen className="h-4 w-4" /> Read Guide
                        </Button>
                    ) : (isPremium || isUnitFree) ? (
                        <Link
                            to={`/quiz?unit=${encodeURIComponent(unit.title)}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                markUnitStarted(unit.code);
                                playSound("start");
                                if (navigator.vibrate) navigator.vibrate(50);
                                if (unit.id) onReportStart(unit.id);
                            }}
                            className="block w-full"
                        >
                            <Button
                                className={`w-full h-12 rounded-2xl font-bold transition-all flex items-center justify-center gap-2
                  ${hasStarted
                                        ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-200 dark:shadow-none"
                                        : paper.paperNumber === 99
                                            ? "bg-purple-600 hover:bg-purple-700 text-white"
                                            : paper.paperNumber === 4
                                                ? "bg-gray-200 dark:bg-gray-900 text-black dark:text-white hover:opacity-90"
                                                : paper.paperNumber === 2
                                                    ? "bg-blue-600 hover:bg-blue-700 text-white"
                                                    : paper.paperNumber === 5
                                                        ? "bg-rose-600 hover:bg-rose-700 text-white"
                                                        : paper.paperNumber === 1.5
                                                            ? "bg-sky-500 hover:bg-sky-600 text-white shadow-lg shadow-sky-200 dark:shadow-none"
                                                            : "bg-gray-200 dark:bg-gray-900 text-black dark:text-white hover:opacity-90"
                                    }`}
                            >
                                {hasStarted ? (
                                    <>
                                        <Play className="h-4 w-4 fill-current" />
                                        {paper.paperNumber === 4 ? "Continue Mock" : paper.paperNumber === 99 ? "Resume Mastery" : paper.paperNumber === 5 ? "Continue Practice" : paper.paperNumber === 1.5 ? "Continue Riddles" : "Continue Practicing"}
                                    </>
                                ) : (
                                    <>
                                        {paper.paperNumber === 99 ? <Zap className="h-4 w-4 fill-current text-amber-300" /> : paper.paperNumber === 1.5 ? <Sparkles className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                                        {paper.paperNumber === 4 ? "Take Exam" : paper.paperNumber === 99 ? "Start NCLEX Prep" : paper.paperNumber === 5 ? "Start Quiz" : paper.paperNumber === 1.5 ? "Take a Break" : "Start Practice"}
                                    </>
                                )}
                            </Button>
                        </Link>
                    ) : (
                        <Button
                            className="w-full h-12 rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-800 text-gray-400 font-bold"
                            variant="outline"
                            disabled
                        >
                            <Lock className="w-4 h-4 mr-2" />
                            {paper.paperNumber === 99 ? "Upgrade to Mastery" : "Locked for Pro"}
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

// ── Memo comparator ──
// Compares the props that actually drive the rendered output. Function props
// (onSelectUnit, onCreatorSelect, onBubble, onReportStart, BubblePop) are
// ignored by identity — they are expected to be stable (BubblePop is
// module-level; the rest are useCallback'd in the parent). If the parent
// passes new function identities per render, this memo will still skip
// re-renders, which is safe because those callbacks close over stable state.
//
// isBubble is compared by its return value for this unit's three bubble keys,
// so the bubble animation still toggles correctly when bubbleKey changes.
function arePropsEqual(prev: Props, next: Props): boolean {
    if (prev.unit !== next.unit) return false;
    if (prev.paper.paperNumber !== next.paper.paperNumber) return false;
    if (prev.paper.color !== next.paper.color) return false;
    if (prev.questionCount !== next.questionCount) return false;
    if (prev.isUnitFree !== next.isUnitFree) return false;
    if (prev.isPremium !== next.isPremium) return false;
    if (prev.bookmarked !== next.bookmarked) return false;
    if (prev.isHot !== next.isHot) return false;

    // stats: compare by value, not identity (getStats returns a fresh object
    // on every hydration batch).
    const a = prev.stats;
    const b = next.stats;
    if (a === null || b === null) {
        if (a !== b) return false;
    } else {
        if (
            a.ratingAvg !== b.ratingAvg ||
            a.ratingCount !== b.ratingCount ||
            a.startCount !== b.startCount ||
            a.recentStarts24h !== b.recentStarts24h
        ) return false;
    }

    // Bubble state for this unit — cheap, three equality checks.
    const code = prev.unit.code;
    if (
        prev.isBubble(`bd:${code}:rating`) !== next.isBubble(`bd:${code}:rating`) ||
        prev.isBubble(`bd:${code}:starts`) !== next.isBubble(`bd:${code}:starts`) ||
        prev.isBubble(`bd:${code}:hot`) !== next.isBubble(`bd:${code}:hot`)
    ) return false;

    return true;
}

export const UnitCard = memo(UnitCardInner, arePropsEqual);