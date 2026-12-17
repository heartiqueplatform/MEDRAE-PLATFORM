import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { cachedSurvivalService } from "../../lib/services/survivalService";
import { HousingCard } from "../../components/survival-hub/HousingCard";
import { HousingCardSkeleton } from "../../components/survival-hub/HousingCardSkeleton";
import { ChevronLeft, Filter, Plus, Search } from "lucide-react";
import SmartSelect from "@/components/ui/SmartSelect";
import { toast } from "sonner";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";

function tap(type: "light" | "success" | "warning" = "light") {
    try {
        playSound("ui-tap");
    } catch {
        /* ignore */
    }
    if (type === "success") haptic([15, 30, 15]);
    else if (type === "warning") haptic(40);
    else haptic(12);
}

const GRID_CLASSES =
    "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3";

const cardVariant = {
    hidden: { opacity: 0, y: 6 },
    show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] } },
} as const;

type HousingRow = {
    id: string;
    name?: string | null;
    notes?: string | null;
    contact_name?: string | null;
    [key: string]: unknown;
};

type CenterOption = {
    id: string;
    name: string;
    county?: string | null;
};

const HousingPage = () => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const centerId = searchParams.get("centerId") || "";
    const hospitalId = searchParams.get("hospitalId") || "";
    const placementId = searchParams.get("placementId") || "";

    const [searchTerm, setSearchTerm] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [housing, setHousing] = useState<HousingRow[] | null>(null);
    const [centers, setCenters] = useState<CenterOption[]>([]);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const mountedRef = useRef(true);
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Track the current housing request to ignore stale responses when filters change fast.
    const housingReqIdRef = useRef(0);

    // Debounce search input 150ms.
    useEffect(() => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(searchTerm);
        }, 150);
        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, [searchTerm]);

    // Load housing whenever filters change. Cache-first via cachedSurvivalService.
    useEffect(() => {
        mountedRef.current = true;
        const reqId = ++housingReqIdRef.current;

        async function loadHousing() {
            try {
                const data = await cachedSurvivalService.getHousing({
                    centerId: centerId || undefined,
                    hospitalId: hospitalId || undefined,
                    placementId: placementId || undefined,
                });
                if (!mountedRef.current || reqId !== housingReqIdRef.current) return;
                setHousing((data || []) as HousingRow[]);
            } catch (err) {
                console.error("Failed to load housing:", err);
                if (!mountedRef.current || reqId !== housingReqIdRef.current) return;
                // Never wipe valid cache — keep previous data if we have it.
                setHousing((prev) => prev ?? []);
            }
        }
        loadHousing();

        return () => {
            mountedRef.current = false;
        };
    }, [centerId, hospitalId, placementId]);

    // Load exam centers for the filter dropdown. Cache-first via cachedSurvivalService.
    useEffect(() => {
        let cancelled = false;

        async function loadCenters() {
            try {
                const data = await cachedSurvivalService.getExamCenters();
                if (cancelled) return;
                setCenters((data || []) as CenterOption[]);
            } catch (err) {
                console.error("Failed to load centers:", err);
                // Leave centers as-is — dropdown will just show "All Kenya Centers".
            }
        }
        loadCenters();

        return () => {
            cancelled = true;
        };
    }, []);

    const selectedCenter = useMemo(
        () => centers.find((c) => c.id === centerId),
        [centers, centerId],
    );

    const displayHousing = useMemo(() => {
        if (!housing) return [];
        const q = debouncedSearch.trim().toLowerCase();
        if (!q) return housing;
        return housing.filter(
            (item) =>
                item.name?.toLowerCase().includes(q) ||
                item.notes?.toLowerCase().includes(q) ||
                item.contact_name?.toLowerCase().includes(q),
        );
    }, [housing, debouncedSearch]);

    const centerOptions = useMemo(
        () => [
            {
                id: "",
                name: "All Kenya Centers",
                subtext: "View all available housing",
            },
            ...centers.map((c) => ({
                id: c.id,
                name: c.name,
                subtext: c.county || "",
            })),
        ],
        [centers],
    );

    const handleDeleteHousing = useCallback(
        async (id: string) => {
            if (deletingId) return; // prevent double-tap
            tap("warning");
            setDeletingId(id);
            try {
                await cachedSurvivalService.deleteHousing(id);
                toast.success("Housing listing deleted");
                // Refetch from service — cache was invalidated by deleteHousing().
                const fresh = await cachedSurvivalService.getHousing({
                    centerId: centerId || undefined,
                    hospitalId: hospitalId || undefined,
                    placementId: placementId || undefined,
                });
                if (mountedRef.current) {
                    setHousing((fresh || []) as HousingRow[]);
                }
            } catch (error) {
                console.error("Error deleting housing:", error);
                toast.error("Failed to delete housing listing");
            } finally {
                if (mountedRef.current) setDeletingId(null);
            }
        },
        [deletingId, centerId, hospitalId, placementId],
    );

    const handleBack = useCallback(() => {
        tap();
        navigate("/survival-hub", { replace: true });
    }, [navigate]);

    const showSkeleton = housing === null;

    return (
        <div className="h-full w-full flex flex-col bg-slate-50 dark:bg-[#0d1117]">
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
                        Student housing
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate tabular-nums">
                        {showSkeleton
                            ? "Loading…"
                            : `${displayHousing.length} listing${displayHousing.length === 1 ? "" : "s"}`}
                    </p>
                </div>
            </header>

            {/* ── Body ────────────────────────────────────────── */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-7xl mx-auto px-4 py-4 pb-32 space-y-3 safe-bottom">
                    {/* Filter + search row */}
                    <div className="space-y-2">
                        <div className="flex items-center gap-1.5">
                            <div className="h-10 px-3 rounded-xl shrink-0
                                            bg-slate-100 dark:bg-white/[0.06]
                                            flex items-center gap-1.5
                                            text-[10px] font-bold uppercase tracking-wider
                                            text-slate-500 dark:text-slate-400">
                                <Filter className="h-3 w-3" />
                                Filter
                            </div>
                            <div className="flex-1 min-w-0">
                                <SmartSelect
                                    label=""
                                    categoryName="Center"
                                    placeholder="All Kenya Centers"
                                    options={centerOptions}
                                    value={centerId}
                                    onChange={(id) => {
                                        tap();
                                        setSearchParams(id ? { centerId: id } : {});
                                    }}
                                />
                            </div>
                        </div>

                        <div className="relative">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2
                                              h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search by name, owner, hospital…"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full h-11 rounded-xl border-0 outline-none
                                           bg-white dark:bg-[#161b22]
                                           pl-10 pr-3.5 text-sm
                                           text-slate-900 dark:text-white
                                           placeholder:text-slate-400 dark:placeholder:text-slate-500
                                           focus:ring-2 focus:ring-blue-500/40
                                           transition-shadow"
                                autoComplete="off"
                                style={{ touchAction: "manipulation" }}
                            />
                        </div>
                    </div>

                    {/* Active filter chip */}
                    {selectedCenter && (
                        <div className="flex items-center justify-between gap-2
                                        rounded-xl bg-blue-50 dark:bg-blue-400/10 p-3">
                            <p className="text-[11px] text-blue-700 dark:text-blue-300 leading-snug min-w-0">
                                Showing results for{" "}
                                <strong className="font-bold truncate">
                                    {selectedCenter.name}
                                </strong>
                            </p>
                            <button
                                onClick={() => {
                                    tap();
                                    setSearchParams({});
                                }}
                                className="shrink-0 h-7 px-2.5 rounded-lg
                                           bg-white dark:bg-white/[0.08]
                                           text-blue-700 dark:text-blue-400
                                           text-[10px] font-bold uppercase tracking-wider
                                           active:scale-[0.97] transition-transform"
                                style={{ touchAction: "manipulation" }}
                            >
                                Clear
                            </button>
                        </div>
                    )}

                    {/* Results */}
                    {showSkeleton ? (
                        <div className={GRID_CLASSES}>
                            {Array.from({ length: 8 }).map((_, i) => (
                                <HousingCardSkeleton key={i} />
                            ))}
                        </div>
                    ) : displayHousing.length > 0 ? (
                        <motion.div
                            initial="hidden"
                            animate="show"
                            variants={{
                                hidden: {},
                                show: { transition: { staggerChildren: 0.03 } },
                            }}
                            className={GRID_CLASSES}
                        >
                            {displayHousing.map((item) => (
                                <motion.div key={item.id} variants={cardVariant}>
                                    <HousingCard
                                        house={item}
                                        onDelete={handleDeleteHousing}
                                        isDeleting={deletingId === item.id}
                                    />
                                </motion.div>
                            ))}
                        </motion.div>
                    ) : (
                        <div className="rounded-2xl bg-white dark:bg-[#161b22] p-8 text-center space-y-3">
                            <div className="h-14 w-14 rounded-full
                                            bg-slate-100 dark:bg-white/[0.06]
                                            flex items-center justify-center mx-auto">
                                <Search className="h-6 w-6 text-slate-400 dark:text-slate-500" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                    {debouncedSearch ? "No matches" : "No housing yet"}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[260px] mx-auto leading-snug">
                                    {debouncedSearch
                                        ? `Nothing matches "${debouncedSearch}"`
                                        : "Be the first to add housing for this center."}
                                </p>
                            </div>
                            {(housing || []).length === 0 && (
                                <Link
                                    to="/survival-hub/add-housing"
                                    onClick={() => tap("success")}
                                    className="inline-flex items-center gap-1.5
                                               h-10 px-4 rounded-xl
                                               bg-blue-600 text-white
                                               text-[12px] font-bold
                                               active:scale-[0.97] transition-transform"
                                    style={{ touchAction: "manipulation" }}
                                >
                                    <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                                    Add first listing
                                </Link>
                            )}
                        </div>
                    )}
                </div>
            </main>

            {/* ── Floating add FAB ────────────────────────────── */}
            <Link
                to="/survival-hub/add-housing"
                onClick={() => tap("success")}
                aria-label="Add housing listing"
                className="fixed bottom-24 right-5 z-40
                           h-14 w-14 rounded-full
                           bg-blue-600 text-white
                           flex items-center justify-center
                           active:scale-[0.92] transition-transform"
                style={{
                    touchAction: "manipulation",
                    boxShadow: "0 8px 24px rgba(37,99,235,0.35)",
                }}
            >
                <Plus className="h-6 w-6" strokeWidth={2.5} />
            </Link>
        </div>
    );
};

export default HousingPage;