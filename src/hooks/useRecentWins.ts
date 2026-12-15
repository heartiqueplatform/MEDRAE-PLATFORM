import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";

export interface RecentWin {
    challenge_id: string;
    winner_id: string;
    winner_name: string;
    winner_username: string;
    winner_avatar: string | null;
    won_at: string;
}

const CACHE_KEY = "recent_duel_wins_v1";
const CACHE_TTL = 60 * 1000; // 1 min — this is a "live feed", keep it fresh

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

function readCache(): RecentWin[] | null {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return null;
        const { data, ts } = JSON.parse(raw);
        if (Date.now() - ts > CACHE_TTL) return null;
        return data;
    } catch { return null; }
}

function writeCache(data: RecentWin[]) {
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() }));
    } catch { /* ignore */ }
}

// ── TTL check ─────────────────────────────────────────────
// Single source of truth for freshness. Reads the cached ts
// (returns 0 if missing/corrupt) and compares to CACHE_TTL.
function isCacheFresh(): boolean {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (!raw) return false;
        const { ts } = JSON.parse(raw);
        return typeof ts === "number" && Date.now() - ts < CACHE_TTL;
    } catch {
        return false;
    }
}

export function useRecentWins() {
    const [wins, setWins] = useState<RecentWin[]>(() => readCache() ?? []);
    const [loading, setLoading] = useState(() => readCache() === null);

    // ✅ In-flight guard — prevents visibilitychange + interval overlap
    const inFlightRef = useRef(false);

    const refresh = useCallback(async (silent = false) => {
        // ✅ Offline → don't hit network. Keep whatever cache we have.
        if (isOffline()) {
            setLoading(false);
            return;
        }

        // ✅ TTL gate — on silent refresh, skip if cache is still fresh.
        //    Manual calls (silent=false) always run — that's the "force"
        //    path for the caller.
        if (silent && isCacheFresh()) return;

        // ✅ In-flight dedupe — one RPC at a time.
        if (inFlightRef.current) return;
        inFlightRef.current = true;

        if (!silent && readCache() === null) setLoading(true);
        try {
            const { data, error } = await supabase.rpc("get_recent_duel_wins", { lim: 10 });
            if (error) throw error;
            const list = (data ?? []) as RecentWin[];
            setWins(list);
            writeCache(list);
        } catch {
            /* keep cache */
        } finally {
            inFlightRef.current = false;
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Mount — silent if we have a fresh cache (TTL gate will skip).
        //         non-silent if cache is missing/stale so loading shows.
        refresh(isCacheFresh());

        const onVis = () => {
            if (document.visibilityState === "visible") refresh(true);
        };
        document.addEventListener("visibilitychange", onVis);

        const id = setInterval(() => refresh(true), 60_000);

        // ✅ Online → refresh if cache is stale (silent). Offline → no-op
        //    (the refresh itself also short-circuits, but this avoids the
        //    call overhead on every reconnect when cache is still fresh).
        const onOnline = () => refresh(true);
        window.addEventListener("online", onOnline);

        return () => {
            document.removeEventListener("visibilitychange", onVis);
            clearInterval(id);
            window.removeEventListener("online", onOnline);
        };
    }, [refresh]);

    return { wins, loading, refresh };
}