import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, LayoutDashboard, ListChecks, BarChart3, Gift,
    TrendingUp, TrendingDown, AlertTriangle, ChevronRight,
} from 'lucide-react';
import { getPerformance } from '../api';
import type { NscPerformance } from '../types';

/* ─────────────── Cache ─────────────── */
const CACHE_KEY = 'nsc_performance_cache_v1';
const CACHE_FRESH_MS = 5 * 60 * 1000;
const CACHE_MAX_OFFLINE_MS = 30 * 24 * 60 * 60 * 1000;

type Cache = { data: NscPerformance; ts: number };

function readCache(): NscPerformance | null {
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
function writeCache(data: NscPerformance) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() })); } catch { }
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
        <div className="border-b border-border bg-background/95 backdrop-blur
                    overflow-x-auto scrollbar-hide shrink-0">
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

/* ─────────────── Small charts ─────────────── */
function PillarBar({ name, accuracy, total }: { name: string; accuracy: number; total: number }) {
    const tone =
        accuracy >= 80 ? 'bg-emerald-500'
            : accuracy >= 60 ? 'bg-indigo-500'
                : accuracy >= 40 ? 'bg-amber-500'
                    : 'bg-rose-500';
    return (
        <div className="px-3 py-2.5">
            <div className="flex items-center justify-between mb-1">
                <span className="text-[12px] font-bold truncate">{name}</span>
                <span className="text-[11px] font-bold tabular-nums">{accuracy}%</span>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div className={`h-full rounded-full ${tone} transition-all`} style={{ width: `${accuracy}%` }} />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1 tabular-nums">
                {total} response{total === 1 ? '' : 's'}
            </p>
        </div>
    );
}

function TrendChart({ points }: { points: Array<{ day: string; responses: number; accuracy_pct: number }> }) {
    const W = 320;
    const H = 90;
    const PAD = 8;
    if (points.length === 0) {
        return (
            <div className="px-3 py-6 text-center">
                <p className="text-[11px] text-muted-foreground">No activity in the last 30 days.</p>
            </div>
        );
    }
    const maxA = 100;
    const stepX = points.length > 1 ? (W - PAD * 2) / (points.length - 1) : 0;
    const ys = points.map((p, i) => {
        const x = PAD + i * stepX;
        const y = H - PAD - (p.accuracy_pct / maxA) * (H - PAD * 2);
        return { x, y, ...p };
    });
    const pathLine = ys.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const pathArea = `${pathLine} L ${ys[ys.length - 1].x.toFixed(1)} ${H - PAD} L ${ys[0].x.toFixed(1)} ${H - PAD} Z`;

    const avg = points.reduce((s, p) => s + p.accuracy_pct, 0) / points.length;
    const first = points[0].accuracy_pct;
    const last = points[points.length - 1].accuracy_pct;
    const delta = last - first;
    const TrendIcon = delta >= 0 ? TrendingUp : TrendingDown;
    const trendTone = delta >= 0 ? 'text-emerald-500' : 'text-rose-500';

    return (
        <div className="px-3 py-3">
            <div className="flex items-center justify-between mb-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">30-day accuracy</p>
                <div className={`flex items-center gap-1 ${trendTone}`}>
                    <TrendIcon className="w-3 h-3" />
                    <span className="text-[11px] font-bold tabular-nums">
                        {delta >= 0 ? '+' : ''}{delta.toFixed(0)}%
                    </span>
                </div>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-24">
                <defs>
                    <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="rgb(99 102 241)" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="rgb(99 102 241)" stopOpacity="0" />
                    </linearGradient>
                </defs>
                <path d={pathArea} fill="url(#trendFill)" />
                <path d={pathLine} fill="none" stroke="rgb(99 102 241)" strokeWidth="2" strokeLinecap="round" />
                {ys.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="rgb(99 102 241)" />
                ))}
                <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="currentColor" strokeOpacity="0.1" />
            </svg>
            <p className="text-[10px] text-muted-foreground mt-1 tabular-nums">
                Avg {avg.toFixed(0)}% · {points.length} active day{points.length === 1 ? '' : 's'}
            </p>
        </div>
    );
}

/* ─────────────── Page ─────────────── */
export default function NscPerformancePage() {
    const navigate = useNavigate();
    const cached = useMemo(() => readCache(), []);
    const [data, setData] = useState<NscPerformance | null>(cached);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);

    const load = useCallback(async (silent: boolean) => {
        if (!silent) setRefreshing(true);
        try {
            const fresh = await getPerformance();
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

    const hasData = data && (data.by_pillar.length > 0 || data.by_unit.length > 0);

    return (
        <div className="fixed inset-0 flex flex-col bg-background">
            {/* Header */}
            <header className="shrink-0 border-b border-border bg-background/95 backdrop-blur z-10">
                <div className="px-3 py-2.5 flex items-center gap-2">
                    <button
                        onClick={() => navigate('/nsc')}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-base font-bold truncate leading-tight">Performance</h1>
                        <p className="text-[11px] text-muted-foreground truncate">
                            Accuracy and trends across your revision
                        </p>
                    </div>
                    {refreshing && (
                        <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                    )}
                </div>
            </header>

            <TabStrip active="performance" />

            <main className="flex-1 min-h-0 overflow-y-auto">
                <div className="px-3 md:px-4 py-3 max-w-2xl mx-auto space-y-3">

                    {/* First load, no cache */}
                    {!cached && refreshing && (
                        <p className="text-sm text-muted-foreground text-center py-6">Loading performance…</p>
                    )}

                    {error && !cached && (
                        <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 p-3 flex items-start gap-2 text-rose-600">
                            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                            <div className="min-w-0">
                                <p className="text-[12px] font-bold">{error}</p>
                                <button
                                    onClick={() => load(false)}
                                    className="mt-2 h-8 px-3 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                                >
                                    Retry
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Empty state */}
                    {data && !hasData && (
                        <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-border p-6 text-center">
                            <BarChart3 className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                            <p className="text-sm font-bold">No performance data yet</p>
                            <p className="text-[11px] text-muted-foreground mt-1 max-w-xs mx-auto">
                                Complete a few quizzes from your checklist to see your accuracy, trends, and weakest units.
                            </p>
                            <button
                                onClick={() => navigate('/nsc/checklist')}
                                className="mt-4 h-9 px-4 rounded-xl bg-indigo-600 text-white text-[12px] font-bold"
                            >
                                Go to checklist
                            </button>
                        </div>
                    )}

                    {data && hasData && (
                        <>
                            {/* By pillar */}
                            <section className="rounded-2xl bg-white dark:bg-[#161b22] border border-border overflow-hidden">
                                <div className="px-3 pt-3 pb-1">
                                    <h2 className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                                        By pillar
                                    </h2>
                                </div>
                                <div className="divide-y divide-border">
                                    {data.by_pillar.map((p) => (
                                        <PillarBar
                                            key={p.slug}
                                            name={p.name}
                                            accuracy={Math.round(p.accuracy_pct)}
                                            total={p.total_responses}
                                        />
                                    ))}
                                </div>
                            </section>

                            {/* Trend */}
                            <section className="rounded-2xl bg-white dark:bg-[#161b22] border border-border overflow-hidden">
                                <TrendChart points={data.trend_30d} />
                            </section>

                            {/* Weak units */}
                            {data.weak_units.length > 0 && (
                                <section>
                                    <div className="flex items-center justify-between mb-1.5 px-1">
                                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                            <AlertTriangle className="w-3 h-3 text-rose-500" />
                                            Needs attention
                                        </h2>
                                        <span className="text-[10px] text-muted-foreground tabular-nums">
                                            {data.weak_units.length} unit{data.weak_units.length === 1 ? '' : 's'}
                                        </span>
                                    </div>
                                    <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-border divide-y divide-border">
                                        {data.weak_units.map((u) => (
                                            <button
                                                key={u.quiz_id}
                                                onClick={() => navigate(`/quiz?unit=${encodeURIComponent(u.unit)}`)}
                                                className="w-full text-left px-3 py-2.5 flex items-center gap-2 active:bg-muted/40"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-[13px] font-bold truncate">{u.unit}</p>
                                                    <p className="text-[10px] text-muted-foreground tabular-nums">
                                                        {u.total_responses} response{u.total_responses === 1 ? '' : 's'}
                                                    </p>
                                                </div>
                                                <span className="text-[12px] font-bold text-rose-600 tabular-nums shrink-0">
                                                    {Math.round(u.accuracy_pct)}%
                                                </span>
                                                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                                            </button>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {/* All units, ordered by accuracy (weakest first) */}
                            {data.by_unit.length > 0 && (
                                <section>
                                    <div className="flex items-center justify-between mb-1.5 px-1">
                                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                            All units (weakest first)
                                        </h2>
                                        <span className="text-[10px] text-muted-foreground tabular-nums">
                                            {data.by_unit.length}
                                        </span>
                                    </div>
                                    <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-border divide-y divide-border">
                                        {data.by_unit.map((u) => {
                                            const acc = Math.round(u.accuracy_pct);
                                            const tone =
                                                acc >= 80 ? 'text-emerald-600'
                                                    : acc >= 60 ? 'text-indigo-600'
                                                        : acc >= 40 ? 'text-amber-600'
                                                            : 'text-rose-600';
                                            return (
                                                <button
                                                    key={u.quiz_id}
                                                    onClick={() => navigate(`/quiz?unit=${encodeURIComponent(u.unit)}`)}
                                                    className="w-full text-left px-3 py-2 flex items-center gap-2 active:bg-muted/40"
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-[12px] font-semibold truncate">{u.unit}</p>
                                                        <p className="text-[10px] text-muted-foreground tabular-nums">
                                                            {u.unique_attempted} unique · {u.total_responses} response{u.total_responses === 1 ? '' : 's'}
                                                        </p>
                                                    </div>
                                                    <span className={`text-[12px] font-bold tabular-nums shrink-0 ${tone}`}>
                                                        {acc}%
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>
                            )}
                        </>
                    )}

                    <div className="h-4" />
                </div>
            </main>
        </div>
    );
}