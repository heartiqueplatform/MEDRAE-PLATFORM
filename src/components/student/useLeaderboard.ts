// src/components/student/useLeaderboard.ts
// Cache-first, offline-safe leaderboard hook.
//
// Two DIFFERENT loading flags:
//   loading    → true ONLY while there is genuinely nothing to show yet
//                (no cached data + a fetch is running). The modal uses this
//                for its skeleton. Should be false the moment any data
//                (cached or fresh) exists.
//   refreshing → true while a background refresh is in flight. The modal
//                does NOT use this for the skeleton. It just updates in
//                place when the refresh lands.
//
// This is what stops the modal from showing a skeleton on open when the
// hook happens to be refreshing in the background (poll / focus / online /
// open-modal). It fixes the "modal waits for response" lag.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

const LEADERBOARD_KEY = "leaderboard_fast";
const LEADERBOARD_TTL_MS = 60 * 1000;   // fresh window
const POLL_INTERVAL_MS = 60 * 1000;
const RPC_TIMEOUT_MS = 8000;

export type LeaderboardStudent = {
    userid?: string;
    user_id?: string;
    name?: string;
    avatar_url?: string | null;
    seen_count?: number;
    [k: string]: any;
};

type CacheEnvelope = { data: LeaderboardStudent[]; ts: number };

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
    return Promise.race([
        p,
        new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error("leaderboard-timeout")), ms)
        ),
    ]);
}

function readCache(): CacheEnvelope | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(LEADERBOARD_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        const data = Array.isArray(parsed) ? parsed : parsed?.data;
        const ts = Array.isArray(parsed) ? 0 : Number(parsed?.ts ?? 0);
        if (!Array.isArray(data)) return null;
        return { data, ts };
    } catch {
        return null;
    }
}

function writeCache(data: LeaderboardStudent[]) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            LEADERBOARD_KEY,
            JSON.stringify({ data, ts: Date.now() })
        );
    } catch { /* quota */ }
}

function studentId(s: LeaderboardStudent): string | undefined {
    return s.userid ?? s.user_id;
}

export function useLeaderboard(userId: string | null | undefined) {
    const initialRef = useRef<CacheEnvelope | null>(readCache());
    const [topStudents, setTopStudents] = useState<LeaderboardStudent[]>(
        () => initialRef.current?.data ?? []
    );

    // `loading` is ONLY true when there is nothing to show AND a fetch is
    // in flight. Once any data exists (cached or fresh), it stays false.
    const [loading, setLoading] = useState<boolean>(false);

    // `refreshing` is true while a background fetch is in flight. The modal
    // should NOT use this for the skeleton.
    const [refreshing, setRefreshing] = useState<boolean>(false);

    const [updatedAt, setUpdatedAt] = useState<number | null>(
        () => (initialRef.current?.ts ? initialRef.current.ts : null)
    );

    const [celebrationRank, setCelebrationRank] = useState<number | null>(null);
    const prevMyRankRef = useRef<number | null>(null);

    const inFlightRef = useRef(false);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    const isCacheFresh = useCallback(() => {
        const c = readCache();
        if (!c) return false;
        return Date.now() - c.ts < LEADERBOARD_TTL_MS;
    }, []);

    const fetchLeaderboard = useCallback(
        async (opts?: { silent?: boolean }) => {
            if (!userId) return;
            const silent = opts?.silent ?? false;

            // Offline → keep cache, never hit network, never show a skeleton.
            if (isOffline()) {
                if (mountedRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
                return;
            }

            // Deduplicate concurrent fetches.
            if (inFlightRef.current) return;

            // Silent (poll/focus/open-with-cache) → skip if fresh.
            if (silent && isCacheFresh()) {
                if (mountedRef.current) setLoading(false);
                return;
            }

            inFlightRef.current = true;
            const hasData = (readCache()?.data?.length ?? 0) > 0;

            if (mountedRef.current) {
                // Only mark `loading` if there is literally nothing to show.
                if (!hasData) setLoading(true);
                setRefreshing(true);
            }

            try {
                const { data, error } = await withTimeout(
                    Promise.resolve(supabase.rpc("get_leaderboard_v2")),
                    RPC_TIMEOUT_MS
                );
                if (error) throw error;
                if (!mountedRef.current) return;
                if (!Array.isArray(data)) return;
                if (data.length === 0) return;

                setTopStudents(data);
                writeCache(data);
                setUpdatedAt(Date.now());

                try {
                    const dd = localStorage.getItem("dashboardData");
                    if (dd) {
                        const p = JSON.parse(dd);
                        p.topStudents = data;
                        localStorage.setItem("dashboardData", JSON.stringify(p));
                    }
                } catch { /* ignore */ }

                const myIdx = data.findIndex(
                    (s: LeaderboardStudent) => studentId(s) === userId
                );
                const myRank = myIdx !== -1 ? myIdx + 1 : null;
                if (myRank && myRank <= 3 && myRank !== prevMyRankRef.current) {
                    prevMyRankRef.current = myRank;
                    setCelebrationRank(myRank);
                }
            } catch (err) {
                if (!isOffline()) {
                    console.error("Leaderboard Error:", err);
                }
            } finally {
                inFlightRef.current = false;
                if (mountedRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        },
        [userId, isCacheFresh]
    );

    // Mount + poll + focus + online.
    useEffect(() => {
        if (!userId) return;

        const hasCache = (readCache()?.data?.length ?? 0) > 0;
        fetchLeaderboard({ silent: hasCache });

        const onFocus = () => {
            if (!document.hidden) fetchLeaderboard({ silent: true });
        };
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onFocus);

        const id = setInterval(() => {
            if (!document.hidden) fetchLeaderboard({ silent: true });
        }, POLL_INTERVAL_MS);

        const onOnline = () => fetchLeaderboard({ silent: true });
        window.addEventListener("online", onOnline);

        return () => {
            window.removeEventListener("focus", onFocus);
            document.removeEventListener("visibilitychange", onFocus);
            window.removeEventListener("online", onOnline);
            clearInterval(id);
        };
    }, [userId, fetchLeaderboard]);

    const clearCelebration = useCallback(() => setCelebrationRank(null), []);

    return {
        topStudents,
        loading,       // use for skeleton ONLY
        refreshing,    // NOT for skeleton — informational
        updatedAt,
        celebrationRank,
        clearCelebration,
        refresh: fetchLeaderboard,
    };
}

export default useLeaderboard;