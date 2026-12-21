// src/hooks/useFollowingList.ts
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { onFollowChanged } from "@/hooks/useFollow";

const CACHE_PREFIX = "medrae:following_list:";
const TTL_MS = 10 * 60 * 1000; // 10 min

interface CacheShape {
    ids: string[];
    ts: number;
}

function readCache(userId: string): Set<string> | null {
    try {
        const raw = localStorage.getItem(CACHE_PREFIX + userId);
        if (!raw) return null;
        const { ids, ts } = JSON.parse(raw) as CacheShape;
        // Offline: trust stale cache. Better than empty set.
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            return new Set(ids);
        }
        if (Date.now() - ts < TTL_MS) return new Set(ids);
        return null;
    } catch {
        return null;
    }
}

function readCacheAnyAge(userId: string): Set<string> | null {
    try {
        const raw = localStorage.getItem(CACHE_PREFIX + userId);
        if (!raw) return null;
        const { ids } = JSON.parse(raw) as CacheShape;
        return new Set(ids);
    } catch {
        return null;
    }
}

function writeCache(userId: string, ids: Iterable<string>) {
    try {
        const payload: CacheShape = { ids: Array.from(ids), ts: Date.now() };
        localStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(payload));
    } catch {
        // quota — ignore
    }
}

export function useFollowingList() {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    // Live set — updates optimistically on follow/unfollow (drives the
    // FollowButton label).
    const [ids, setIds] = useState<Set<string>>(() => {
        if (!userId) return new Set();
        return readCache(userId) ?? new Set();
    });

    // Snapshot — used by the Challenge list sort and tab filters. Updates
    // ONLY when fetchFresh() lands (mount / focus / manual refresh). Follow
    // and unfollow do NOT touch it → rows do not jump while the user is
    // looking at the list. The list re-sorts on the next fresh open / focus
    // / Update tap.
    const [sortIds, setSortIds] = useState<Set<string>>(() =>
        !userId ? new Set() : (readCache(userId) ?? new Set())
    );

    const [loading, setLoading] = useState<boolean>(
        !userId ? false : !readCache(userId)
    );

    const inFlightRef = useRef(false);

    const mutateIds = useCallback(
        (updater: (prev: Set<string>) => Set<string>) => {
            setIds((prev) => {
                const next = updater(prev);
                if (next === prev) return prev;
                if (next.size === prev.size) {
                    let same = true;
                    next.forEach((v) => {
                        if (!prev.has(v)) same = false;
                    });
                    if (same) return prev;
                }
                return next;
            });
        },
        []
    );

    const fetchFresh = useCallback(async () => {
        if (!userId || inFlightRef.current) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;

        inFlightRef.current = true;
        try {
            const { data, error } = await supabase
                .from("user_connections")
                .select("following_id")
                .eq("follower_id", userId);

            if (error) throw error;

            const fresh = new Set<string>(
                (data ?? []).map((r: { following_id: string }) => r.following_id)
            );
            setIds(fresh);
            setSortIds(fresh);   // snapshot updates here
            writeCache(userId, fresh);
        } catch (err) {
            console.warn("[useFollowingList] fetch failed:", err);
        } finally {
            inFlightRef.current = false;
            setLoading(false);
        }
    }, [userId]);

    // Initial load
    useEffect(() => {
        if (!userId) {
            setIds(new Set());
            setSortIds(new Set());
            setLoading(false);
            return;
        }

        const cached = readCache(userId);
        if (cached) {
            setIds(cached);
            setSortIds(cached);
            setLoading(false);
        }

        fetchFresh();
    }, [userId, fetchFresh]);

    // React to toggles from anywhere in the app — OPTIMISTIC, NO NETWORK.
    // Updates the LIVE set only. The SNAPSHOT stays unchanged so rows do not
    // re-sort while the user is looking at the list.
    useEffect(() => {
        if (!userId) return;
        const off = onFollowChanged((targetUserId, following) => {
            let desired: boolean;
            if (following === null) {
                // Old-style event (no boolean). Fall back to reading the
                // target's cached follow status from useFollow's cache.
                try {
                    const raw = localStorage.getItem(
                        "medrae:follow_status:" + targetUserId
                    );
                    const parsed = raw ? JSON.parse(raw) : null;
                    desired = !!parsed?.data?.iFollow;
                } catch {
                    desired = false;
                }
            } else {
                desired = following;
            }

            mutateIds((prev) => {
                const has = prev.has(targetUserId);
                if (desired === has) return prev;
                const next = new Set(prev);
                if (desired) next.add(targetUserId);
                else next.delete(targetUserId);
                writeCache(userId, next);
                return next;
            });
        });
        return off;
    }, [userId, mutateIds]);

    // Focus / visibility → fresh fetch. This is the "fresh open" path — the
    // snapshot WILL update here, so the list re-sorts as requested.
    useEffect(() => {
        if (!userId) return;
        let debounce: ReturnType<typeof setTimeout> | null = null;
        const onFocus = () => {
            if (document.hidden) return;
            if (debounce) clearTimeout(debounce);
            debounce = setTimeout(() => {
                fetchFresh();
            }, 300);
        };
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onFocus);
        return () => {
            window.removeEventListener("focus", onFocus);
            document.removeEventListener("visibilitychange", onFocus);
            if (debounce) clearTimeout(debounce);
        };
    }, [userId, fetchFresh]);

    // Cross-tab sync: another tab toggled — read the cache and update both
    // the live set and the snapshot (this is a "fresh" event from the user's
    // point of view — the tab was in the background).
    useEffect(() => {
        if (!userId) return;
        const handler = (e: StorageEvent) => {
            if (e.key !== CACHE_PREFIX + userId) return;
            const cached = readCache(userId) ?? readCacheAnyAge(userId);
            if (cached) {
                setIds(cached);
                setSortIds(cached);
            }
        };
        window.addEventListener("storage", handler);
        return () => window.removeEventListener("storage", handler);
    }, [userId]);

    const isFollowing = useCallback(
        (targetUserId: string) => ids.has(targetUserId),
        [ids]
    );

    const sortFollowing = useCallback(
        (targetUserId: string) => sortIds.has(targetUserId),
        [sortIds]
    );

    return {
        following: ids,
        isFollowing,
        sortFollowing,
        sortIds,
        loading,
        refresh: fetchFresh,
    };
}