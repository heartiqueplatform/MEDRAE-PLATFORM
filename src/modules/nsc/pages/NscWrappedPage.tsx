import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, LayoutDashboard, ListChecks, BarChart3, Gift,
    Share2, ChevronLeft, ChevronRight, Sparkles, TrendingUp,
    Flame, Target, Award, AlertTriangle, Calendar,
} from 'lucide-react';
import { getWeeklyWrapped } from '../api';
import type { NscWeeklyWrapped } from '../types';

/* ─────────────── Cache ─────────────── */
const CACHE_KEY = 'nsc_wrapped_week_cache_v2';
const CACHE_FRESH_MS = 5 * 60 * 1000;
const CACHE_MAX_OFFLINE_MS = 30 * 24 * 60 * 60 * 1000;
const CURRENT_WEEK_FRESH_MS = 60 * 1000; // current week refreshes more eagerly

type WeekCache = Record<string, { data: NscWeeklyWrapped; ts: number }>;

function readAllCache(): WeekCache {
    if (typeof window === 'undefined') return {};
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
}
function readCache(week: string): { data: NscWeeklyWrapped; ts: number } | null {
    const all = readAllCache();
    const c = all[week];
    if (!c) return null;
    const age = Date.now() - c.ts;
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (offline && age > CACHE_MAX_OFFLINE_MS) return null;
    return c;
}
function writeCache(week: string, data: NscWeeklyWrapped) {
    try {
        const all = readAllCache();
        all[week] = { data, ts: Date.now() };
        localStorage.setItem(CACHE_KEY, JSON.stringify(all));
    } catch { }
}

/* ─────────────── Date helpers ─────────────── */
function getMonday(d: Date) {
    const x = new Date(d);
    const day = x.getDay();
    const diff = x.getDate() - day + (day === 0 ? -6 : 1);
    x.setDate(diff);
    x.setHours(0, 0, 0, 0);
    return x;
}
function isoDate(d: Date) { return d.toISOString().slice(0, 10); }
function weekLabel(iso: string) {
    const d = new Date(iso + 'T00:00:00');
    const end = new Date(d); end.setDate(end.getDate() + 6);
    const fmt = (x: Date) => x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${fmt(d)} – ${fmt(end)}`;
}
function isCurrentWeek(iso: string) {
    return iso === isoDate(getMonday(new Date()));
}

/* ─────────────── Tabs strip ─────────────── */
type Tab = 'overview' | 'checklist' | 'performance' | 'wrapped';
const TABS: { id: Tab; label: string; icon: React.ElementType; route: string }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, route: '/nsc' },
    { id: 'checklist', label: 'Checklist', icon: ListChecks, route: '/nsc/checklist' },
    { id: 'performance', label: 'Performance', icon: BarChart3, route: '/nsc/performance' },
    { id: 'wrapped', label: 'Wrapped', icon: Gift, route: '/nsc/wrapped' },
];
function TabStrip({ active }: { active: Tab }) {
    const navigate = useNavigate();
    return (
        <div className="bg-background overflow-x-auto scrollbar-hide shrink-0">
            <div className="flex gap-1.5 px-3 py-2 min-w-max">
                {TABS.map((t) => {
                    const isActive = t.id === active;
                    const Icon = t.icon;
                    return (
                        <button
                            key={t.id}
                            onClick={() => { if (!isActive) navigate(t.route); }}
                            className={`shrink-0 flex items-center gap-1.5 h-9 px-3 rounded-full
                                text-[12px] font-bold transition-all active:scale-[0.97]
                                ${isActive
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                                }`}
                        >
                            <Icon className="w-3.5 h-3.5" />
                            {t.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

/* ─────────────── Story card ─────────────── */
type CardSpec = {
    id: string;
    bg: string;
    eyebrow: string;
    title: string;
    subtitle?: string;
    big?: string;
    icon?: React.ElementType;
    shareText: string;
};

function StoryCard({
    spec, index, total, onShare,
}: { spec: CardSpec; index: number; total: number; onShare: () => void }) {
    const Icon = spec.icon;
    return (
        <div
            className={`snap-start shrink-0 w-full h-full flex flex-col justify-between
                  px-5 py-6 text-white ${spec.bg} relative overflow-hidden`}
        >
            {/* soft blobs */}
            <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-white/10 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />

            {/* top row */}
            <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                        {Icon ? <Icon className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                    </div>
                    <div>
                        <p className="text-[9px] uppercase tracking-wider opacity-80 font-bold">Medrae NSC Wrapped</p>
                        <p className="text-[10px] opacity-90">{index + 1} of {total}</p>
                    </div>
                </div>
                <button
                    onClick={onShare}
                    className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25
                               active:scale-95 transition-all
                               flex items-center justify-center"
                    aria-label="Share this card"
                >
                    <Share2 className="w-4 h-4" />
                </button>
            </div>

            {/* center content */}
            <div className="relative">
                <p className="text-[10px] uppercase tracking-widest opacity-80 font-bold">{spec.eyebrow}</p>
                <p className="text-2xl font-bold mt-2 leading-tight">{spec.title}</p>
                {spec.big && (
                    <p className="text-6xl font-extrabold mt-3 tabular-nums leading-none">{spec.big}</p>
                )}
                {spec.subtitle && (
                    <p className="text-[13px] opacity-90 mt-3 leading-snug">{spec.subtitle}</p>
                )}
            </div>

            {/* bottom row — progress dots */}
            <div className="relative flex items-center justify-center gap-1.5">
                {Array.from({ length: total }).map((_, i) => (
                    <span
                        key={i}
                        className={`h-1.5 rounded-full transition-all
                            ${i === index ? 'w-6 bg-white' : 'w-1.5 bg-white/40'}`}
                    />
                ))}
            </div>
        </div>
    );
}

/* ─────────────── Skeleton ─────────────── */
function WrappedSkeleton() {
    return (
        <div className="flex-1 flex flex-col animate-pulse">
            <div className="flex-1 bg-muted/40" />
        </div>
    );
}

/* ─────────────── Page ─────────────── */
export default function NscWrappedPage() {
    const navigate = useNavigate();
    const [weekMonday, setWeekMonday] = useState<Date>(() => getMonday(new Date()));
    const [data, setData] = useState<NscWeeklyWrapped | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [activeIndex, setActiveIndex] = useState(0);
    const scrollerRef = useRef<HTMLDivElement | null>(null);
    const mounted = useRef(true);
    const lastFetchTs = useRef<number>(0);

    const weekISO = isoDate(weekMonday);
    const isCurrent = isCurrentWeek(weekISO);

    const load = useCallback(async (silent: boolean) => {
        if (!silent) setRefreshing(true);
        try {
            const fresh = await getWeeklyWrapped(weekISO);
            if (!mounted.current) return;
            setData(fresh);
            writeCache(weekISO, fresh);
            lastFetchTs.current = Date.now();
            setError(null);
        } catch (e: any) {
            if (!mounted.current) return;
            const cached = readCache(weekISO);
            if (!cached) setError(e?.message ?? 'Failed to load');
        } finally {
            if (mounted.current) setRefreshing(false);
        }
    }, [weekISO]);

    // Load on week change — stale-while-revalidate
    useEffect(() => {
        mounted.current = true;
        const cached = readCache(weekISO);
        setData(cached?.data ?? null);
        setActiveIndex(0);
        scrollerRef.current?.scrollTo({ top: 0 });
        setError(null);

        const age = cached ? Date.now() - cached.ts : Infinity;
        const threshold = isCurrent ? CURRENT_WEEK_FRESH_MS : CACHE_FRESH_MS;
        if (age >= threshold) load(!!cached);

        return () => { mounted.current = false; };
    }, [weekISO, load, isCurrent]);

    // Track active card via scroll
    useEffect(() => {
        const el = scrollerRef.current;
        if (!el) return;
        const onScroll = () => {
            const h = el.clientHeight;
            if (h === 0) return;
            const idx = Math.round(el.scrollTop / h);
            if (idx !== activeIndex) setActiveIndex(idx);
        };
        el.addEventListener('scroll', onScroll, { passive: true });
        return () => el.removeEventListener('scroll', onScroll);
    }, [activeIndex]);

    // Refresh current week on focus (if stale)
    useEffect(() => {
        if (!isCurrent) return;
        const onFocus = () => {
            const age = Date.now() - lastFetchTs.current;
            if (age >= CURRENT_WEEK_FRESH_MS) load(true);
        };
        window.addEventListener('focus', onFocus);
        return () => window.removeEventListener('focus', onFocus);
    }, [isCurrent, load]);

    const cards = useMemo<CardSpec[]>(() => {
        if (!data) return [];
        const acc = data.accuracy_pct;
        const accBg =
            acc >= 75 ? 'bg-gradient-to-br from-emerald-600 to-teal-700'
                : acc >= 50 ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                    : 'bg-gradient-to-br from-rose-600 to-pink-700';

        const cards: CardSpec[] = [
            {
                id: 'hero',
                bg: 'bg-gradient-to-br from-indigo-600 via-blue-700 to-violet-800',
                eyebrow: `Week of ${weekLabel(weekISO)}`,
                title: 'Your Medrae week',
                subtitle:
                    data.questions_attempted > 0
                        ? `${data.questions_attempted} question${data.questions_attempted === 1 ? '' : 's'} attempted — here's what that looks like.`
                        : `A fresh week is waiting. Tap Checklist to start your streak.`,
                icon: Sparkles,
                shareText: `My Medrae NSC week (${weekLabel(weekISO)})`,
            },
            {
                id: 'questions',
                bg: 'bg-gradient-to-br from-violet-600 to-fuchsia-700',
                eyebrow: 'Questions attempted',
                title: 'You showed up',
                big: String(data.questions_attempted),
                subtitle: `${data.unique_questions} unique · ${data.study_days} study day${data.study_days === 1 ? '' : 's'}`,
                icon: Target,
                shareText: `I attempted ${data.questions_attempted} questions on Medrae NSC this week.`,
            },
            {
                id: 'accuracy',
                bg: accBg,
                eyebrow: 'Accuracy',
                title: acc >= 75 ? 'Sharp' : acc >= 50 ? 'Getting there' : 'Room to grow',
                big: `${Math.round(acc)}%`,
                subtitle: `${data.correct_responses} correct · ${data.incorrect_responses} incorrect`,
                icon: TrendingUp,
                shareText: `My Medrae NSC accuracy this week: ${Math.round(acc)}%.`,
            },
            {
                id: 'days',
                bg: 'bg-gradient-to-br from-sky-600 to-cyan-700',
                eyebrow: 'Consistency',
                title: data.study_days >= 5 ? 'Strong week' : data.study_days >= 3 ? 'Momentum' : 'Starting up',
                big: `${data.study_days}d`,
                subtitle:
                    data.study_days >= 5
                        ? 'Five+ days. That\'s how you build mastery.'
                        : data.study_days >= 3
                            ? 'Three or more days — keep it rolling.'
                            : 'Every day you show up counts. Build from here.',
                icon: Flame,
                shareText: `I studied ${data.study_days} days on Medrae NSC this week.`,
            },
        ];

        if (data.strongest_pillar) {
            cards.push({
                id: 'strongest',
                bg: 'bg-gradient-to-br from-emerald-600 to-green-700',
                eyebrow: 'Strongest pillar',
                title: data.strongest_pillar,
                subtitle: 'Your best area this week — well done.',
                icon: Award,
                shareText: `Strongest NSC pillar this week: ${data.strongest_pillar}.`,
            });
        }
        if (data.weakest_pillar && data.weakest_pillar !== data.strongest_pillar) {
            cards.push({
                id: 'weakest',
                bg: 'bg-gradient-to-br from-amber-600 to-orange-700',
                eyebrow: 'Needs attention',
                title: data.weakest_pillar,
                subtitle: 'A short review here will lift your overall score.',
                icon: AlertTriangle,
                shareText: `Focused on ${data.weakest_pillar} next week on Medrae NSC.`,
            });
        }
        cards.push({
            id: 'cta',
            bg: 'bg-gradient-to-br from-indigo-700 via-blue-700 to-indigo-900',
            eyebrow: 'Next week',
            title: 'Keep the streak alive',
            subtitle: 'Every question is a step closer to your NCK exam.',
            icon: Sparkles,
            shareText: 'Chasing my NCK goals with Medrae NSC.',
        });
        return cards;
    }, [data, weekISO]);

    const shareCard = useCallback(async (spec: CardSpec) => {
        const text = spec.shareText;
        try {
            if (navigator.share) {
                await navigator.share({ title: 'Medrae NSC Wrapped', text });
                return;
            }
            await navigator.clipboard.writeText(text);
        } catch { /* ignore */ }
    }, []);

    const goPrevWeek = () => {
        const prev = new Date(weekMonday);
        prev.setDate(prev.getDate() - 7);
        setWeekMonday(prev);
    };
    const goNextWeek = () => {
        const next = new Date(weekMonday);
        next.setDate(next.getDate() + 7);
        if (next.getTime() <= getMonday(new Date()).getTime()) setWeekMonday(next);
    };

    const hasData = !!data;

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
                        <h1 className="text-base font-bold truncate leading-tight">Wrapped</h1>
                        <p className="text-[11px] text-muted-foreground truncate">
                            {weekLabel(weekISO)}
                            {isCurrent && <span className="ml-1.5 text-emerald-600">· This week</span>}
                        </p>
                    </div>
                    {refreshing && (
                        <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                    )}
                    {/* Week nav */}
                    <div className="flex items-center gap-1 bg-muted/50 rounded-full p-0.5">
                        <button
                            onClick={goPrevWeek}
                            className="p-1.5 rounded-full hover:bg-background transition-colors"
                            aria-label="Previous week"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            onClick={goNextWeek}
                            disabled={isCurrent}
                            className="p-1.5 rounded-full hover:bg-background transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
                            aria-label="Next week"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </header>

            <TabStrip active="wrapped" />

            {/* Body — full-screen stories */}
            {/* Body — full-screen stories, centered on desktop */}
            {!hasData && refreshing && <WrappedSkeleton />}

            {error && !hasData && (
                <main className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-3">
                    <AlertTriangle className="w-8 h-8 text-rose-500" />
                    <p className="text-sm text-rose-600">{error}</p>
                    <button
                        onClick={() => load(false)}
                        className="h-10 px-4 rounded-xl bg-indigo-600 text-white text-sm font-bold"
                    >
                        Retry
                    </button>
                </main>
            )}

            {hasData && (
                <main
                    ref={scrollerRef}
                    className="flex-1 min-h-0 overflow-y-auto snap-y snap-mandatory scrollbar-hide
                   bg-muted/20"
                >
                    {cards.map((spec, i) => (
                        <div
                            key={spec.id}
                            className="snap-start h-full w-full flex justify-center items-center"
                        >
                            <div className="w-full max-w-md md:max-w-lg h-full
                                md:my-4 md:rounded-2xl md:overflow-hidden">
                                <StoryCard
                                    spec={spec}
                                    index={i}
                                    total={cards.length}
                                    onShare={() => shareCard(spec)}
                                />
                            </div>
                        </div>
                    ))}
                </main>
            )}
        </div>
    );
}