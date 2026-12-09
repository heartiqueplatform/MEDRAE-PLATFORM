import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, ChevronRight, CheckCircle2, Circle, Clock, Flame,
    GraduationCap, Sparkles, Target, TrendingUp, LayoutDashboard, ListChecks,
    BarChart3, Gift, Construction,
} from 'lucide-react';
import { getDashboard } from '../api';
import type { NscDashboard, NscPlanItem, NscPillarStat } from '../types';

/* ─────────────── Cache ─────────────── */
const CACHE_KEY = 'nsc_dashboard_cache_v1';
const CACHE_FRESH_MS = 5 * 60 * 1000;
const CACHE_MAX_OFFLINE_MS = 30 * 24 * 60 * 60 * 1000;

type Cache = { data: NscDashboard; ts: number };

function readCache(): NscDashboard | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const c = JSON.parse(raw) as Cache;
        const age = Date.now() - c.ts;
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        if (offline && age < CACHE_MAX_OFFLINE_MS) return c.data;
        return c.data;
    } catch { return null; }
}
function writeCache(data: NscDashboard) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() })); } catch { }
}
function daysBetween(a: string, b: string) {
    const ms = new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime();
    return Math.max(0, Math.round(ms / 86_400_000));
}
const todayISO = () => new Date().toISOString().slice(0, 10);

/* ─────────────── Tabs strip (Spotify style) ─────────────── */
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
        <div className="border-b border-border bg-background/95 backdrop-blur
                    overflow-x-auto scrollbar-hide">
            <div className="flex gap-1.5 px-3 py-2 min-w-max">
                {TABS.map((t) => {
                    const isActive = t.id === active;
                    const Icon = t.icon;
                    return (
                        <button
                            key={t.id}
                            onClick={() => {
                                if (!isActive) navigate(t.route);
                            }}
                            className={`shrink-0 flex items-center gap-1.5 h-9 px-3 rounded-full
                text-[12px] font-bold transition-all active:scale-[0.97]
                ${isActive
                                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/25'
                                    : 'bg-white dark:bg-[#161b22] border border-border text-muted-foreground'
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

/* ─────────────── Small pieces ─────────────── */
function ProgressRing({ pct, size = 96, stroke = 8 }: { pct: number; size?: number; stroke?: number }) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const dash = (pct / 100) * c;
    return (
        <svg width={size} height={size} className="-rotate-90">
            <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke}
                className="stroke-white/20" fill="none" />
            <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke}
                className="stroke-white" fill="none"
                strokeDasharray={`${dash} ${c}`} strokeLinecap="round" />
        </svg>
    );
}

function PillarCard({ p, onClick }: { p: NscPillarStat; onClick: () => void }) {
    const pct = p.total_units > 0 ? Math.round((p.completed_units / p.total_units) * 100) : 0;
    return (
        <button
            onClick={onClick}
            className="text-left rounded-2xl p-3 bg-white dark:bg-[#161b22] border border-border
                 active:scale-[0.98] transition-transform"
        >
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold truncate">
                {p.name}
            </p>
            <p className="text-lg font-bold mt-1 leading-none">
                {p.completed_units}<span className="text-muted-foreground text-sm font-semibold">/{p.total_units}</span>
            </p>
            <div className="h-1.5 rounded-full bg-muted mt-2 overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1.5 tabular-nums">
                {p.accuracy_pct}% accuracy
            </p>
        </button>
    );
}

function TodayItem({ it, onOpen }: { it: NscPlanItem; onOpen: () => void }) {
    const done = !!it.is_target_reached;
    const attempted = it.unique_attempted ?? 0;
    const target = it.target_snapshot;
    const pct = target > 0 ? Math.min(100, Math.round((attempted / target) * 100)) : 0;
    return (
        <button
            onClick={onOpen}
            className="w-full text-left rounded-2xl p-3 bg-white dark:bg-[#161b22] border border-border
                 active:scale-[0.99] transition-transform"
        >
            <div className="flex items-start gap-2">
                <div className="mt-0.5 shrink-0">
                    {done ? <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                        : <Circle className="w-5 h-5 text-muted-foreground" />}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{it.quiz_title ?? it.unit}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                        {it.pillar_name} · {it.priority_snapshot.replace('_', ' ')} · {it.estimated_minutes}m
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                        <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                                className={`h-full rounded-full transition-all ${done ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                                style={{ width: `${pct}%` }}
                            />
                        </div>
                        <span className="text-[10px] font-bold tabular-nums text-muted-foreground">
                            {attempted}/{target}
                        </span>
                    </div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />
            </div>
        </button>
    );
}

/* ─────────────── "Coming soon" stub ─────────────── */
function ComingSoon({ label }: { label: string }) {
    return (
        <section>
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 px-1">
                {label}
            </h2>
            <div className="rounded-2xl border border-dashed border-indigo-400/50
                    bg-gradient-to-br from-indigo-600/10 via-indigo-600/5 to-transparent
                    p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-600/15 text-indigo-600
                        flex items-center justify-center shrink-0">
                    <Construction className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                    <p className="text-[12px] font-bold flex items-center gap-1.5">
                        Coming soon
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                    </p>
                    <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                        {label} is being built. Check back shortly — this section is under active development.
                    </p>
                </div>
            </div>
        </section>
    );
}

/* ─────────────── Page ─────────────── */
export default function NscDashboardPage() {
    const navigate = useNavigate();
    const cached = useMemo(() => readCache(), []);
    const [data, setData] = useState<NscDashboard | null>(cached);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);

    const load = useCallback(async (silent: boolean) => {
        if (!silent) setRefreshing(true);
        try {
            const fresh = await getDashboard();
            if (!mounted.current) return;
            setData(fresh);
            writeCache(fresh);
            setError(null);
        } catch (e: any) {
            if (!mounted.current) return;
            if (!cached) setError(e?.message ?? 'Failed to load');
        } finally {
            if (mounted.current) setRefreshing(false);
        }
    }, [cached]);

    useEffect(() => {
        mounted.current = true;
        load(!!cached);
        return () => { mounted.current = false; };
    }, [load, cached]);

    const examDate = data?.plan?.exam_date ?? null;
    const daysLeft = examDate ? daysBetween(todayISO(), examDate) : 0;
    const overallPct = data && data.totals.units_total > 0
        ? Math.round((data.totals.units_completed / data.totals.units_total) * 100)
        : 0;

    /* ── No plan yet ── */
    /* ── No plan yet ── */
    if (data && !data.plan) {
        return (
            <div className="fixed inset-0 flex flex-col bg-background">
                <header className="shrink-0 border-b border-border bg-background/95 backdrop-blur px-3 py-2.5 flex items-center gap-2">
                    <button
                        onClick={() => navigate('/Medrae-quizzes')}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <h1 className="text-base font-bold truncate">Nursing Success Companion (NSC)</h1>
                    <span className="ml-auto shrink-0 text-[9px] font-black uppercase tracking-widest text-indigo-600 bg-indigo-600/10 px-2 py-1 rounded-full">
                        Beta
                    </span>
                </header>
                <TabStrip active="overview" />
                <main className="flex-1 flex flex-col items-center justify-center px-6 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-indigo-600/10 flex items-center justify-center mb-4">
                        <Sparkles className="w-8 h-8 text-indigo-500" />
                    </div>
                    <h2 className="text-lg font-bold">Set up your revision plan</h2>
                    <p className="text-sm text-muted-foreground mt-1 max-w-xs">
                        Add your exam date and study preferences to unlock your personalized schedule.
                    </p>

                    {/* Onboarding is not built yet — show coming soon instead of navigating */}
                    <div className="mt-5 w-full max-w-xs rounded-2xl border border-dashed border-indigo-400/50
                        bg-gradient-to-br from-indigo-600/10 via-indigo-600/5 to-transparent
                        p-3 flex items-start gap-3 text-left">
                        <div className="w-9 h-9 rounded-xl bg-indigo-600/15 text-indigo-600
                            flex items-center justify-center shrink-0">
                            <Construction className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[12px] font-bold flex items-center gap-1.5">
                                Coming soon
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                                Plan setup isn't available yet. Check back shortly.
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={() => { /* TODO: enable when onboarding ships */ }}
                        disabled
                        aria-disabled="true"
                        title="Coming soon"
                        className="mt-3 h-11 px-6 rounded-xl bg-indigo-600/40 text-white/70 text-sm font-bold
                   cursor-not-allowed"
                    >
                        Start setup
                    </button>
                </main>
            </div>
        );
    }
    /* ── First-ever load, no cache, no error yet ── */
    if (!data && !error) {
        return (
            <div className="fixed inset-0 flex flex-col bg-background">
                <header className="shrink-0 border-b border-border bg-background/95 backdrop-blur px-3 py-2.5 flex items-center gap-2">
                    <button
                        onClick={() => navigate('/Medrae-quizzes')}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <h1 className="text-base font-bold truncate">Nursing Success Companion (NSC)</h1>
                    <div className="ml-auto w-4 h-4 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                </header>
                <TabStrip active="overview" />
                <main className="flex-1 flex items-center justify-center">
                    <p className="text-sm text-muted-foreground">Preparing your plan…</p>
                </main>
            </div>
        );
    }

    if (error && !data) {
        return (
            <div className="fixed inset-0 flex flex-col bg-background">
                <header className="shrink-0 border-b border-border bg-background/95 backdrop-blur px-3 py-2.5 flex items-center gap-2">
                    <button
                        onClick={() => navigate('/Medrae-quizzes')}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <h1 className="text-base font-bold truncate">Nursing Success Companion (NSC)</h1>
                </header>
                <TabStrip active="overview" />
                <main className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-3">
                    <p className="text-sm text-rose-600">{error}</p>
                    <button
                        onClick={() => load(false)}
                        className="h-10 px-4 rounded-xl bg-indigo-600 text-white text-sm font-bold"
                    >
                        Retry
                    </button>
                </main>
            </div>
        );
    }

    const d = data!;

    return (
        <div className="fixed inset-0 flex flex-col bg-background">
            {/* Header */}
            <header className="shrink-0 border-b border-border bg-background/95 backdrop-blur z-10">
                <div className="px-3 py-2.5 flex items-center gap-2">
                    <button
                        onClick={() => navigate('/Medrae-quizzes')}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors"
                        aria-label="Back to Medrae quizzes"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-base font-bold truncate leading-tight">
                            Nursing Success Companion (NSC)
                        </h1>
                        <p className="text-[11px] text-muted-foreground truncate">
                            {d.plan?.exam_date ? `Exam: ${d.plan.exam_date}` : 'Your NCK revision plan'}
                        </p>
                    </div>
                    {refreshing ? (
                        <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                    ) : (
                        <span className="shrink-0 text-[9px] font-black uppercase tracking-widest text-indigo-600 bg-indigo-600/10 px-2 py-1 rounded-full">
                            Beta
                        </span>
                    )}
                </div>
            </header>

            {/* Sticky tab strip */}
            <TabStrip active="overview" />

            {/* Body */}
            <main className="flex-1 min-h-0 overflow-y-auto">
                <div className="px-3 md:px-4 py-3 md:py-4 max-w-2xl mx-auto space-y-3 md:space-y-4">

                    {/* Global under-development banner */}
                    <div className="rounded-2xl border border-dashed border-indigo-400/50
                            bg-gradient-to-br from-indigo-600/10 via-indigo-600/5 to-transparent
                            p-3 flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-indigo-600/15 text-indigo-600
                                flex items-center justify-center shrink-0">
                            <Construction className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[12px] font-bold flex items-center gap-1.5">
                                Under development
                                <span className="inline-block w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                                The NSC dashboard is a preview. Some modules are still being built and
                                may show placeholder content.
                            </p>
                        </div>
                    </div>

                    {/* Countdown hero */}
                    <section className="relative overflow-hidden rounded-2xl
                              bg-gradient-to-br from-indigo-600 to-blue-700
                              text-white p-4 md:p-5 shadow-lg shadow-indigo-600/20">
                        <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-white/10 blur-2xl pointer-events-none" />
                        <div className="flex items-center gap-4">
                            <div className="relative shrink-0">
                                <ProgressRing pct={overallPct} size={88} stroke={7} />
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <span className="text-xl font-bold tabular-nums">{overallPct}%</span>
                                </div>
                            </div>
                            <div className="min-w-0">
                                <p className="text-[10px] uppercase tracking-wider opacity-80 font-bold">Exam in</p>
                                <p className="text-3xl font-bold leading-none tabular-nums">
                                    {daysLeft} <span className="text-base font-semibold opacity-90">days</span>
                                </p>
                                <p className="text-[11px] opacity-90 mt-1 truncate">
                                    {d.totals.units_completed}/{d.totals.units_total} units · {d.totals.accuracy_pct}% accuracy
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* Streak + quick stats */}
                    <section className="grid grid-cols-3 gap-2">
                        <button
                            onClick={() => navigate('/nsc/achievements')}
                            className="text-left rounded-xl bg-white dark:bg-[#161b22] border border-border p-2.5
             active:scale-[0.97] transition-transform"
                        >
                            <div className="flex items-center gap-1 text-amber-500">
                                <Flame className="w-3.5 h-3.5" />
                                <span className="text-[10px] font-bold uppercase tracking-wider">Streak</span>
                            </div>
                            <p className="text-base font-bold mt-0.5 tabular-nums">{d.streak_days}d</p>
                        </button>
                        <div className="rounded-xl bg-white dark:bg-[#161b22] border border-border p-2.5">
                            <div className="flex items-center gap-1 text-indigo-500">
                                <Target className="w-3.5 h-3.5" />
                                <span className="text-[10px] font-bold uppercase tracking-wider">Unique</span>
                            </div>
                            <p className="text-base font-bold mt-0.5 tabular-nums">{d.totals.unique_attempted}</p>
                        </div>
                        <div className="rounded-xl bg-white dark:bg-[#161b22] border border-border p-2.5">
                            <div className="flex items-center gap-1 text-emerald-500">
                                <TrendingUp className="w-3.5 h-3.5" />
                                <span className="text-[10px] font-bold uppercase tracking-wider">Accuracy</span>
                            </div>
                            <p className="text-base font-bold mt-0.5 tabular-nums">{d.totals.accuracy_pct}%</p>
                        </div>
                    </section>

                    {/* Pillars */}
                    <section>
                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 px-1">
                            Revision pillars
                        </h2>
                        <div className="grid grid-cols-2 gap-2">
                            {d.pillars.map((p) => (
                                <PillarCard key={p.id} p={p} onClick={() => navigate('/nsc/checklist')} />
                            ))}
                        </div>
                    </section>

                    {/* Today */}
                    <section>
                        <div className="flex items-center justify-between mb-1.5 px-1">
                            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                Today's revision
                            </h2>
                            <span className="text-[10px] text-muted-foreground tabular-nums">
                                {d.today_items.length} item{d.today_items.length === 1 ? '' : 's'}
                            </span>
                        </div>
                        {d.today_items.length === 0 ? (
                            <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-border p-4 text-center">
                                <Clock className="w-6 h-6 text-muted-foreground mx-auto mb-1.5" />
                                <p className="text-xs text-muted-foreground">Nothing scheduled today. Enjoy the break.</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {d.today_items.map((it) => (
                                    <TodayItem
                                        key={it.id}
                                        it={it}
                                        onOpen={() => navigate(`/quiz?unit=${encodeURIComponent(it.unit ?? '')}`)}
                                    />
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Upcoming */}
                    {d.upcoming.length > 0 && (
                        <section>
                            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 px-1">
                                Upcoming
                            </h2>
                            <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-border divide-y divide-border">
                                {d.upcoming.slice(0, 3).map((it) => (
                                    <button
                                        key={it.id}
                                        onClick={() => navigate(`/quiz?unit=${encodeURIComponent(it.unit ?? '')}`)}
                                        className="w-full text-left px-3 py-2.5 flex items-center gap-2 active:bg-muted/40"
                                    >
                                        <GraduationCap className="w-4 h-4 text-muted-foreground shrink-0" />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-bold truncate">{it.quiz_title ?? it.unit}</p>
                                            <p className="text-[10px] text-muted-foreground truncate">
                                                {it.scheduled_date} · {it.pillar_name}
                                            </p>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                                    </button>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Wrapped — coming soon */}
                    <ComingSoon label="Weekly wrapped" />

                    <div className="h-4" />
                </div>
            </main>
        </div>
    );
}