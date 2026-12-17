import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { cachedSurvivalService } from "../../lib/services/survivalService";
import { ExamCenterCard } from "../../components/survival-hub/ExamCenterCard";
import { ExamCenterCardSkeleton } from "../../components/survival-hub/ExamCenterCardSkeleton";
import { Search, ChevronLeft, MapPin } from "lucide-react";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";

function tap() {
    try {
        playSound("ui-tap");
    } catch {
        /* ignore */
    }
    haptic(12);
}

type Center = {
    id: string;
    name: string;
    county: string;
    town: string;
    venue_type: string;
    notes: string;
    map_link: string;
    created_by?: string | null;
    uploader?: { name?: string | null; avatar_url?: string | null } | null;
    [key: string]: unknown;
};

const cardVariant = {
    hidden: { opacity: 0, y: 6 },
    show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] } },
} as const;

const ExamCenters = () => {
    const navigate = useNavigate();
    const [centers, setCenters] = useState<Center[] | null>(null);
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [refreshing, setRefreshing] = useState(false);
    const mountedRef = useRef(true);
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Debounce search input 150ms — instant feel, saves re-renders on long lists.
    useEffect(() => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(search);
        }, 150);
        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, [search]);

    useEffect(() => {
        mountedRef.current = true;

        async function load() {
            try {
                const data = await cachedSurvivalService.getExamCenters();
                if (!mountedRef.current) return;
                setCenters((data || []) as Center[]);
            } catch (err) {
                console.error("Failed to load exam centers:", err);
                if (mountedRef.current) {
                    setCenters((prev) => prev ?? []);
                }
            } finally {
                if (mountedRef.current) setRefreshing(false);
            }
        }
        load();

        return () => {
            mountedRef.current = false;
        };
    }, []);

    const handleBack = useCallback(() => {
        tap();
        navigate("/survival-hub", { replace: true });
    }, [navigate]);

    const filteredCenters = useMemo(() => {
        if (!centers) return [];
        const q = debouncedSearch.trim().toLowerCase();
        if (!q) return centers;
        return centers.filter(
            (c) =>
                c.name?.toLowerCase().includes(q) ||
                c.county?.toLowerCase().includes(q),
        );
    }, [centers, debouncedSearch]);

    const showSkeleton = centers === null;

    return (
        <div className="fixed inset-0 flex flex-col bg-slate-50 dark:bg-[#0d1117]">
            {/* ── Header ──────────────────────────────────────── */}
            <header className="shrink-0 flex items-center gap-2 px-2 h-14
                               bg-white dark:bg-[#0d1117]
                               border-0
                               z-30 safe-top">
                <button
                    onClick={handleBack}
                    aria-label="Back to survival hub"
                    className="h-10 w-10 rounded-full flex items-center justify-center
                               text-slate-700 dark:text-slate-200
                               active:bg-slate-100 dark:active:bg-white/5
                               transition-colors"
                    style={{ touchAction: "manipulation" }}
                >
                    <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <div className="flex-1 min-w-0">
                    <h1 className="text-base font-bold leading-tight truncate
                                   text-slate-900 dark:text-white">
                        NCK exam centers
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate tabular-nums">
                        {showSkeleton
                            ? "Loading…"
                            : `${filteredCenters.length} venue${filteredCenters.length === 1 ? "" : "s"}`}
                    </p>
                </div>
                {refreshing && !showSkeleton && (
                    <div
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse mr-2"
                    />
                )}
            </header>

            {/* ── Body ────────────────────────────────────────── */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-3xl mx-auto px-4 py-4 pb-24 space-y-3 safe-bottom">
                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2
                                          h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search center or county…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full h-11 rounded-xl border-0 outline-none
                                       bg-white dark:bg-[#161b22]
                                       pl-10 pr-3.5 text-sm
                                       text-slate-900 dark:text-white
                                       placeholder:text-slate-400 dark:placeholder:text-slate-500
                                       focus:ring-2 focus:ring-blue-500/40
                                       transition-shadow"
                            style={{ touchAction: "manipulation" }}
                        />
                    </div>

                    {/* Results */}
                    {showSkeleton ? (
                        <div className="space-y-2">
                            {Array.from({ length: 3 }).map((_, i) => (
                                <ExamCenterCardSkeleton key={i} />
                            ))}
                        </div>
                    ) : filteredCenters.length > 0 ? (
                        <motion.div
                            initial="hidden"
                            animate="show"
                            variants={{
                                hidden: {},
                                show: { transition: { staggerChildren: 0.03 } },
                            }}
                            className="space-y-2"
                        >
                            {filteredCenters.map((center) => (
                                <motion.div key={center.id} variants={cardVariant}>
                                    <ExamCenterCard center={center} />
                                </motion.div>
                            ))}
                        </motion.div>
                    ) : (
                        <div className="rounded-2xl bg-white dark:bg-[#161b22] p-8 text-center space-y-3">
                            <div className="h-14 w-14 rounded-full
                                            bg-slate-100 dark:bg-white/[0.06]
                                            flex items-center justify-center mx-auto">
                                <MapPin className="h-6 w-6 text-slate-400 dark:text-slate-500" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                    {debouncedSearch ? "No matches" : "No centers yet"}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[260px] mx-auto leading-snug">
                                    {debouncedSearch
                                        ? `Nothing matches "${debouncedSearch}"`
                                        : "Check back soon — centers are added regularly."}
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
};

export default ExamCenters;