// src/pages/contribute/components/UnitPickerStep.tsx

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
    Search, Check, BookOpen, ClipboardCheck, RefreshCw,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@supabase/auth-helpers-react";
import { playSound } from "@/lib/soundManager";
import type { UnitOption } from "../types";

interface Props {
    selectedQuizId: string | null;
    onSelect: (quizId: string) => void;
    onCommitted?: (quizId: string) => void;
}

interface ExtendedUnit extends UnitOption {
    is_nsc: boolean;
    paper: string;
    paperNumber: number;
}

type FilterKey =
    | "all" | "medrae" | "nsc" | "paper1" | "paper2"
    | "paper1a" | "practice" | "nclex" | "fun";

interface FilterDef {
    key: FilterKey;
    label: string;
    matches: (u: ExtendedUnit) => boolean;
}

const FILTERS: FilterDef[] = [
    { key: "all", label: "All", matches: () => true },
    { key: "medrae", label: "Medrae", matches: (u) => !u.is_nsc },
    { key: "nsc", label: "NSC", matches: (u) => u.is_nsc },
    { key: "paper1", label: "Paper 1", matches: (u) => !u.is_nsc && u.paperNumber === 1 },
    { key: "paper2", label: "Paper 2", matches: (u) => !u.is_nsc && u.paperNumber === 2 },
    { key: "paper1a", label: "Paper 1A", matches: (u) => !u.is_nsc && u.paperNumber === 5 },
    { key: "practice", label: "Practice", matches: (u) => !u.is_nsc && u.paperNumber === 4 },
    { key: "nclex", label: "NCLEX", matches: (u) => !u.is_nsc && u.paperNumber === 99 },
    { key: "fun", label: "Fun", matches: (u) => !u.is_nsc && u.paperNumber === 1.5 },
];

/* ── Cache ── */
const CACHE_KEY = "contribute_units_cache_v2";
const FILTER_KEY = "contribute_units_filter_v1";
const CACHE_TTL = 60 * 60 * 1000;

interface CacheShape {
    userId: string;
    fetchedAt: number;
    units: ExtendedUnit[];
}

function readCache(userId: string): ExtendedUnit[] | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CacheShape;
        if (parsed.userId !== userId) return null;
        if (Date.now() - parsed.fetchedAt > CACHE_TTL) return null;
        return parsed.units;
    } catch { return null; }
}

function writeCache(userId: string, units: ExtendedUnit[]) {
    try {
        const payload: CacheShape = { userId, fetchedAt: Date.now(), units };
        localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch { /* ignore */ }
}

function clearCache() {
    try { localStorage.removeItem(CACHE_KEY); } catch { /* ignore */ }
}

function readFilter(): FilterKey {
    if (typeof window === "undefined") return "all";
    try {
        const v = localStorage.getItem(FILTER_KEY);
        if (v && FILTERS.some((f) => f.key === v)) return v as FilterKey;
    } catch { /* ignore */ }
    return "all";
}

function writeFilter(k: FilterKey) {
    try { localStorage.setItem(FILTER_KEY, k); } catch { /* ignore */ }
}

/* ── Helpers ── */
const getPaperFromUnitCode = (code: string): { paper: string; paperNumber: number } => {
    if (code.startsWith("MD")) return { paper: "Paper 1A: Medical-Surgical Nursing", paperNumber: 5 };
    if (code.startsWith("HNX2")) return { paper: "Paper 2", paperNumber: 2 };
    if (code.startsWith("HNX3")) return { paper: "Paper 3: NCLEX Mastery", paperNumber: 99 };
    if (code.startsWith("FP")) return { paper: "Practice Papers", paperNumber: 4 };
    if (code.startsWith("FUN")) return { paper: "Take a Break: Nursing Riddles", paperNumber: 1.5 };
    if (code.startsWith("HELP")) return { paper: "Help & Study Guides", paperNumber: 6 };
    return { paper: "Paper 1", paperNumber: 1 };
};

/* ── Component ── */
export function UnitPickerStep({ selectedQuizId, onSelect, onCommitted }: Props) {
    const user = useUser();
    const userId = user?.id ?? "anon";

    const [units, setUnits] = useState<ExtendedUnit[]>(() => readCache(userId) ?? []);
    const [loading, setLoading] = useState(() => readCache(userId) === null);
    const [query, setQuery] = useState("");
    const [refreshing, setRefreshing] = useState(false);
    const [activeFilter, setActiveFilter] = useState<FilterKey>(readFilter);

    const chipsRef = useRef<HTMLDivElement>(null);

    /* ── Fetch / cache ── */
    const loadUnits = async (force = false) => {
        if (!force) {
            const cached = readCache(userId);
            if (cached) { setUnits(cached); setLoading(false); return; }
        }
        setLoading(true);
        try {
            const { data, error } = await supabase
                .from("quizzes")
                .select("id, title, unit, unit_code, course, accent_color, question_count, is_public")
                .eq("is_active", true)
                .order("title");

            if (error) throw error;

            const mapped: ExtendedUnit[] = (data ?? []).map((q: any) => {
                const isNsc = q.course === "NSC";
                const code = q.unit_code ?? "";
                const routing = isNsc
                    ? { paper: "NSC Checklist", paperNumber: 0 }
                    : getPaperFromUnitCode(code);
                return {
                    id: q.id,
                    title: q.title,
                    unit: q.unit,
                    unit_code: q.unit_code,
                    course: q.course,
                    accent_color: q.accent_color,
                    question_count: q.question_count,
                    is_nsc: isNsc,
                    paper: routing.paper,
                    paperNumber: routing.paperNumber,
                };
            });

            setUnits(mapped);
            writeCache(userId, mapped);
        } catch (err) {
            console.warn("[UnitPicker] load failed:", err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => { loadUnits(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [userId]);

    const handleRefresh = async () => {
        setRefreshing(true);
        clearCache();
        await loadUnits(true);
    };

    /* ── Persist filter choice ── */
    useEffect(() => { writeFilter(activeFilter); }, [activeFilter]);

    /* ── Center active filter chip on change ── */
    useEffect(() => {
        const el = chipsRef.current;
        if (!el) return;
        const chip = el.querySelector<HTMLElement>(`[data-chip="${activeFilter}"]`);
        if (chip) chip.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }, [activeFilter]);

    /* ── Apply filter + search ── */
    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const filterDef = FILTERS.find((f) => f.key === activeFilter) ?? FILTERS[0];
        return units.filter((u) => {
            if (!filterDef.matches(u)) return false;
            if (!q) return true;
            return (
                u.title.toLowerCase().includes(q) ||
                (u.unit ?? "").toLowerCase().includes(q) ||
                (u.unit_code ?? "").toLowerCase().includes(q) ||
                (u.course ?? "").toLowerCase().includes(q)
            );
        });
    }, [units, activeFilter, query]);

    /* ── Counts per filter ── */
    const counts = useMemo(() => {
        const out: Record<FilterKey, number> = {} as any;
        for (const f of FILTERS) out[f.key] = units.filter(f.matches).length;
        return out;
    }, [units]);

    /* ── Handle pick ── */
    const handlePick = (id: string) => {
        playSound("ui-tap");
        onSelect(id);
        onCommitted?.(id);
    };

    return (
        <div className="space-y-4">
            {/* Search + refresh */}
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search units or NSC items…"
                        className="w-full h-11 pl-10 pr-3.5 rounded-xl
                                   bg-slate-100/70 dark:bg-[#0d1117]
                                   text-[13px] text-slate-900 dark:text-white
                                   placeholder:text-slate-400 dark:placeholder:text-slate-500
                                   outline-none transition-colors"
                    />
                </div>
                <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="h-11 w-11 rounded-xl shrink-0
                               bg-slate-100/70 dark:bg-[#0d1117]
                               flex items-center justify-center
                               active:scale-95 transition-transform disabled:opacity-50"
                    aria-label="Refresh unit list"
                >
                    <RefreshCw
                        className={`w-4 h-4 text-slate-600 dark:text-slate-400 ${refreshing ? "animate-spin" : ""}`}
                    />
                </button>
            </div>

            {/* Filter chips */}
            <div
                ref={chipsRef}
                className="flex gap-2 overflow-x-auto scrollbar-hide scroll-smooth
                           pb-1 -mx-4 px-4 select-none"
                style={{ WebkitOverflowScrolling: "touch" }}
            >
                {FILTERS.map((f) => {
                    const active = activeFilter === f.key;
                    const n = counts[f.key] ?? 0;
                    if (n === 0 && f.key !== "all" && f.key !== activeFilter) return null;
                    return (
                        <button
                            key={f.key}
                            type="button"
                            data-chip={f.key}
                            onClick={() => {
                                playSound("ui-tap");
                                setActiveFilter(f.key);
                            }}
                            className={`shrink-0 h-8 px-3.5 rounded-full
                                        text-[11.5px] font-bold whitespace-nowrap
                                        flex items-center gap-1.5
                                        transition-colors
                                        ${active
                                    ? "bg-blue-600 text-white"
                                    : "bg-slate-100/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300"
                                }`}
                            style={{ touchAction: "manipulation" }}
                        >
                            {f.label}
                            <span
                                className={`text-[10px] font-semibold tabular-nums
                                    ${active ? "text-white/80" : "text-slate-400 dark:text-slate-500"}`}
                            >
                                {n}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Result list */}
            {loading ? (
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 text-center py-8">
                    Loading units…
                </p>
            ) : filtered.length === 0 ? (
                <div className="text-center py-10 px-4">
                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {query
                            ? `No units match "${query}" in ${FILTERS.find(f => f.key === activeFilter)?.label}.`
                            : `No ${FILTERS.find(f => f.key === activeFilter)?.label} units yet.`}
                    </p>
                    {activeFilter !== "all" && (
                        <button
                            type="button"
                            onClick={() => setActiveFilter("all")}
                            className="mt-3 text-[11.5px] font-bold text-blue-600 dark:text-blue-400"
                        >
                            Show all units
                        </button>
                    )}
                </div>
            ) : (
                <div className="space-y-2">
                    {filtered.map((u) => (
                        <UnitRow
                            key={u.id}
                            unit={u}
                            active={u.id === selectedQuizId}
                            onPick={() => handlePick(u.id)}
                        />
                    ))}
                </div>
            )}

            {/* Confirmation footer */}
            {selectedQuizId && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3
                                flex items-center gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <p className="text-[11.5px] font-semibold text-emerald-800 dark:text-emerald-300">
                        Selected — continuing to questions…
                    </p>
                </div>
            )}
        </div>
    );
}

/* ── Row ── */
function UnitRow({
    unit,
    active,
    onPick,
}: {
    unit: ExtendedUnit;
    active: boolean;
    onPick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onPick}
            className={`w-full text-left rounded-xl p-3.5 transition-colors
                ${active
                    ? "bg-emerald-50 dark:bg-emerald-500/10"
                    : "bg-white dark:bg-[#161b22]"
                }`}
            style={{ touchAction: "manipulation" }}
        >
            <div className="flex items-center gap-2.5">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        {unit.is_nsc ? (
                            <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                            <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        )}
                        <p className="text-[12.5px] font-bold text-slate-900 dark:text-white truncate">
                            {unit.title}
                        </p>
                        {unit.is_nsc && (
                            <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider
                                             px-2 py-0.5 rounded-full
                                             bg-emerald-100 text-emerald-700
                                             dark:bg-emerald-400/10 dark:text-emerald-300">
                                NSC
                            </span>
                        )}
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-1">
                        {unit.course ?? "—"} · {unit.unit_code ?? "no code"} ·{" "}
                        {unit.question_count ?? 0} questions
                    </p>
                </div>
                {active && <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
            </div>
        </button>
    );
}