import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, Award, Lock, CheckCircle2, Trophy, Sparkles,
} from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';

const CACHE_KEY = 'nsc_achievements_cache_v1';
const CACHE_FRESH_MS = 5 * 60 * 1000;

const DEFS: { code: string; title: string; desc: string; icon: string }[] = [
    { code: 'first_question', title: 'First Steps', desc: 'Answer your first question', icon: '🎯' },
    { code: 'first_unit', title: 'Unit Cleared', desc: 'Complete your first revision unit', icon: '📘' },
    { code: 'first_100', title: 'Century', desc: '100 unique questions attempted', icon: '💯' },
    { code: 'first_500', title: 'Half K', desc: '500 unique questions attempted', icon: '🔥' },
    { code: 'first_1000', title: 'Kilo Club', desc: '1,000 unique questions attempted', icon: '🏅' },
    { code: 'streak_5', title: 'Five Day Flame', desc: '5-day study streak', icon: '🕯️' },
    { code: 'streak_14', title: 'Two Weeks Strong', desc: '14-day study streak', icon: '⚡' },
    { code: 'first_pillar', title: 'Pillar Master', desc: 'Complete your first full pillar', icon: '🏛️' },
    { code: 'half_complete', title: 'Halfway There', desc: 'Complete 50% of all units', icon: '🌗' },
    { code: 'three_quarter', title: 'Final Stretch', desc: 'Complete 75% of all units', icon: '🌖' },
    { code: 'all_complete', title: 'Journey Complete', desc: 'Complete every revision unit', icon: '👑' },
];

type Awarded = Record<string, string>;
type Cache = { data: Awarded; ts: number };

function readCache(): Cache | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        // v1 was just `Awarded`; support both shapes
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && 'data' in parsed && 'ts' in parsed) {
            return parsed as Cache;
        }
        return { data: parsed as Awarded, ts: 0 };
    } catch { return null; }
}
function writeCache(data: Awarded) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() })); } catch { }
}

/* ── Skeleton row ── */
function SkeletonRow() {
    return (
        <div className="rounded-xl bg-muted/30 p-3 flex items-center gap-3 animate-pulse">
            <div className="w-11 h-11 rounded-xl bg-muted shrink-0" />
            <div className="flex-1 min-w-0 space-y-2">
                <div className="h-3 bg-muted rounded w-1/2" />
                <div className="h-2 bg-muted rounded w-2/3" />
            </div>
        </div>
    );
}

/* ── Achievement row ── */
function AchievementRow({
    def, date,
}: { def: typeof DEFS[number]; date: string | undefined }) {
    const isUnlocked = !!date;
    return (
        <div
            className={`rounded-xl p-3 flex items-center gap-3 transition-colors
                ${isUnlocked
                    ? 'bg-muted/30'
                    : 'bg-muted/20 opacity-60'
                }`}
        >
            {/* Icon tile */}
            <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0
                    ${isUnlocked
                        ? 'bg-gradient-to-br from-amber-400 to-orange-600'
                        : 'bg-muted'
                    }`}
            >
                {isUnlocked
                    ? def.icon
                    : <Lock className="w-5 h-5 text-muted-foreground" />
                }
            </div>

            {/* Text */}
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-bold truncate">{def.title}</p>
                    {isUnlocked && <Trophy className="w-3 h-3 text-amber-500 shrink-0" />}
                </div>
                <p className="text-[11px] text-muted-foreground truncate">{def.desc}</p>
                {isUnlocked && date && (
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5
                                  tabular-nums flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Unlocked {new Date(date).toLocaleDateString('en-US', {
                            month: 'short', day: 'numeric',
                        })}
                    </p>
                )}
            </div>

            {/* Trailing badge */}
            {isUnlocked && (
                <span className="shrink-0 text-[9px] font-black uppercase tracking-widest
                                 text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded-full">
                    <Award className="w-3 h-3 inline -mt-0.5 mr-0.5" />
                    Earned
                </span>
            )}
        </div>
    );
}

export default function NscAchievementsPage() {
    const navigate = useNavigate();
    const initial = useMemo(() => readCache(), []);
    const [awarded, setAwarded] = useState<Awarded>(initial?.data ?? {});
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const lastFetchTs = useRef<number>(initial?.ts ?? 0);
    const hasAnyCache = initial !== null && Object.keys(initial.data).length > 0;

    const load = useCallback(async (silent: boolean) => {
        if (!silent) setRefreshing(true);
        try {
            const { data, error } = await supabase
                .from('revision_achievements')
                .select('code, awarded_at');
            if (error) throw error;
            const map: Awarded = {};
            (data ?? []).forEach((r: any) => { map[r.code] = r.awarded_at; });
            if (!mounted.current) return;
            setAwarded(map);
            writeCache(map);
            lastFetchTs.current = Date.now();
            setError(null);
        } catch (e: any) {
            if (!mounted.current) return;
            if (!hasAnyCache) setError(e?.message ?? 'Failed to load');
        } finally {
            if (mounted.current) setRefreshing(false);
        }
    }, [hasAnyCache]);

    useEffect(() => {
        mounted.current = true;
        const age = Date.now() - lastFetchTs.current;
        if (!hasAnyCache || age >= CACHE_FRESH_MS) load(hasAnyCache);
        return () => { mounted.current = false; };
    }, [load, hasAnyCache]);

    useEffect(() => {
        const onFocus = () => {
            const age = Date.now() - lastFetchTs.current;
            if (age >= CACHE_FRESH_MS) load(true);
        };
        window.addEventListener('focus', onFocus);
        return () => window.removeEventListener('focus', onFocus);
    }, [load]);

    const unlocked = useMemo(() => Object.keys(awarded).length, [awarded]);
    const progressPct = useMemo(
        () => Math.round((unlocked / DEFS.length) * 100),
        [unlocked]
    );

    // Sort: unlocked first (most recent first), then locked in original order
    const orderedDefs = useMemo(() => {
        const unlockedDefs = DEFS
            .filter((d) => awarded[d.code])
            .sort((a, b) => (awarded[b.code] ?? '').localeCompare(awarded[a.code] ?? ''));
        const lockedDefs = DEFS.filter((d) => !awarded[d.code]);
        return [...unlockedDefs, ...lockedDefs];
    }, [awarded]);

    return (
        <div className="fixed inset-0 flex flex-col bg-background">
            {/* Header — flat */}
            <header className="shrink-0 sticky top-0 z-20 bg-background/95 backdrop-blur">
                <div className="px-3 md:px-5 py-2.5 flex items-center gap-2">
                    <button
                        onClick={() => navigate('/nsc')}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-base font-bold truncate leading-tight">Achievements</h1>
                        <p className="text-[11px] text-muted-foreground truncate tabular-nums">
                            {unlocked} of {DEFS.length} unlocked
                        </p>
                    </div>
                    {refreshing && (
                        <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                    )}
                </div>

                {/* Progress bar */}
                <div className="h-0.5 bg-muted">
                    <div
                        className="h-full bg-gradient-to-r from-amber-400 to-orange-600 transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                    />
                </div>
            </header>

            <main className="flex-1 min-h-0 overflow-y-auto">
                <div className="px-3 md:px-6 py-3 md:py-5 max-w-2xl lg:max-w-4xl mx-auto space-y-3">

                    {/* First load, no cache */}
                    {!hasAnyCache && refreshing && (
                        <div className="space-y-2">
                            {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)}
                        </div>
                    )}

                    {error && !hasAnyCache && (
                        <div className="rounded-xl bg-rose-500/10 p-3 text-rose-600">
                            <p className="text-[12px] font-bold">{error}</p>
                            <button
                                onClick={() => load(false)}
                                className="mt-2 h-8 px-3 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {/* Hero: progress summary */}
                    {hasAnyCache && (
                        <section className="rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600
                                            text-white p-4 md:p-5 relative overflow-hidden">
                            <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-white/10 blur-2xl pointer-events-none" />
                            <div className="relative flex items-center gap-4">
                                <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                                    <Trophy className="w-7 h-7" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[10px] uppercase tracking-wider opacity-90 font-bold">
                                        Achievements unlocked
                                    </p>
                                    <p className="text-3xl font-bold leading-none tabular-nums mt-1">
                                        {unlocked}
                                        <span className="text-base font-semibold opacity-90"> / {DEFS.length}</span>
                                    </p>
                                    <p className="text-[11px] opacity-90 mt-1">
                                        {progressPct}% complete · keep going
                                    </p>
                                </div>
                            </div>
                        </section>
                    )}

                    {/* Section header */}
                    {hasAnyCache && (
                        <div className="flex items-center justify-between px-1">
                            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                All badges
                            </h2>
                            <span className="text-[10px] text-muted-foreground tabular-nums">
                                {unlocked} earned
                            </span>
                        </div>
                    )}

                    {/* Achievement rows */}
                    {hasAnyCache && orderedDefs.map((d) => (
                        <AchievementRow
                            key={d.code}
                            def={d}
                            date={awarded[d.code]}
                        />
                    ))}

                    {/* All locked state — hint */}
                    {hasAnyCache && unlocked === 0 && (
                        <div className="rounded-xl bg-muted/30 p-6 text-center">
                            <Sparkles className="w-7 h-7 text-muted-foreground mx-auto mb-2" />
                            <p className="text-sm font-bold">No badges yet</p>
                            <p className="text-[11px] text-muted-foreground mt-1 max-w-xs mx-auto">
                                Start answering questions from your checklist to earn your first badge.
                            </p>
                        </div>
                    )}

                    <div className="h-4" />
                </div>
            </main>
        </div>
    );
}