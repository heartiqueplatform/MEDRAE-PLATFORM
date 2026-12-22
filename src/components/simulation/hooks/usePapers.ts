// src/components/simulation/hooks/usePapers.ts
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import {
    getCachedPremium,
    resolveSubscription,
    subscribeToSubscription,
} from "@/lib/subscription";
import {
    readPapersCache,
    writePapersCache,
    papersAreFresh,
    readProfileCache,
    writeProfileCache,
    readPapersStatsCache,
    writePapersStatsCache,
} from "../cache";
import type { ProfileRow, SimulationPaper, PaperStats } from "../types";
import { fetchPaperStats } from "./paperReactions";

const papersInFlight = new Map<string, Promise<SimulationPaper[] | null>>();

async function fetchPapersFromServer(uid: string): Promise<SimulationPaper[] | null> {
    const existing = papersInFlight.get(uid);
    if (existing) return existing;

    const p = (async (): Promise<SimulationPaper[] | null> => {
        try {
            const { data: papers, error } = await supabase
                .from("simulation_papers")
                .select("id, title, description, duration, is_free")
                .eq("is_active", true);
            if (error) throw error;
            if (!papers) return null;

            const { data: results } = await supabase
                .from("simulation_results")
                .select("paper_id")
                .eq("user_id", uid);
            const doneIds = new Set((results || []).map((r) => r.paper_id));

            return papers.map((p: any) => ({
                ...p,
                is_done: doneIds.has(p.id),
            })) as SimulationPaper[];
        } catch (err) {
            console.error("[usePapers] fetch failed:", err);
            return null;
        } finally {
            papersInFlight.delete(uid);
        }
    })();

    papersInFlight.set(uid, p);
    return p;
}

async function fetchProfileOnly(uid: string): Promise<ProfileRow | null> {
    try {
        const { data, error } = await supabase
            .from("profiles")
            .select("name, email, institution, course, county, phone, subscription, role")
            .eq("user_id", uid)
            .single();
        if (error) throw error;
        if (!data) return null;
        writeProfileCache(uid, data as ProfileRow);
        return data as ProfileRow;
    } catch (err) {
        console.error("[usePapers] profile fetch failed:", err);
        return null;
    }
}

export function usePapers() {
    const { user } = useAuth();
    const { isOnline } = useConnectivity();
    const [papers, setPapers] = useState<SimulationPaper[]>([]);
    const [profile, setProfile] = useState<ProfileRow | null>(null);
    const [isPremium, setIsPremium] = useState<boolean | null>(() =>
        getCachedPremium(user?.id)
    );
    const [loading, setLoading] = useState(true);
    const [statsMap, setStatsMap] = useState<Record<string, PaperStats>>({});
    const aliveRef = useRef(true);

    useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
    }, []);

    /* live subscription updates */
    useEffect(() => {
        const unsub = subscribeToSubscription((snap) => {
            if (!aliveRef.current) return;
            if (snap.userId && user?.id && snap.userId !== user.id) return;
            setIsPremium(snap.isPremium);
        });
        return unsub;
    }, [user?.id]);

    /* re-seed premium on user switch */
    useEffect(() => {
        if (!user?.id) {
            setIsPremium(null);
            return;
        }
        setIsPremium(getCachedPremium(user.id));
    }, [user?.id]);

    /* seed stats from cache on user switch */
    useEffect(() => {
        if (!user?.id) {
            setStatsMap({});
            return;
        }
        const cached = readPapersStatsCache(user.id);
        if (cached) setStatsMap(cached.data);
    }, [user?.id]);

    /* fetch stats for the given paper ids */
    const loadStats = useCallback(async (paperIds: string[], uid: string) => {
        if (paperIds.length === 0) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        try {
            const fresh = await fetchPaperStats(paperIds, uid);
            if (!aliveRef.current) return;
            setStatsMap((prev) => {
                const merged = { ...prev, ...fresh };
                writePapersStatsCache(uid, merged);
                return merged;
            });
        } catch { /* ignore — keep previous */ }
    }, []);

    const refreshStats = useCallback(async (paperId: string) => {
        if (!user?.id) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        try {
            const fresh = await fetchPaperStats([paperId], user.id);
            if (!aliveRef.current) return;
            setStatsMap((prev) => {
                const merged = { ...prev, ...fresh };
                writePapersStatsCache(user.id, merged);
                return merged;
            });
        } catch { /* ignore */ }
    }, [user?.id]);

    const load = useCallback(
        async (opts?: { force?: boolean }) => {
            const uid = user?.id;
            if (!uid) {
                if (aliveRef.current) setLoading(false);
                return;
            }

            const cachedPapers = readPapersCache(uid);
            if (cachedPapers) {
                if (aliveRef.current) {
                    setPapers(cachedPapers.data);
                    setLoading(false);
                }
                // hydrate stats in background
                const ids = cachedPapers.data.map((p) => p.id);
                void loadStats(ids, uid);
                if (papersAreFresh(cachedPapers) && !opts?.force) {
                    resolveSubscription(uid, { force: opts?.force })
                        .then((snap) => {
                            if (aliveRef.current) setIsPremium(snap.isPremium);
                        })
                        .catch(() => { });
                    return;
                }
                if (!isOnline) return;
            } else {
                if (aliveRef.current) setLoading(true);
            }

            const cachedProfile = readProfileCache(uid);
            if (cachedProfile && aliveRef.current) setProfile(cachedProfile.data);

            if (!isOnline) {
                if (aliveRef.current) setLoading(false);
                return;
            }

            const [freshPapers, freshProfile, subSnap] = await Promise.all([
                fetchPapersFromServer(uid),
                fetchProfileOnly(uid),
                resolveSubscription(uid, { force: opts?.force }).catch(() => null),
            ]);

            if (!aliveRef.current) return;

            if (freshPapers) {
                setPapers(freshPapers);
                writePapersCache(uid, freshPapers);
                void loadStats(freshPapers.map((p) => p.id), uid);
            }
            if (freshProfile) setProfile(freshProfile);
            if (subSnap) setIsPremium(subSnap.isPremium);
            setLoading(false);
        },
        [user?.id, isOnline, loadStats]
    );

    useEffect(() => { load(); }, [load]);

    const markDone = useCallback(
        (paperId: string) => {
            setPapers((prev) =>
                prev.map((p) => (p.id === paperId ? { ...p, is_done: true } : p))
            );
            if (user?.id) {
                const current = readPapersCache(user.id);
                if (current) {
                    const next = current.data.map((p) =>
                        p.id === paperId ? { ...p, is_done: true } : p
                    );
                    writePapersCache(user.id, next);
                }
            }
        },
        [user?.id]
    );

    return {
        papers,
        profile,
        isPremium,
        loading,
        statsMap,
        refreshStats,
        reload: load,
        markDone,
    };
}