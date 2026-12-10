import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, ChevronDown, ChevronRight, Search, X,
    Circle, CheckCircle2, CircleDot, Star, AlertTriangle,
    Target, Zap, Trophy, BookOpen, Lock,
} from 'lucide-react';
import { getChecklist } from '../api';
import type { NscChecklistEntry } from '../types';

const CACHE_KEY = 'nsc_checklist_cache_v1';
const CACHE_FRESH_MS = 5 * 60 * 1000;
const CACHE_MAX_OFFLINE_MS = 30 * 24 * 60 * 60 * 1000;

type Cache = { data: NscChecklistEntry[]; ts: number };

function readCache(): Cache | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const c = JSON.parse(raw) as Cache;
        const age = Date.now() - c.ts;
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        if (offline && age > CACHE_MAX_OFFLINE_MS) return null;
        return c;
    } catch { return null; }
}
function writeCache(data: NscChecklistEntry[]) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() })); } catch { }
}

type Filter = 'all' | 'not_started' | 'in_progress' | 'completed' | 'mastered' | 'weak';

const PRIORITY_DOT: Record<string, string> = {
    extreme: 'bg-rose-500',
    very_high: 'bg-orange-500',
    high: 'bg-amber-500',
    moderate: 'bg-blue-500',
    low: 'bg-slate-400',
};

const STATUS_PILL: Record<string, { label: string; cls: string; Icon: any }> = {
    not_started: { label: 'Not started', cls: 'bg-muted/60 text-muted-foreground', Icon: Circle },
    in_progress: { label: 'In progress', cls: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300', Icon: CircleDot },
    completed: { label: 'Completed', cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400', Icon: CheckCircle2 },
    mastered: { label: 'Mastered', cls: 'bg-amber-500/10 text-amber-600 dark:text-amber-400', Icon: Star },
};

const FILTERS: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'not_started', label: 'Not started' },
    { id: 'in_progress', label: 'In progress' },
    { id: 'completed', label: 'Completed' },
    { id: 'mastered', label: 'Mastered' },
    { id: 'weak', label: 'Weak' },
];

function SkeletonRow() {
    return (
        <div className="bg-muted/30 rounded-xl p-3 flex items-center gap-3 animate-pulse">
            <div className="w-10 h-10 rounded-xl bg-muted shrink-0" />
            <div className="flex-1 min-w-0 space-y-2">
                <div className="h-3 bg-muted rounded w-2/3" />
                <div className="h-2 bg-muted rounded w-1/2" />
            </div>
        </div>
    );
}

function UnitRow({ it, onOpen }: { it: NscChecklistEntry; onOpen: () => void }) {
    const status = STATUS_PILL[it.status] ?? STATUS_PILL.not_started;
    const StatusIcon = status.Icon;
    const pctRow =
        it.recommended_target > 0
            ? Math.min(100, Math.round((it.unique_attempted / it.recommended_target) * 100))
            : 0;

    const tone =
        it.is_mastered ? 'bg-amber-500'
            : it.is_target_reached ? 'bg-emerald-500'
                : it.unique_attempted > 0 ? 'bg-indigo-500'
                    : 'bg-slate-300 dark:bg-slate-600';

    return (
        <button
            onClick={onOpen}
            className="w-full text-left rounded-xl bg-muted/30
                       hover:bg-muted/50 active:scale-[0.99]
                       transition-all p-3 flex items-center gap-3"
        >
            <div className="relative shrink-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-600/10
                                flex items-center justify-center">
                    <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
                </div>
                <span
                    className={`absolute -top-1 -right-1 w-3 h-3 rounded-full
                                ${PRIORITY_DOT[it.priority] ?? 'bg-slate-400'}`}
                />
            </div>

            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <p className="text-[13px] font-bold truncate">{it.quiz_title}</p>
                    {it.is_mastered && <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                </div>

                <div className="flex items-center gap-2 mt-1.5">
                    <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${tone}`}
                            style={{ width: `${pctRow}%` }} />
                    </div>
                    <span className="text-[10px] font-bold tabular-nums text-muted-foreground shrink-0">
                        {it.unique_attempted}/{it.recommended_target}
                    </span>
                </div>

                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full
                                       text-[9px] font-bold uppercase tracking-wider ${status.cls}`}>
                        <StatusIcon className="w-2.5 h-2.5" />
                        {status.label}
                    </span>
                    {it.total_responses > 0 && (
                        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full
                                         text-[9px] font-bold uppercase tracking-wider
                                         bg-slate-500/10 text-slate-600 dark:text-slate-400">
                            <Target className="w-2.5 h-2.5" />
                            {it.accuracy_pct}%
                        </span>
                    )}
                    <span className="text-[9px] text-muted-foreground tabular-nums">
                        {it.question_count} Qs
                    </span>
                </div>
            </div>

            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </button>
    );
}

export default function NscChecklistPage() {
    const navigate = useNavigate();
    const initial = useMemo(() => readCache(), []);
    const [rows, setRows] = useState<NscChecklistEntry[]>(initial?.data ?? []);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const lastFetchTs = useRef<number>(initial?.ts ?? 0);

    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

    const hasAnyCache = initial !== null;

    const load = useCallback(async (silent: boolean) => {
        if (!silent) setRefreshing(true);
        try {
            const fresh = await getChecklist();
            if (!mounted.current) return;
            setRows(fresh);
            writeCache(fresh);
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
        const isFresh = hasAnyCache && age < CACHE_FRESH_MS;
        if (!isFresh) load(hasAnyCache);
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

    const filteredRows = useMemo(() => {
        const q = query.trim().toLowerCase();
        return rows.filter((r) => {
            if (q) {
                const hay = (r.quiz_title + ' ' + r.unit + ' ' + r.pillar_name).toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (filter === 'not_started' && r.status !== 'not_started') return false;
            if (filter === 'in_progress' && r.status !== 'in_progress') return false;
            if (filter === 'completed' && !r.is_target_reached) return false;
            if (filter === 'mastered' && !r.is_mastered) return false;
            if (filter === 'weak' && !(r.total_responses >= 5 && r.accuracy_pct < 60)) return false;
            return true;
        });
    }, [rows, query, filter]);

    const grouped = useMemo(() => {
        const map = new Map<string, NscChecklistEntry[]>();
        for (const r of filteredRows) {
            if (!map.has(r.pillar_name)) map.set(r.pillar_name, []);
            map.get(r.pillar_name)!.push(r);
        }
        return Array.from(map.entries());
    }, [filteredRows]);

    const stats = useMemo(() => {
        const total = rows.length;
        const done = rows.filter((r) => r.is_target_reached).length;
        const mastered = rows.filter((r) => r.is_mastered).length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        return { total, done, mastered, pct };
    }, [rows]);

    return (
        <div className="fixed inset-0 flex flex-col bg-background">
            {/* Header — flat, no border */}
            {/* Header — flat, title + inline search */}
            <header className="shrink-0 sticky top-0 z-20 bg-background">
                <div className="px-3 md:px-5 py-2.5 flex items-center gap-2">
                    <button
                        onClick={() => navigate('/nsc')}
                        className="p-2 -ml-1 rounded-full hover:bg-muted transition-colors shrink-0"
                        aria-label="Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>

                    {/* Title + search: title shrinks when typing, search always visible */}
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                        <h1
                            className={`text-base font-bold truncate transition-all shrink-0
                    ${query
                                    ? 'max-w-0 opacity-0'
                                    : 'max-w-[100px] sm:max-w-[140px] opacity-100'
                                }`}
                        >
                            Checklist
                        </h1>
                        <div className="relative flex-1 min-w-0">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <input
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search units…"
                                className="w-full h-9 pl-9 pr-9 rounded-full bg-muted/50
                               text-[13px] border-0 outline-none
                               focus:bg-muted focus:ring-0
                               placeholder:text-muted-foreground"
                            />
                            {query && (
                                <button
                                    onClick={() => setQuery('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-background/50"
                                    aria-label="Clear search"
                                >
                                    <X className="w-3.5 h-3.5 text-muted-foreground" />
                                </button>
                            )}
                        </div>
                    </div>

                    {refreshing && (
                        <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin shrink-0" />
                    )}
                </div>

                {/* Sub-line: progress + mastered count */}
                <div className="px-3 md:px-5 pb-2 -mt-1 flex items-center justify-between">
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                        {stats.done}/{stats.total} completed · {stats.pct}%
                        {stats.mastered > 0 && ` · ${stats.mastered} mastered`}
                    </p>
                </div>

                {/* Progress bar */}
                <div className="h-0.5 bg-muted">
                    <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
                        style={{ width: `${stats.pct}%` }}
                    />
                </div>

                {/* Filter chips — horizontal scroll */}
                <div className="overflow-x-auto scrollbar-hide">
                    <div className="flex gap-1.5 px-3 md:px-5 py-2 min-w-max">
                        {FILTERS.map((f) => {
                            const active = filter === f.id;
                            return (
                                <button
                                    key={f.id}
                                    onClick={() => setFilter(f.id)}
                                    className={`shrink-0 h-8 px-3 rounded-full text-[11px] font-bold transition-all
                            ${active
                                            ? 'bg-indigo-600 text-white'
                                            : 'bg-muted/50 text-muted-foreground hover:bg-muted'
                                        }`}
                                >
                                    {f.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </header>

            {/* Body */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="px-3 md:px-6 py-3 md:py-5 max-w-2xl lg:max-w-5xl mx-auto">

                    {!hasAnyCache && refreshing && (
                        <div className="space-y-2">
                            {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)}
                        </div>
                    )}

                    {error && !hasAnyCache && (
                        <div className="rounded-xl bg-rose-500/10 p-3 flex items-start gap-2 text-rose-600">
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

                    {hasAnyCache && grouped.length === 0 && (
                        <div className="rounded-xl bg-muted/30 p-8 text-center">
                            <Lock className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                            <p className="text-sm font-bold">No matches</p>
                            <p className="text-[11px] text-muted-foreground mt-1">
                                Try clearing your search or filter.
                            </p>
                            <button
                                onClick={() => { setQuery(''); setFilter('all'); }}
                                className="mt-3 h-9 px-4 rounded-full bg-indigo-600 text-white text-[12px] font-bold"
                            >
                                Reset filters
                            </button>
                        </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
                        {grouped.map(([pillar, items]) => {
                            const isCollapsed = collapsed[pillar];
                            const done = items.filter((r) => r.is_target_reached).length;
                            const pct = items.length > 0 ? Math.round((done / items.length) * 100) : 0;
                            return (
                                <section key={pillar} className="rounded-xl bg-muted/20 overflow-hidden h-fit">
                                    <button
                                        onClick={() =>
                                            setCollapsed((prev) => ({ ...prev, [pillar]: !prev[pillar] }))
                                        }
                                        className="w-full text-left px-3 py-3 flex items-center gap-2 hover:bg-muted/30 transition-colors"
                                    >
                                        <div className="w-8 h-8 rounded-lg bg-indigo-600/10
                                                        flex items-center justify-center shrink-0">
                                            <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[12px] font-bold truncate">{pillar}</p>
                                            <p className="text-[10px] text-muted-foreground tabular-nums">
                                                {done}/{items.length} · {pct}%
                                            </p>
                                        </div>
                                        <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden shrink-0">
                                            <div
                                                className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                        {isCollapsed ? (
                                            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                                        ) : (
                                            <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                                        )}
                                    </button>

                                    {!isCollapsed && (
                                        <div className="p-2 md:p-3 space-y-2">
                                            {items.map((it) => (
                                                <UnitRow
                                                    key={it.entry_id}
                                                    it={it}
                                                    onOpen={() =>
                                                        navigate(`/quiz?unit=${encodeURIComponent(it.unit)}&from=nsc`)
                                                    }
                                                />
                                            ))}
                                        </div>
                                    )}
                                </section>
                            );
                        })}
                    </div>

                    <div className="h-4" />
                </div>
            </main>
        </div>
    );
}