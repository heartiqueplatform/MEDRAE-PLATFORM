import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, ChevronDown, ChevronRight, Search, X,
    Circle, CheckCircle2, CircleDot, Star, AlertTriangle,
} from 'lucide-react';
import { getChecklist } from '../api';
import type { NscChecklistEntry } from '../types';

const CACHE_KEY = 'nsc_checklist_cache_v1';
const CACHE_FRESH_MS = 5 * 60 * 1000;
const CACHE_MAX_OFFLINE_MS = 30 * 24 * 60 * 60 * 1000;

type Cache = { data: NscChecklistEntry[]; ts: number };

function readCache(): NscChecklistEntry[] | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const c = JSON.parse(raw) as Cache;
        const age = Date.now() - c.ts;
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        if (offline && age < CACHE_MAX_OFFLINE_MS) return c.data;
        return c.data; // usable even if stale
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
    not_started: { label: 'Not started', cls: 'bg-muted text-muted-foreground', Icon: Circle },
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

export default function NscChecklistPage() {
    const navigate = useNavigate();
    const cached = useMemo(() => readCache(), []);
    const [rows, setRows] = useState<NscChecklistEntry[]>(cached ?? []);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);

    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

    const load = useCallback(async (silent: boolean) => {
        if (!silent) setRefreshing(true);
        try {
            const fresh = await getChecklist();
            if (!mounted.current) return;
            setRows(fresh);
            writeCache(fresh);
            setError(null);
        } catch (e: any) {
            if (!mounted.current) return;
            if (cached == null) setError(e?.message ?? 'Failed to load');
        } finally {
            if (mounted.current) setRefreshing(false);
        }
    }, [cached]);

    useEffect(() => {
        mounted.current = true;
        load(!!cached);
        return () => { mounted.current = false; };
    }, [load, cached]);

    /* ── Derived data ── */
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
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        return { total, done, pct };
    }, [rows]);

    const hasAnyCache = cached != null;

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
                        <h1 className="text-base font-bold truncate leading-tight">Checklist</h1>
                        <p className="text-[11px] text-muted-foreground truncate tabular-nums">
                            {stats.done}/{stats.total} completed · {stats.pct}%
                        </p>
                    </div>
                    {refreshing && (
                        <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                    )}
                </div>

                {/* Overall bar */}
                <div className="h-0.5 bg-muted">
                    <div
                        className="h-full bg-indigo-500 transition-all duration-300"
                        style={{ width: `${stats.pct}%` }}
                    />
                </div>

                {/* Search */}
                <div className="px-3 pt-2.5 pb-2">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search units…"
                            className="w-full h-10 pl-9 pr-9 rounded-xl bg-white dark:bg-[#161b22]
                         border border-border text-sm
                         focus:outline-none focus:border-indigo-500"
                        />
                        {query && (
                            <button
                                onClick={() => setQuery('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-muted"
                                aria-label="Clear search"
                            >
                                <X className="w-3.5 h-3.5 text-muted-foreground" />
                            </button>
                        )}
                    </div>
                </div>

                {/* Filter chips */}
                <div className="flex gap-1.5 overflow-x-auto scrollbar-hide px-3 pb-2.5">
                    {FILTERS.map((f) => {
                        const active = filter === f.id;
                        return (
                            <button
                                key={f.id}
                                onClick={() => setFilter(f.id)}
                                className={`shrink-0 h-8 px-3 rounded-full text-[11px] font-bold transition-all
                  ${active
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-white dark:bg-[#161b22] border border-border text-muted-foreground'
                                    }`}
                            >
                                {f.label}
                            </button>
                        );
                    })}
                </div>
            </header>

            {/* Body */}
            <main className="flex-1 min-h-0 overflow-y-auto">
                <div className="px-3 py-3 max-w-2xl mx-auto space-y-3">

                    {/* First-ever load, no cache */}
                    {!hasAnyCache && refreshing && (
                        <p className="text-sm text-muted-foreground text-center py-6">Loading checklist…</p>
                    )}

                    {error && !hasAnyCache && (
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

                    {/* Empty after filter/search */}
                    {hasAnyCache && grouped.length === 0 && (
                        <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-border p-6 text-center">
                            <p className="text-sm font-bold">No matches</p>
                            <p className="text-[11px] text-muted-foreground mt-1">
                                Try clearing your search or filter.
                            </p>
                            <button
                                onClick={() => { setQuery(''); setFilter('all'); }}
                                className="mt-3 h-9 px-4 rounded-xl bg-indigo-600 text-white text-[12px] font-bold"
                            >
                                Reset filters
                            </button>
                        </div>
                    )}

                    {/* Groups */}
                    {grouped.map(([pillar, items]) => {
                        const isCollapsed = collapsed[pillar];
                        const done = items.filter((r) => r.is_target_reached).length;
                        const pct = items.length > 0 ? Math.round((done / items.length) * 100) : 0;
                        return (
                            <section
                                key={pillar}
                                className="rounded-2xl bg-white dark:bg-[#161b22] border border-border overflow-hidden"
                            >
                                <button
                                    onClick={() =>
                                        setCollapsed((prev) => ({ ...prev, [pillar]: !prev[pillar] }))
                                    }
                                    className="w-full text-left px-3 py-2.5 flex items-center gap-2 active:bg-muted/30"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[12px] font-bold truncate">{pillar}</p>
                                        <p className="text-[10px] text-muted-foreground tabular-nums">
                                            {done}/{items.length} · {pct}%
                                        </p>
                                    </div>
                                    <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden shrink-0">
                                        <div
                                            className="h-full bg-indigo-500 transition-all"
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
                                    <div className="border-t border-border divide-y divide-border">
                                        {items.map((it) => {
                                            const status = STATUS_PILL[it.status] ?? STATUS_PILL.not_started;
                                            const StatusIcon = status.Icon;
                                            const pctRow =
                                                it.recommended_target > 0
                                                    ? Math.min(
                                                        100,
                                                        Math.round((it.unique_attempted / it.recommended_target) * 100)
                                                    )
                                                    : 0;
                                            return (
                                                <button
                                                    key={it.entry_id}
                                                    onClick={() =>
                                                        navigate(`/quiz?unit=${encodeURIComponent(it.unit)}`)
                                                    }
                                                    className="w-full text-left px-3 py-2.5 flex items-center gap-2
                                     active:bg-muted/30 transition-colors"
                                                >
                                                    <span
                                                        className={`w-1.5 h-6 rounded-full shrink-0 ${PRIORITY_DOT[it.priority] ?? 'bg-slate-400'
                                                            }`}
                                                        title={it.priority}
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-[13px] font-semibold truncate">
                                                            {it.quiz_title}
                                                        </p>
                                                        <div className="flex items-center gap-2 mt-1">
                                                            <div className="flex-1 h-1 rounded-full bg-muted overflow-hidden">
                                                                <div
                                                                    className={`h-full rounded-full transition-all ${it.is_mastered
                                                                        ? 'bg-amber-500'
                                                                        : it.is_target_reached
                                                                            ? 'bg-emerald-500'
                                                                            : 'bg-indigo-500'
                                                                        }`}
                                                                    style={{ width: `${pctRow}%` }}
                                                                />
                                                            </div>
                                                            <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                                                                {it.unique_attempted}/{it.recommended_target}
                                                            </span>
                                                            <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                                                                {it.accuracy_pct}%
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <span
                                                        className={`shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${status.cls}`}
                                                    >
                                                        <StatusIcon className="w-2.5 h-2.5" />
                                                        {status.label}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>
                        );
                    })}

                    <div className="h-4" />
                </div>
            </main>
        </div>
    );
}