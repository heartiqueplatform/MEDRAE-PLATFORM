// src/components/student/useSimulationPapers.ts
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import {
    readSimulationCache,
    writeSimulationCache,
    isSimulationCacheFresh,
    readSimulationStatsCache,
    writeSimulationStatsCache,
    isSimulationStatsCacheFresh,
    type SimulationPaper,
} from "./simulationStorage";
import { fetchPaperStats } from "@/components/simulation/hooks/paperReactions";
import type { PaperStats } from "@/components/simulation/types";

const PAPERS_COLS =
    "id, title, description, course, block, is_free, created_at, duration, image_url";

export interface SimulationPapersState {
    papers: SimulationPaper[];
    progress: Record<string, number>;
    loading: boolean;
    statsMap: Record<string, PaperStats>;
    refreshStats: (paperId: string) => Promise<void>;
    refresh: () => Promise<void>;
}

export function useSimulationPapers(userId: string | undefined): SimulationPapersState {
    const initial = readSimulationCache();

    const [papers, setPapers] = useState<SimulationPaper[]>(initial?.data ?? []);
    const [progress, setProgress] = useState<Record<string, number>>({});
    const [loading, setLoading] = useState<boolean>(() => (initial?.data?.length ?? 0) === 0);
    const [statsMap, setStatsMap] = useState<Record<string, PaperStats>>(() => {
        if (!userId) return {};
        return readSimulationStatsCache(userId)?.data ?? {};
    });

    const inFlightRef = useRef(false);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    /* Re-seed stats on user switch */
    useEffect(() => {
        if (!userId) {
            setStatsMap({});
            return;
        }
        const cached = readSimulationStatsCache(userId);
        if (cached) setStatsMap(cached.data as Record<string, PaperStats>);
    }, [userId]);

    const loadStats = useCallback(async (paperIds: string[], uid: string) => {
        if (paperIds.length === 0) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        try {
            const fresh = await fetchPaperStats(paperIds, uid);
            if (!mountedRef.current) return;
            setStatsMap((prev) => {
                const merged = { ...prev, ...fresh };
                writeSimulationStatsCache(uid, merged);
                return merged;
            });
        } catch { /* keep previous */ }
    }, []);

    const refreshStats = useCallback(async (paperId: string) => {
        if (!userId) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        try {
            const fresh = await fetchPaperStats([paperId], userId);
            if (!mountedRef.current) return;
            setStatsMap((prev) => {
                const merged = { ...prev, ...fresh };
                writeSimulationStatsCache(userId, merged);
                return merged;
            });
        } catch { /* ignore */ }
    }, [userId]);

    const refresh = useCallback(async () => {
        if (inFlightRef.current) return;

        const cached = readSimulationCache();
        if (cached && cached.data.length > 0) {
            setPapers(cached.data);
            setLoading(false);
        }

        // hydrate stats from cache / from server regardless of papers freshness
        if (userId) {
            const statsCached = readSimulationStatsCache(userId);
            if (statsCached) setStatsMap(statsCached.data as Record<string, PaperStats>);
            const ids = (cached?.data ?? []).map((p) => p.id);
            if (ids.length > 0 && (!statsCached || !isSimulationStatsCacheFresh(statsCached.ts))) {
                void loadStats(ids, userId);
            }
        }

        if (cached && isSimulationCacheFresh(cached.ts)) {
            setLoading(false);
            return;
        }

        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            setLoading(false);
            return;
        }

        inFlightRef.current = true;
        try {
            const { data: fetched, error } = await supabase
                .from("simulation_papers")
                .select(PAPERS_COLS)
                .eq("is_active", true)
                .order("created_at", { ascending: false });

            if (error) throw error;
            if (!fetched || fetched.length === 0) return;

            const attemptCountMap: Record<string, number> = {};
            const progressMap: Record<string, number> = {};

            if (userId) {
                try {
                    const { data: results } = await supabase
                        .from("simulation_results")
                        .select("paper_id, score, total_questions")
                        .eq("user_id", userId);

                    fetched.forEach((paper: any) => {
                        const pr = results?.filter((r) => r.paper_id === paper.id) || [];
                        attemptCountMap[paper.id] = pr.length;
                        if (pr.length > 0) {
                            const highest = Math.max(...pr.map((r) => r.score));
                            const total = paper.total_questions || 10;
                            progressMap[paper.id] = Math.round((highest / total) * 100);
                        } else {
                            progressMap[paper.id] = 0;
                        }
                    });
                } catch { /* keep previous progress */ }
            }

            const withAttempts: SimulationPaper[] = (fetched as any[]).map((p) => ({
                ...p,
                attempt_count: attemptCountMap[p.id] || p.attempt_count || 0,
            }));

            if (!mountedRef.current) return;
            setPapers(withAttempts);
            setProgress(progressMap);
            writeSimulationCache(withAttempts);

            // stats for the freshly-fetched list
            if (userId) {
                void loadStats(withAttempts.map((p) => p.id), userId);
            }
        } catch {
            // network failure — cache already painted
        } finally {
            inFlightRef.current = false;
            if (mountedRef.current) setLoading(false);
        }
    }, [userId, loadStats]);

    useEffect(() => { void refresh(); }, [refresh]);

    useEffect(() => {
        const onOnline = () => { void refresh(); };
        window.addEventListener("online", onOnline);
        return () => window.removeEventListener("online", onOnline);
    }, [refresh]);

    return { papers, progress, loading, statsMap, refreshStats, refresh };
}