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
} from "../cache";
import type { ProfileRow, SimulationPaper } from "../types";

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
    const aliveRef = useRef(true);

    useEffect(() => {
        aliveRef.current = true;
        return () => {
            aliveRef.current = false;
        };
    }, []);

    // Live updates from lib/subscription.ts (single source of truth)
    useEffect(() => {
        const unsub = subscribeToSubscription((snap) => {
            if (!aliveRef.current) return;
            if (snap.userId && user?.id && snap.userId !== user.id) return;
            setIsPremium(snap.isPremium);
        });
        return unsub;
    }, [user?.id]);

    // When the user changes, re-seed premium from cache immediately
    useEffect(() => {
        if (!user?.id) {
            setIsPremium(null);
            return;
        }
        setIsPremium(getCachedPremium(user.id));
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
                if (papersAreFresh(cachedPapers) && !opts?.force) {
                    // Still resolve subscription (cheap, cached) so the
                    // premium gate is accurate without a papers refetch.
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
            if (cachedProfile && aliveRef.current) {
                setProfile(cachedProfile.data);
            }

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
            }
            if (freshProfile) setProfile(freshProfile);
            if (subSnap) setIsPremium(subSnap.isPremium);
            setLoading(false);
        },
        [user?.id, isOnline]
    );

    useEffect(() => {
        load();
    }, [load]);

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
        reload: load,
        markDone,
    };
}