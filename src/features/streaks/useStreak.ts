// src/features/streaks/useStreak.ts
// The one hook every streak UI should use. Cache-first, offline-safe,
// reconnect-refresh, restore-detection.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useConnectivity } from "@/context/ConnectivityContext";
import {
    readStreakCache, writeStreakCache, isStreakCacheFresh,
    readLastSeen, writeLastSeen,
    type StreakSnapshot,
} from "./storage";

export interface StreakState {
    current: number;
    best: number;
    lastLogin: string | null;
    loading: boolean;
    restored: boolean;   // true briefly after a restore is detected
    refresh: (force?: boolean) => Promise<void>;
}

export function useStreak(userId: string | undefined): StreakState {
    const { isOnline } = useConnectivity();
    const cached = readStreakCache();

    const [current, setCurrent] = useState<number>(cached?.current ?? 0);
    const [best, setBest] = useState<number>(cached?.best ?? 0);
    const [lastLogin, setLastLogin] = useState<string | null>(cached?.lastLogin ?? null);
    const [loading, setLoading] = useState<boolean>(() => !cached);
    const [restored, setRestored] = useState(false);

    const mountedRef = useRef(true);
    const inFlightRef = useRef(false);
    const restoreTimerRef = useRef<number | null>(null);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            if (restoreTimerRef.current !== null) {
                window.clearTimeout(restoreTimerRef.current);
            }
        };
    }, []);

    const refresh = useCallback(async (force = false) => {
        if (!userId) return;
        if (inFlightRef.current) return;

        const local = readStreakCache();
        if (local) {
            setCurrent(local.current);
            setBest(local.best);
            setLastLogin(local.lastLogin);
            setLoading(false);
        }
        if (!force && isStreakCacheFresh(local)) {
            setLoading(false);
            return;
        }
        if (!isOnline) {
            setLoading(false);
            return;
        }

        inFlightRef.current = true;
        try {
            const { data, error } = await supabase
                .from("user_streak_summary")
                .select("current_streak, best_streak, last_login")
                .eq("user_id", userId)
                .maybeSingle();

            if (error || !data) return;
            if (!mountedRef.current) return;

            const nextCurrent = data.current_streak ?? 0;
            const nextBest = data.best_streak ?? 0;
            const nextLast = data.last_login ?? null;

            // Restore detection: previous current < previous best, now current === best
            const prev = readLastSeen();
            const restoredNow =
                !!prev &&
                prev.currentStreak < prev.bestStreak &&
                nextCurrent >= nextBest &&
                nextBest > 0;

            if (restoredNow) {
                setRestored(true);
                if (restoreTimerRef.current !== null) {
                    window.clearTimeout(restoreTimerRef.current);
                }
                restoreTimerRef.current = window.setTimeout(() => {
                    if (mountedRef.current) setRestored(false);
                }, 8000);
            }

            writeLastSeen({ currentStreak: nextCurrent, bestStreak: nextBest });
            writeStreakCache({
                current: nextCurrent,
                best: nextBest,
                lastLogin: nextLast,
                ts: Date.now(),
            });

            setCurrent(nextCurrent);
            setBest(nextBest);
            setLastLogin(nextLast);
        } catch {
            // keep cache
        } finally {
            inFlightRef.current = false;
            if (mountedRef.current) setLoading(false);
        }
    }, [userId, isOnline]);

    useEffect(() => { refresh(false); }, [refresh]);

    useEffect(() => {
        if (isOnline) refresh(true);
    }, [isOnline, refresh]);

    return { current, best, lastLogin, loading, restored, refresh };
}