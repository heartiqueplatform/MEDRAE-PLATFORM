"use client";

import React, { useMemo, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { BookOpen, Play, Lock, Sparkles, ChevronRight, Stethoscope, Star, Users, Flame } from "lucide-react";
import { useUnits } from "@/hooks/useUnits";
import { useUnitQuestionCount } from "@/hooks/useUnitQuestionCount";
import { useUser } from "@supabase/auth-helpers-react";
import { getCachedPremium } from "@/lib/subscription";
import { playSound } from "@/lib/soundManager";
import { useQuizEngagement } from "@/hooks/useQuizEngagement";

const PAPER_NUMBER = 5;
const GRADIENT = "from-rose-500 to-rose-700";

// ── Unit artwork with offline / broken-image fallback ──
// Renders the unit image; if it fails to load (offline, CDN down,
// 404) falls back to the same Stethoscope placeholder the card
// already uses when image_url is missing entirely.
function UnitArtwork({
    src,
    alt,
    className = "",
}: {
    src?: string | null;
    alt?: string;
    className?: string;
}) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    if (!src || failed) {
        return (
            <div
                className={`absolute inset-0 bg-gradient-to-br ${GRADIENT} flex items-center justify-center`}
            >
                <Stethoscope className="w-10 h-10 text-white/50" />
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt || ""}
            loading="lazy"
            onError={() => setFailed(true)}
            className={className}
        />
    );
}

export default function ShortMedical({
    limit = 5,
    title = "Medical Conditions",
    subtitle = "Condition-specific quizzes — Hypertension, Diabetes & more",
}) {
    const navigate = useNavigate();
    const user = useUser();
    const isPremium = getCachedPremium(user?.id) ?? false;
    const { papers, loading } = useUnits();
    const { data: unitCounts } = useUnitQuestionCount();

    // ✅ NEW — engagement hook
    const { hydrateStats, hydrateUserState, getStats } = useQuizEngagement();

    const countsByCode = useMemo(() => {
        const m: Record<string, number> = {};
        (unitCounts || []).forEach((r: any) => {
            if (r?.unit_code) m[r.unit_code.trim()] = r.count;
        });
        return m;
    }, [unitCounts]);

    const units = useMemo(() => {
        const paper = papers?.find((p: any) => p.paperNumber === PAPER_NUMBER);
        return (paper?.units || []).slice(0, limit);
    }, [papers, limit]);

    // ✅ NEW — hydrate stats for the units on this strip
    useEffect(() => {
        const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const ids = units
            .map((u: any) => u.id)
            .filter((id: any): id is string => !!id && UUID_RE.test(id));
        if (ids.length === 0) return;
        hydrateStats(ids);
        hydrateUserState(ids);
    }, [units, hydrateStats, hydrateUserState]);

    const tap = (u: any) => {
        playSound?.("start");
        if (navigator.vibrate) navigator.vibrate(50);
        navigate(`/quiz?unit=${encodeURIComponent(u.title)}`);
    };

    if (loading && units.length === 0) {
        return (
            <div className="space-y-3 px-4 sm:px-0">
                <div className="h-5 w-28 rounded bg-gray-200 dark:bg-gray-800 animate-pulse" />
                <div className="flex gap-2.5 overflow-x-auto custom-scrollbar pb-2">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div
                            key={i}
                            className="flex-shrink-0 w-[132px] sm:w-[148px] h-[168px] sm:h-[180px] rounded-xl bg-gray-200 dark:bg-gray-800 animate-pulse"
                        />
                    ))}
                </div>
            </div>
        );
    }
    if (units.length === 0) return null;

    return (
        <div className="space-y-2.5 w-full">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-0">
                <div className="flex items-center gap-2 min-w-0">
                    <div
                        className={`w-1 h-6 sm:h-7 rounded-full bg-gradient-to-b ${GRADIENT} flex-shrink-0`}
                    />
                    <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white leading-tight truncate flex items-center gap-1.5">
                            <Stethoscope className="w-3.5 h-3.5 text-rose-500" />
                            {title}
                        </h3>
                        <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 truncate">
                            {subtitle}
                        </p>
                    </div>
                </div>
                <button
                    onClick={() => navigate("/quizzes?category=medical")}
                    className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex-shrink-0"
                >
                    See all <ChevronRight className="w-3 h-3" />
                </button>
            </div>

            <div className="flex gap-2.5 sm:gap-3 overflow-x-auto custom-scrollbar pb-2 px-4 sm:px-0 snap-x snap-mandatory">
                {units.map((unit: any) => {
                    const count = countsByCode[unit.code?.trim()] ?? 0;
                    const unlocked = isPremium || unit.is_free;
                    const stats = unit.id ? getStats(unit.id) : null;
                    const hasRating = !!stats && stats.ratingCount > 0;
                    const hasStarts = !!stats && stats.startCount > 0;
                    const hot = !!stats && (stats.recentStarts24h ?? 0) >= 10;
                    const showStrip = hasRating || hasStarts || hot;

                    return (
                        <motion.button
                            key={unit.code}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => unlocked && tap(unit)}
                            disabled={!unlocked}
                            className={`relative flex-shrink-0 snap-start w-[132px] sm:w-[148px] h-[168px] sm:h-[180px] rounded-xl overflow-hidden text-left shadow-sm hover:shadow-lg transition-shadow ${unlocked ? "cursor-pointer" : "cursor-not-allowed"
                                }`}
                        >
                            <UnitArtwork
                                src={unit.image_url}
                                alt={unit.image_alt || unit.title}
                                className="absolute inset-0 h-full w-full object-cover"
                            />

                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

                            <div className="absolute top-2 right-2">
                                {isPremium ? (
                                    <span className="flex items-center gap-1 text-[8px] font-bold text-emerald-700 bg-white/95 backdrop-blur-md px-1.5 py-0.5 rounded-md shadow">
                                        <Sparkles className="w-2.5 h-2.5" /> PRO
                                    </span>
                                ) : unit.is_free ? (
                                    <span className="flex items-center gap-1 text-[8px] font-bold text-blue-700 bg-white/95 backdrop-blur-md px-1.5 py-0.5 rounded-md shadow">
                                        <Sparkles className="w-2.5 h-2.5" /> FREE
                                    </span>
                                ) : (
                                    <span className="flex items-center gap-1 text-[8px] font-bold text-amber-700 bg-white/95 backdrop-blur-md px-1.5 py-0.5 rounded-md shadow">
                                        <Lock className="w-2.5 h-2.5" /> PRO
                                    </span>
                                )}
                            </div>

                            <div className="absolute bottom-0 left-0 right-0 p-2.5 space-y-1.5">
                                <div className="flex items-center gap-1 text-[9px] font-bold text-white/80 uppercase tracking-wider">
                                    <Stethoscope className="w-2.5 h-2.5" /> {unit.code}
                                </div>
                                <h4 className="text-[12px] font-bold text-white leading-tight line-clamp-2">
                                    {unit.title}
                                </h4>

                                {/* ✅ Engagement strip — rating, started, hot */}
                                {showStrip && (
                                    <div className="flex items-center gap-1 flex-wrap text-[8px] font-bold text-white/90">
                                        {hasRating && (
                                            <span className="inline-flex items-center gap-0.5 bg-black/40 backdrop-blur-sm px-1 py-0.5 rounded-full">
                                                <Star size={8} fill="currentColor" className="text-amber-400" />
                                                <span className="text-amber-300">{stats!.ratingAvg.toFixed(1)}</span>
                                                <span className="text-white/60">({stats!.ratingCount})</span>
                                            </span>
                                        )}
                                        {hasStarts && (
                                            <span className="inline-flex items-center gap-0.5 bg-black/40 backdrop-blur-sm px-1 py-0.5 rounded-full">
                                                <Users size={8} />
                                                <span>
                                                    {stats!.startCount >= 1000
                                                        ? `${(stats!.startCount / 1000).toFixed(1)}K`
                                                        : stats!.startCount}
                                                </span>
                                            </span>
                                        )}
                                        {hot && (
                                            <span className="inline-flex items-center gap-0.5 bg-orange-600/90 backdrop-blur-sm px-1 py-0.5 rounded-full text-white">
                                                <Flame size={8} /> HOT
                                            </span>
                                        )}
                                    </div>
                                )}

                                <div className="flex items-center justify-between pt-0.5">
                                    <span className="text-[9px] font-semibold text-white/70">
                                        {count} Qs
                                    </span>
                                    {unlocked ? (
                                        <span className="flex items-center gap-0.5 text-[9px] font-bold text-white bg-rose-600 px-2 py-0.5 rounded-full">
                                            <Play className="w-2.5 h-2.5 fill-current" /> Start
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-0.5 text-[9px] font-bold text-white/90 bg-black/40 px-2 py-0.5 rounded-full">
                                            <Lock className="w-2.5 h-2.5" /> Locked
                                        </span>
                                    )}
                                </div>
                            </div>
                        </motion.button>
                    );
                })}
            </div>
        </div>
    );
}