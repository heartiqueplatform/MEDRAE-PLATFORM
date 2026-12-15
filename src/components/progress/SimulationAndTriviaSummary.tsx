// src/components/progress/SimulationAndTriviaSummary.tsx

import { useEffect, useRef, useState } from "react";
import {
    Award,
    BookOpen,
    Check,
    Flame,
    RefreshCw,
    Star,
    Target,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { SummaryCard } from "./SummaryCard";
import { CACHE_DURATION } from "./cache";
import type { SummaryOrEmpty } from "./types";

const vibrate = (p: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator)
        navigator.vibrate(p);
};
const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

const profileCache = new Map<string, { data: any; timestamp: number }>();
const streakCache = new Map<string, { data: number; timestamp: number }>();

const SUMMARY_THROTTLE_MS = 5 * 60 * 1000;

/* ------------------------------------------------------------------ */
/*  Deterministic per-user colour for the dead-avatar fallback       */
/* ------------------------------------------------------------------ */

const FALLBACK_TONES = [
    "bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300",
    "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
    "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
    "bg-teal-100 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300",
    "bg-indigo-100 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300",
    "bg-orange-100 text-orange-700 dark:bg-orange-400/15 dark:text-orange-300",
];

function hashString(s: string): number {
    let h = 0;
    for (let i = 0; i < s.length; i++) {
        h = (h << 5) - h + s.charCodeAt(i);
        h |= 0;
    }
    return Math.abs(h);
}

function toneForUser(key: string): string {
    if (!key) return FALLBACK_TONES[0];
    return FALLBACK_TONES[hashString(key) % FALLBACK_TONES.length];
}

/* ------------------------------------------------------------------ */
/*  Avatar with book-icon fallback on dead URL                        */
/* ------------------------------------------------------------------ */

function ProfileAvatar({
    src,
    name,
    userId,
}: {
    src?: string | null;
    name?: string | null;
    userId?: string | null;
}) {
    const [errored, setErrored] = useState(false);

    // Reset error state when the URL changes (e.g. user updates avatar).
    useEffect(() => {
        setErrored(false);
    }, [src]);

    const showImage = !!src && !errored;
    const colourKey = userId || name || "guest";
    const tone = toneForUser(colourKey);

    return (
        <div
            className={`h-16 w-16 rounded-full overflow-hidden shrink-0
                        flex items-center justify-center
                        ring-2 ring-slate-200 dark:ring-white/[0.08]
                        ${showImage ? "bg-slate-100 dark:bg-white/[0.06]" : tone}`}
        >
            {showImage ? (
                <img
                    src={src as string}
                    alt={name || "avatar"}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    onError={() => setErrored(true)}
                />
            ) : (
                <BookOpen className="h-6 w-6" strokeWidth={2.2} />
            )}
        </div>
    );
}

export function SimulationAndTriviaSummary({ user }: { user: any }) {
    const [profile, setProfile] = useState<any>(null);
    const [streak, setStreak] = useState(0);
    const [simSummary, setSimSummary] = useState<SummaryOrEmpty>(null);
    const [triviaSummary, setTriviaSummary] = useState<SummaryOrEmpty>(null);
    const [targetInput, setTargetInput] = useState(50);
    const [savingTarget, setSavingTarget] = useState(false);
    const simLow = false;
    const triviaLow = false;

    const isMounted = useRef(true);
    const isFetching = useRef(false);
    const lastFetchTime = useRef(0);

    useEffect(() => {
        isMounted.current = true;

        try {
            const storedSim = localStorage.getItem("simSummary");
            const storedTrivia = localStorage.getItem("triviaSummary");
            if (storedSim) setSimSummary(JSON.parse(storedSim));
            if (storedTrivia) setTriviaSummary(JSON.parse(storedTrivia));
        } catch {
            /* ignore */
        }

        loadProfile();

        return () => {
            isMounted.current = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    useEffect(() => {
        if (!profile || !isMounted.current) return;
        fetchSummary();
        calculateStreak();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [profile]);

    useEffect(() => {
        try {
            localStorage.setItem("target_score", String(targetInput));
        } catch {
            /* ignore */
        }
    }, [targetInput]);

    async function loadProfile() {
        if (!user) {
            setProfile({ name: "Guest", avatar_url: null, target_score: 50 });
            setTargetInput(50);
            return;
        }
        const cacheKey = `profile_summary_${user.id}`;
        const cached = profileCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
            setProfile(cached.data);
            setTargetInput(cached.data.target_score ?? 50);
            return;
        }
        try {
            const { data, error } = await supabase
                .from("profiles")
                .select("name, avatar_url, target_score")
                .eq("user_id", user.id)
                .single();

            if (error || !data) {
                if (isMounted.current) {
                    setProfile({ name: "Guest", avatar_url: null, target_score: 50 });
                    setTargetInput(50);
                }
                return;
            }
            if (!isMounted.current) return;
            setProfile(data);
            setTargetInput(data.target_score ?? 50);
            profileCache.set(cacheKey, { data, timestamp: Date.now() });
        } catch {
            if (isMounted.current) {
                setProfile({ name: "Guest", avatar_url: null, target_score: 50 });
                setTargetInput(50);
            }
        }
    }

    async function saveTarget() {
        if (!profile || !user) return;
        setSavingTarget(true);
        tap();
        const { error } = await supabase
            .from("profiles")
            .update({ target_score: targetInput })
            .eq("user_id", user.id);

        if (!error && isMounted.current) {
            setProfile({ ...profile, target_score: targetInput });
            profileCache.delete(`profile_summary_${user.id}`);
        }
        if (isMounted.current) setSavingTarget(false);
    }

    async function calculateStreak() {
        if (!user) return;
        const cacheKey = `streak_${user.id}`;
        const cached = streakCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < 300000) {
            setStreak(cached.data);
            return;
        }
        const today = new Date();
        const day = today.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        const monday = new Date(today);
        monday.setDate(today.getDate() + diff);
        monday.setHours(0, 0, 0, 0);

        const { data: sim } = await supabase
            .from("simulation_results")
            .select("submitted_at")
            .eq("user_id", user.id)
            .order("submitted_at", { ascending: false })
            .limit(60);
        const { data: trivia } = await supabase
            .from("daily_trivia_results")
            .select("created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(60);

        const allDates = [...(sim || []), ...(trivia || [])]
            .map((x: any) => new Date(x.submitted_at || x.created_at))
            .map((d) => d.toDateString())
            .filter((dStr) => new Date(dStr) >= monday);

        const streakCount = new Set(allDates).size;
        if (isMounted.current) setStreak(streakCount);
        streakCache.set(cacheKey, { data: streakCount, timestamp: Date.now() });
    }

    async function fetchSummary() {
        if (!user || isFetching.current) return;
        const now = Date.now();
        if (now - lastFetchTime.current < SUMMARY_THROTTLE_MS) return;
        isFetching.current = true;
        lastFetchTime.current = now;

        try {
            const { data: sim } = await supabase
                .from("simulation_results")
                .select("score, total_questions")
                .eq("user_id", user.id)
                .order("submitted_at", { ascending: false })
                .limit(50);

            if (sim && sim.length > 0 && isMounted.current) {
                const scores = sim.map((r: any) =>
                    Math.round((r.score / r.total_questions) * 100)
                );
                const summary = {
                    attempts: sim.length,
                    best: Math.max(...scores),
                    worst: Math.min(...scores),
                    average: Math.round(
                        scores.reduce((a, b) => a + b, 0) / scores.length
                    ),
                    latest: scores[0],
                };
                setSimSummary(summary);
                try {
                    localStorage.setItem("simSummary", JSON.stringify(summary));
                } catch {
                    /* ignore */
                }
            }

            const { data: trivia } = await supabase
                .from("daily_trivia_results")
                .select("score")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false })
                .limit(50);

            if (trivia && trivia.length > 0 && isMounted.current) {
                const TOTAL_TRIVIA = 15;
                const scores = trivia.map((t: any) =>
                    Math.round((t.score / TOTAL_TRIVIA) * 100)
                );
                const summary = {
                    attempts: trivia.length,
                    best: Math.max(...scores),
                    worst: Math.min(...scores),
                    average: Math.round(
                        scores.reduce((a, b) => a + b, 0) / scores.length
                    ),
                    latest: scores[0],
                };
                setTriviaSummary(summary);
                try {
                    localStorage.setItem("triviaSummary", JSON.stringify(summary));
                } catch {
                    /* ignore */
                }
            } else if (isMounted.current) {
                setTriviaSummary("empty");
            }
        } catch (err) {
            console.error("Error fetching summary:", err);
        } finally {
            isFetching.current = false;
        }
    }

    const getMessage = (summary: any, belowTarget: boolean) => {
        if (!summary || summary === "empty") return { text: "", warning: false };
        const { latest, average } = summary;
        const target = profile?.target_score ?? 50;

        if (belowTarget)
            return {
                text: `Heads up — latest score (${latest}%) is below your target of ${target}%. Review what you missed and try again. You've got this.`,
                warning: true,
            };
        if (latest > average)
            return {
                text: `Nice — latest score (${latest}%) beat your average (${average}%). You're on track toward ${target}%. Keep the momentum.`,
                warning: false,
            };
        return {
            text: `Keep going — latest score (${latest}%) is a step toward your ${target}% target. Every attempt gets you closer.`,
            warning: false,
        };
    };

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-[#161b22]">
                    <div className="relative shrink-0">
                        <ProfileAvatar
                            src={profile?.avatar_url}
                            name={profile?.name}
                            userId={user?.id}
                        />
                        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#161b22]" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                            {profile?.name
                                ? `Hi, ${profile.name.split(" ")[0]}`
                                : "Welcome"}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            Ready for today's challenge?
                        </p>
                    </div>
                </div>

                <div className="rounded-2xl p-3 bg-blue-600 text-white">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                            <Target className="h-4 w-4 shrink-0" />
                            <div>
                                <p className="text-[9px] font-bold uppercase tracking-wider opacity-80">
                                    Daily goal
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={targetInput}
                                        onChange={(e) => {
                                            const v = Number(e.target.value);
                                            setTargetInput(
                                                v > 100 ? 100 : v < 1 ? 1 : v
                                            );
                                        }}
                                        className="w-10 bg-transparent border-b border-white/40 focus:border-white outline-none text-sm font-bold text-center tabular-nums"
                                    />
                                    <span className="text-[11px] font-bold">%</span>
                                    <button
                                        onClick={saveTarget}
                                        disabled={savingTarget}
                                        className="h-6 w-6 rounded-md bg-white text-blue-600 flex items-center justify-center active:scale-[0.92] transition-transform disabled:opacity-60"
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        {savingTarget ? (
                                            <RefreshCw className="h-3 w-3 animate-spin" />
                                        ) : (
                                            <Check className="h-3 w-3" strokeWidth={3} />
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="text-right shrink-0">
                            <div className="flex items-center justify-end gap-1">
                                <span className="text-xl font-bold tabular-nums">
                                    {streak}
                                </span>
                                <Flame className="h-4 w-4 text-orange-300 fill-orange-300" />
                            </div>
                            <p className="text-[9px] font-bold uppercase tracking-wider opacity-80">
                                Day streak
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid gap-2 md:grid-cols-2">
                <SummaryCard
                    tone="blue"
                    icon={<Award className="h-4 w-4" />}
                    title="Mock simulations"
                    subtitle="NCK / NCLEX exams"
                    summary={simSummary}
                    empty="No simulation data yet"
                    emptyBody="Complete a full-length mock to see stats."
                    getMessage={(s) => getMessage(s, simLow)}
                />
                <SummaryCard
                    tone="amber"
                    icon={<Star className="h-4 w-4 fill-current" />}
                    title="Daily trivia"
                    subtitle="Quick concept checks"
                    summary={triviaSummary}
                    empty="No trivia attempts yet"
                    emptyBody="Try a 15-question trivia round to start."
                    getMessage={(s) => getMessage(s, triviaLow)}
                />
            </div>
        </div>
    );
}