// src/pages/studentcoins/useWalletData.ts

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { toast } from "sonner";
import type { WalletPageData, Reward } from "./types";

// ── cache config ───────────────────────────────────────────
// Wallet is per-user data, so every cache key includes the userId.
// We also stash the last-seen userId in a small pointer key so the
// `useState` initializers can read the correct cache BEFORE auth
// resolves (useAuth() is async).
const CACHE_PREFIX = "wallet_page_v1_";
const LAST_UID_KEY = "wallet_page_last_uid";
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function isOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
}

function walletKey(uid: string) {
    return `${CACHE_PREFIX}${uid}`;
}

function readLastUid(): string | null {
    if (typeof window === "undefined") return null;
    try {
        return localStorage.getItem(LAST_UID_KEY);
    } catch {
        return null;
    }
}

function writeLastUid(uid: string) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(LAST_UID_KEY, uid);
    } catch { /* */ }
}

interface WalletCacheEnvelope {
    data: WalletPageData;
    rewards: Reward[];
    ts: number;
}

function readWalletCache(uid: string): WalletCacheEnvelope | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = localStorage.getItem(walletKey(uid));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as WalletCacheEnvelope;
        if (!parsed || !parsed.data) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeWalletCache(uid: string, envelope: Omit<WalletCacheEnvelope, "ts">) {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(
            walletKey(uid),
            JSON.stringify({ ...envelope, ts: Date.now() })
        );
        writeLastUid(uid);
    } catch { /* quota */ }
}

function clearWalletCache(uid: string) {
    if (typeof window === "undefined") return;
    try {
        localStorage.removeItem(walletKey(uid));
    } catch { /* */ }
}

function isFresh(ts: number): boolean {
    return Date.now() - ts < CACHE_TTL_MS;
}

export function useWalletData() {
    const { user } = useAuth();

    // ── Cache-first initializers ──────────────────────────
    // Read the last-known user's wallet from localStorage so the
    // page paints immediately. If the current user differs from
    // the cached uid, the mount effect will clear state and refetch.
    const initialCache = (() => {
        if (typeof window === "undefined") return null;
        const uid = readLastUid();
        if (!uid) return null;
        return readWalletCache(uid);
    })();

    const [loading, setLoading] = useState(() => !initialCache);
    const [refreshing, setRefreshing] = useState(false);
    const [data, setData] = useState<WalletPageData | null>(
        initialCache?.data ?? null
    );
    const [rewards, setRewards] = useState<Reward[]>(
        initialCache?.rewards ?? []
    );

    // Guard against setState after unmount / after a stale load
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    // In-flight guard — prevents Refresh tap racing with mount fetch
    const inFlightRef = useRef(false);

    // Track the current user id + last painted uid so a user switch
    // invalidates the cache-first state.
    const lastUidRef = useRef<string | null>(readLastUid());

    const load = useCallback(
        async (silent = false) => {
            // No user → bail, but *clear* the loading flag so the page
            // doesn't sit on the skeleton forever.
            if (!user?.id) {
                if (mountedRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
                return;
            }

            // ── 0. User-change safety ─────────────────────────
            // If the cached uid doesn't match the current user, wipe
            // the cache-first state so the old user's wallet never
            // shows to the new user.
            if (lastUidRef.current && lastUidRef.current !== user.id) {
                if (mountedRef.current) {
                    setData(null);
                    setRewards([]);
                    setLoading(true);
                }
                clearWalletCache(lastUidRef.current);
                lastUidRef.current = user.id;
            }

            // ── 1. Offline → keep cache, skip network ─────────
            if (isOffline()) {
                if (mountedRef.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
                return;
            }

            // ── 2. TTL gate ───────────────────────────────────
            // If we have a fresh cache for this user, skip the RPCs.
            // Manual refresh (silent = true) also respects the TTL
            // — pull-to-refresh uses `refresh()` which passes silent=true,
            // and we want that to force a fresh fetch. So we only
            // short-circuit on the *mount* path (silent=false).
            const cached = readWalletCache(user.id);
            if (!silent && cached && isFresh(cached.ts)) {
                if (mountedRef.current) setLoading(false);
                return;
            }

            // ── 3. In-flight dedupe ───────────────────────────
            if (inFlightRef.current) return;
            inFlightRef.current = true;

            if (silent) setRefreshing(true);
            else setLoading(true);

            // ── 4. Wallet page (the critical path) ────────────
            // Await this FIRST so `data` can populate before the
            // slower rewards query finishes.
            try {
                const pageRes = await supabase.rpc("get_wallet_page", {
                    p_user_id: user.id,
                });
                if (pageRes.error) throw pageRes.error;

                const d = pageRes.data || {};
                const nextData: WalletPageData = {
                    wallet: d.wallet ?? null,
                    config: d.config ?? null,
                    enrollment: d.enrollment ?? null,
                    today_earned: Number(d.today_earned) || 0,
                    week_earned: Number(d.week_earned) || 0,
                    recent: Array.isArray(d.recent) ? d.recent : [],
                    redemptions: Array.isArray(d.redemptions) ? d.redemptions : [],
                };
                if (!mountedRef.current) return;
                setData(nextData);
                // Persist immediately — we haven't got rewards yet,
                // but the wallet payload is the critical path so we
                // want it cached even if rewards fail.
                writeWalletCache(user.id, {
                    data: nextData,
                    rewards: [], // placeholder — overwritten below
                });
            } catch (err) {
                if (!isOffline()) {
                    console.error("[Wallet] page load failed:", err);
                }
                if (mountedRef.current && !silent && !isOffline()) {
                    toast.error("Could not load wallet");
                }
                // Do NOT null `data` — keep whatever we had so the page
                // doesn't re-blank on a transient error.
            } finally {
                if (mountedRef.current) setLoading(false);
            }

            // ── 5. Rewards (secondary — can lag behind wallet) ──
            try {
                const rewardsRes = await supabase.rpc("get_active_rewards");
                if (rewardsRes.error) throw rewardsRes.error;
                if (rewardsRes.data && mountedRef.current) {
                    const nextRewards = rewardsRes.data as Reward[];
                    setRewards(nextRewards);
                    // Update cache with both wallet + rewards now that
                    // we have the full picture.
                    if (data || nextRewards) {
                        // Use the freshest data we have — either the
                        // just-set state (if RPC succeeded) or whatever
                        // is still in state from a previous load.
                        const walletForCache = nextDataRef.current ?? data;
                        if (walletForCache) {
                            writeWalletCache(user.id, {
                                data: walletForCache,
                                rewards: nextRewards,
                            });
                        }
                    }
                }
            } catch (err) {
                if (!isOffline()) {
                    console.error("[Wallet] rewards load failed:", err);
                }
                // Soft-fail: rewards stay [] and the Redeem tab shows
                // its own empty state.
            } finally {
                if (mountedRef.current) setRefreshing(false);
                inFlightRef.current = false;
            }
        },
        [user?.id, data]
    );

    // Keep a ref of the latest data so the rewards-cache write can
    // pick it up without adding `data` to the load deps.
    const nextDataRef = useRef<WalletPageData | null>(null);
    useEffect(() => {
        nextDataRef.current = data;
    }, [data]);

    useEffect(() => {
        load();
    }, [load]);

    return {
        user,
        loading,
        refreshing,
        data,
        rewards,
        refresh: () => load(true),
    };
}