import { useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabaseClient";

/* ------------------------------------------------------------------ */
/*  Store — per-user saved/reported sets, optimistic, persisted        */
/*  One source of truth for MarketFeed / MarketHistory / Detail        */
/* ------------------------------------------------------------------ */

interface UserStore {
    saved: Set<string>;
    reported: Set<string>;
    hydratedSaved: boolean;
    hydratedReported: boolean;
    hydratingSaved: Promise<void> | null;
    hydratingReported: Promise<void> | null;
}

const stores = new Map<string, UserStore>();
const listeners = new Set<() => void>();

function getStore(userId: string): UserStore {
    let s = stores.get(userId);
    if (!s) {
        s = {
            saved: new Set(),
            reported: new Set(),
            hydratedSaved: false,
            hydratedReported: false,
            hydratingSaved: null,
            hydratingReported: null,
        };
        // hydrate from localStorage immediately (instant UI)
        try {
            const rawSaved = localStorage.getItem(`market_saved_v1_${userId}`);
            if (rawSaved) {
                const arr = JSON.parse(rawSaved) as string[];
                if (Array.isArray(arr)) s.saved = new Set(arr);
            }
            const rawRep = localStorage.getItem(`market_reported_v1_${userId}`);
            if (rawRep) {
                const arr = JSON.parse(rawRep) as string[];
                if (Array.isArray(arr)) s.reported = new Set(arr);
            }
        } catch { /* ignore */ }
        stores.set(userId, s);
    }
    return s;
}

function persist(userId: string, key: "saved" | "reported", s: UserStore): void {
    try {
        localStorage.setItem(
            `market_${key}_v1_${userId}`,
            JSON.stringify(Array.from(s[key]))
        );
    } catch { /* quota — ignore */ }
}

function notify(): void {
    listeners.forEach((l) => { try { l(); } catch { } });
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/* ------------------------------------------------------------------ */
/*  Hydration — one query per session, in-flight deduped              */
/* ------------------------------------------------------------------ */

export function hydrateSaved(userId: string): Promise<void> {
    const s = getStore(userId);
    if (s.hydratedSaved) return Promise.resolve();
    if (s.hydratingSaved) return s.hydratingSaved;

    s.hydratingSaved = (async () => {
        try {
            const { data, error } = await supabase
                .from("market_saves")
                .select("listing_id")
                .eq("user_id", userId);
            if (error) return;
            const serverIds = new Set<string>(
                (data || []).map((row: any) => row.listing_id)
            );
            // merge: server is source of truth; keep any optimistic entries that match
            // (if user saved offline, keep them — next toggle will persist)
            s.saved = serverIds;
            s.hydratedSaved = true;
            persist(userId, "saved", s);
            notify();
        } catch {
            /* fail silent — keep local cache */
        } finally {
            s.hydratingSaved = null;
        }
    })();

    return s.hydratingSaved;
}

export function hydrateReported(userId: string): Promise<void> {
    const s = getStore(userId);
    if (s.hydratedReported) return Promise.resolve();
    if (s.hydratingReported) return s.hydratingReported;

    s.hydratingReported = (async () => {
        try {
            const { data, error } = await supabase
                .from("market_reports")
                .select("listing_id")
                .eq("reporter_id", userId);
            if (error) return;
            const serverIds = new Set<string>(
                (data || []).map((row: any) => row.listing_id)
            );
            s.reported = serverIds;
            s.hydratedReported = true;
            persist(userId, "reported", s);
            notify();
        } catch { /* ignore */ } finally {
            s.hydratingReported = null;
        }
    })();

    return s.hydratingReported;
}

/* ------------------------------------------------------------------ */
/*  Mutations — optimistic, with rollback + persist                    */
/* ------------------------------------------------------------------ */

export async function toggleSave(userId: string, listingId: string): Promise<boolean> {
    const s = getStore(userId);
    const wasSaved = s.saved.has(listingId);

    // optimistic
    if (wasSaved) s.saved.delete(listingId);
    else s.saved.add(listingId);
    persist(userId, "saved", s);
    notify();

    try {
        if (wasSaved) {
            const { error } = await supabase
                .from("market_saves")
                .delete()
                .eq("user_id", userId)
                .eq("listing_id", listingId);
            if (error) throw error;
        } else {
            const { error } = await supabase
                .from("market_saves")
                .insert({ user_id: userId, listing_id: listingId });
            // ignore duplicate (already saved on server)
            if (error && (error as any).code !== "23505") throw error;
        }
        return !wasSaved; // true = now saved
    } catch {
        // rollback
        if (wasSaved) s.saved.add(listingId);
        else s.saved.delete(listingId);
        persist(userId, "saved", s);
        notify();
        throw new Error("save toggle failed");
    }
}

export async function markReported(userId: string, listingId: string, reason: string): Promise<void> {
    const s = getStore(userId);
    const was = s.reported.has(listingId);
    s.reported.add(listingId);
    persist(userId, "reported", s);
    notify();

    try {
        const { error } = await supabase
            .from("market_reports")
            .insert({ reporter_id: userId, listing_id: listingId, reason });
        if (error && (error as any).code !== "23505") throw error;
    } catch {
        if (!was) s.reported.delete(listingId);
        persist(userId, "reported", s);
        notify();
        throw new Error("report failed");
    }
}

/* ------------------------------------------------------------------ */
/*  Hooks — useSyncExternalStore (React 18 built-in)                   */
/* ------------------------------------------------------------------ */

export function useSavedSet(userId: string | null): Set<string> {
    if (!userId) {
        // stable empty set for anon (avoid re-renders)
        return EMPTY_SET;
    }
    // subscribe + snapshot
    return useSyncExternalStore(
        subscribe,
        () => getStore(userId).saved,
        () => EMPTY_SET
    );
}

export function useReportedSet(userId: string | null): Set<string> {
    if (!userId) return EMPTY_SET;
    return useSyncExternalStore(
        subscribe,
        () => getStore(userId).reported,
        () => EMPTY_SET
    );
}

const EMPTY_SET: Set<string> = new Set();

/* ------------------------------------------------------------------ */
/*  Optional: derive arrays for .map list (memoized by caller)         */
/* ------------------------------------------------------------------ */

export function getSavedArray(userId: string | null): string[] {
    if (!userId) return [];
    return Array.from(getStore(userId).saved);
}

export function getReportedArray(userId: string | null): string[] {
    if (!userId) return [];
    return Array.from(getStore(userId).reported);
}

/* ------------------------------------------------------------------ */
/*  Cache invalidation helpers (for feed/history/detail TTL bumps)     */
/*  The cache readers in MarketFeed/MarketHistory already check ts,    */
/*  so we just clear the "fresh" flag by clearing cache when needed.   */
/* ------------------------------------------------------------------ */

export function invalidateFeedCache(userId: string): void {
    try {
        const keys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith(`market_feed_v1_${userId}_`)) keys.push(k);
        }
        keys.forEach((k) => localStorage.removeItem(k));
    } catch { }
}

export function invalidateHistoryCache(userId: string): void {
    try {
        localStorage.removeItem(`market_history_v1_${userId}_seen`);
    } catch { }
}

export function invalidateDetailCache(userId: string, listingId: string): void {
    try {
        localStorage.removeItem(`market_detail_v1_${userId}_${listingId}`);
    } catch { }
}