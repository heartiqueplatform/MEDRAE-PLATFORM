import { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { cachedSurvivalService } from "../../lib/services/survivalService";
import { HospitalCard } from "../../components/survival-hub/HospitalCard";
import { HospitalCardSkeleton } from "../../components/survival-hub/HospitalCardSkeleton";
import { AddHospitalModal } from "../../components/survival-hub/AddHospitalModal";
import { ChevronLeft, Search, Activity, Plus } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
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

type HospitalRow = {
    id: string;
    hospital_name?: string | null;
    hospital_type?: string | null;
    [key: string]: unknown;
};

const cardVariant = {
    hidden: { opacity: 0, y: 6 },
    show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: [0.32, 0.72, 0, 1] } },
} as const;

const HospitalsPage = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const [searchParams] = useSearchParams();

    const centerId = searchParams.get("centerId");
    const hospitalId = searchParams.get("hospitalId");
    const placementId = searchParams.get("placementId");

    const [searchQuery, setSearchQuery] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [hospitals, setHospitals] = useState<HospitalRow[] | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingHospital, setEditingHospital] = useState<any>(null);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const mountedRef = useRef(true);
    const reqIdRef = useRef(0);
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Debounce search 150ms.
    useEffect(() => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 150);
        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, [searchQuery]);

    const fetchHospitals = useCallback(async () => {
        const reqId = ++reqIdRef.current;
        try {
            const data = await cachedSurvivalService.getHospitals({
                centerId: centerId || undefined,
                hospitalId: hospitalId || undefined,
                placementId: placementId || undefined,
            });
            if (!mountedRef.current || reqId !== reqIdRef.current) return;
            setHospitals((data || []) as HospitalRow[]);
        } catch (err) {
            console.error("Failed to load hospitals:", err);
            if (!mountedRef.current || reqId !== reqIdRef.current) return;
            setHospitals((prev) => prev ?? []);
        }
    }, [centerId, hospitalId, placementId]);

    useEffect(() => {
        mountedRef.current = true;
        fetchHospitals();
        return () => {
            mountedRef.current = false;
        };
    }, [fetchHospitals]);

    const handleSaveHospital = useCallback(
        async (formData: any) => {
            if (saving) return;
            if (!user) {
                toast.error("Please log in first");
                return;
            }
            setSaving(true);
            try {
                if (editingHospital) {
                    await cachedSurvivalService.updateHospital(editingHospital.id, formData);
                    toast.success("Facility updated");
                } else {
                    await cachedSurvivalService.addHospital({
                        ...formData,
                        created_by: user.id,
                    });
                    toast.success("Facility added");
                }
                setIsModalOpen(false);
                setEditingHospital(null);
                // Cache was invalidated by the service; refetch fresh.
                await fetchHospitals();
            } catch (error: any) {
                console.error("Error saving hospital:", error);
                toast.error(error?.message || "Could not save facility");
            } finally {
                if (mountedRef.current) setSaving(false);
            }
        },
        [saving, user, editingHospital, fetchHospitals],
    );

    const handleDelete = useCallback(
        async (id: string) => {
            if (deletingId) return;
            setDeletingId(id);
            try {
                await cachedSurvivalService.deleteHospital(id);
                toast.success("Facility deleted");
                await fetchHospitals();
            } catch (error: any) {
                console.error("Error deleting hospital:", error);
                toast.error(error?.message || "Could not delete facility");
            } finally {
                if (mountedRef.current) setDeletingId(null);
            }
        },
        [deletingId, fetchHospitals],
    );

    const handleEdit = useCallback((hospital: any) => {
        tap();
        setEditingHospital(hospital);
        setIsModalOpen(true);
    }, []);

    const closeModal = useCallback(() => {
        setIsModalOpen(false);
        setEditingHospital(null);
    }, []);

    const handleBack = useCallback(() => {
        tap();
        navigate("/survival-hub", { replace: true });
    }, [navigate]);

    const filteredHospitals = useMemo(() => {
        if (!hospitals) return [];
        const q = debouncedSearch.trim().toLowerCase();
        if (!q) return hospitals;
        return hospitals.filter(
            (h) =>
                h.hospital_name?.toLowerCase().includes(q) ||
                h.hospital_type?.toLowerCase().includes(q),
        );
    }, [hospitals, debouncedSearch]);

    const showSkeleton = hospitals === null;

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
                        Nearby hospitals
                    </h1>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate tabular-nums">
                        {showSkeleton
                            ? "Loading…"
                            : `${filteredHospitals.length} facilit${filteredHospitals.length === 1 ? "y" : "ies"}`}
                    </p>
                </div>
            </header>

            {/* ── Body ────────────────────────────────────────── */}
            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                <div className="w-full max-w-3xl mx-auto px-4 py-4 pb-32 space-y-3 safe-bottom">
                    {/* Search */}
                    <div className="relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2
                                          h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
                        <input
                            type="text"
                            placeholder="Search hospital name or type…"
                            className="w-full h-11 rounded-xl border-0 outline-none
                                       bg-white dark:bg-[#161b22]
                                       pl-10 pr-3.5 text-sm
                                       text-slate-900 dark:text-white
                                       placeholder:text-slate-400 dark:placeholder:text-slate-500
                                       focus:ring-2 focus:ring-rose-500/40
                                       transition-shadow"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            style={{ touchAction: "manipulation" }}
                        />
                    </div>

                    {/* Results */}
                    {showSkeleton ? (
                        <div className="space-y-2">
                            {Array.from({ length: 4 }).map((_, i) => (
                                <HospitalCardSkeleton key={i} />
                            ))}
                        </div>
                    ) : filteredHospitals.length > 0 ? (
                        <motion.div
                            initial="hidden"
                            animate="show"
                            variants={{
                                hidden: {},
                                show: { transition: { staggerChildren: 0.03 } },
                            }}
                            className="space-y-2"
                        >
                            {filteredHospitals.map((h) => (
                                <motion.div key={h.id} variants={cardVariant}>
                                    <HospitalCard
                                        hospital={h}
                                        onEdit={handleEdit}
                                        onDelete={handleDelete}
                                        isDeleting={deletingId === h.id}
                                    />
                                </motion.div>
                            ))}
                        </motion.div>
                    ) : (
                        <div className="rounded-2xl bg-white dark:bg-[#161b22] p-8 text-center space-y-3">
                            <div className="h-14 w-14 rounded-full
                                            bg-rose-50 dark:bg-rose-400/10
                                            flex items-center justify-center mx-auto">
                                <Activity className="h-6 w-6 text-rose-600 dark:text-rose-400" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                    {debouncedSearch ? "No matches" : "No hospitals yet"}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[260px] mx-auto leading-snug">
                                    {debouncedSearch
                                        ? `Nothing matches "${debouncedSearch}"`
                                        : "Be the first to add a facility here."}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Safety notice */}
                    <div className="rounded-2xl bg-rose-50 dark:bg-rose-400/10 p-3 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider
                                      text-rose-700 dark:text-rose-400 leading-none">
                            Medical note
                        </p>
                        <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 leading-snug">
                            Carry your student ID and NCK clinical logbook when
                            visiting.
                        </p>
                    </div>
                </div>
            </main>

            {/* ── Floating add FAB ────────────────────────────── */}
            <button
                onClick={() => {
                    tap("success");
                    setIsModalOpen(true);
                }}
                aria-label="Add hospital"
                className="fixed right-5 z-40
                           h-14 w-14 rounded-full
                           bg-rose-600 text-white
                           flex items-center justify-center
                           active:scale-[0.92] transition-transform"
                style={{
                    touchAction: "manipulation",
                    bottom: "calc(1.5rem + env(safe-area-inset-bottom, 0px))",
                    boxShadow: "0 8px 24px rgba(225,29,72,0.35)",
                }}
            >
                <Plus className="h-6 w-6" strokeWidth={2.5} />
            </button>
            {/* ── Modal ───────────────────────────────────────── */}
            <AddHospitalModal
                isOpen={isModalOpen}
                onClose={closeModal}
                onSubmit={handleSaveHospital}
                centerId={centerId}
                initialData={editingHospital}
                loading={saving}
            />
        </div>
    );
};

export default HospitalsPage;