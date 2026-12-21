import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { STREAK_TTL_MS, FETCH_TIMEOUT_MS } from "../constants";
import { readCachedStreak, readCachedBest, saveStreakToCache } from "../storage";
import { quickOnlineCheck, realReachabilityCheck } from "./useOnlineStatus";

const withTimeout = <T,>(p: PromiseLike<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("timeout")), ms);
        Promise.resolve(p).then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); }
        );
    });

export function useStreakData(userId: string | undefined) {
    const initialStreak = (() => {
        const c = readCachedStreak(userId);
        return c && Date.now() - c.ts < STREAK_TTL_MS ? c.streakValue : null;
    })();

    const initialBest = (() => {
        const c = readCachedBest(userId);
        return c && Date.now() - c.ts < STREAK_TTL_MS ? c.bestValue : null;
    })();

    const [streak, setStreak] = useState<number | null>(initialStreak);
    const [bestStreak, setBestStreak] = useState<number | null>(initialBest);
    const mounted = useRef(true);

    // Re-seed when the account changes on this device
    useEffect(() => {
        if (!userId) {
            setStreak(null);
            setBestStreak(null);
            return;
        }
        const s = readCachedStreak(userId);
        const b = readCachedBest(userId);
        setStreak(s && Date.now() - s.ts < STREAK_TTL_MS ? s.streakValue : null);
        setBestStreak(b && Date.now() - b.ts < STREAK_TTL_MS ? b.bestValue : null);
    }, [userId]);

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const fetchStreakData = useCallback(async (force = false) => {
        if (!userId) return;

        if (!force) {
            const s = readCachedStreak(userId);
            if (s && Date.now() - s.ts < STREAK_TTL_MS) {
                if (mounted.current) {
                    setStreak(s.streakValue);
                    const b = readCachedBest(userId);
                    if (b && typeof b.bestValue === "number") setBestStreak(b.bestValue);
                }
                return;
            }
        }

        if (!quickOnlineCheck()) return;
        const reachable = await realReachabilityCheck(1500);
        if (!reachable) return;

        try {
            const primary = supabase
                .from("user_streak_summary")
                .select("current_streak, best_streak")
                .eq("user_id", userId)
                .maybeSingle();

            const { data, error } = await withTimeout(primary, FETCH_TIMEOUT_MS);

            if (!error && data) {
                const cs = data.current_streak ?? 0;
                const cb = data.best_streak ?? cs;
                if (mounted.current) {
                    setStreak(cs);
                    setBestStreak(cb);
                    saveStreakToCache(cs, cb, userId);
                }
                return;
            }

            // Fallback only on missing table, not on any transient error
            const missingTable = !!error && (error as any).code === "PGRST205";
            if (!missingTable) return;

            const fallback = supabase
                .from("login_activity")
                .select("streak, best_streak")
                .eq("user_id", userId)
                .order("login_date", { ascending: false })
                .limit(1);

            const { data: fb, error: fbErr } = await withTimeout(fallback, FETCH_TIMEOUT_MS);
            if (!fbErr && fb && fb.length > 0) {
                const cs = fb[0].streak ?? 0;
                const cb = fb[0].best_streak ?? cs;
                if (mounted.current) {
                    setStreak(cs);
                    setBestStreak(cb);
                    saveStreakToCache(cs, cb, userId);
                }
            }
        } catch {
            console.warn("Streak fetch skipped");
        }
    }, [userId]);

    // Single refresh path for any caller that dispatches "streak-updated"
    useEffect(() => {
        const onUpdated = () => { fetchStreakData(true); };
        window.addEventListener("streak-updated", onUpdated);
        return () => window.removeEventListener("streak-updated", onUpdated);
    }, [fetchStreakData]);

    return { streak, bestStreak, fetchStreakData, initialStreak, initialBest };
}