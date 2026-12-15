// src/hooks/useSubscription.ts
//
// Cache-first subscription lookup.
//   - Reads user-scoped localStorage cache synchronously in the
//     useState initializer so `loading` starts false when a cache
//     exists (no GlobalLoader flash on repeat opens).
//   - Fresh cache (TTL 10 min) → no network at all.
//   - Stale cache → paint immediately, refresh silently in background.
//   - No cache → loading:true, fetch as before.
//   - Never wipes cache on network failure.
//   - User-scoped key: subscription_v1_${userId}
//   - Uses useAuth() (AuthProvider) — the only auth source.

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthProvider";
import { supabase } from "@/lib/supabaseClient";

export interface SubscriptionStatus {
    isPremium: boolean;
    planType: "pro" | "premium" | "free" | null;
    isActive: boolean;
    expiresAt: Date | null;
    loading: boolean;
    daysRemaining: number | null;
}

const SUBSCRIPTION_CACHE_PREFIX = "subscription_v1_";
const SUBSCRIPTION_CACHE_TTL = 10 * 60 * 1000; // 10 minutes

type CachedSubscription = {
    planType: "pro" | "premium" | "free" | null;
    isActive: boolean;
    expiresAtIso: string | null;
    timestamp: number;
};

function subscriptionCacheKey(userId: string): string {
    return `${SUBSCRIPTION_CACHE_PREFIX}${userId}`;
}

function readSubscriptionCache(userId: string | undefined): CachedSubscription | null {
    if (typeof window === "undefined" || !userId) return null;
    try {
        const raw = localStorage.getItem(subscriptionCacheKey(userId));
        if (!raw) return null;
        return JSON.parse(raw) as CachedSubscription;
    } catch {
        return null;
    }
}

function writeSubscriptionCache(userId: string, payload: CachedSubscription): void {
    if (typeof window === "undefined") return;
    try {
        localStorage.setItem(subscriptionCacheKey(userId), JSON.stringify(payload));
    } catch {
        /* quota — cache just won't help next time */
    }
}

function isCacheFresh(entry: CachedSubscription | null): boolean {
    if (!entry) return false;
    return Date.now() - entry.timestamp < SUBSCRIPTION_CACHE_TTL;
}

function computeDaysRemaining(expiry: Date | null): number | null {
    if (!expiry) return null;
    const now = Date.now();
    const expiryMs = expiry.getTime();
    if (expiryMs <= now) return null;
    return Math.ceil((expiryMs - now) / (1000 * 60 * 60 * 24));
}

function deriveIsPremium(
    planType: "pro" | "premium" | "free" | null,
    isActive: boolean,
    expiry: Date | null,
): boolean {
    if (!isActive) return false;
    const isPaidTier = planType === "pro" || planType === "premium";
    const isNotExpired = expiry ? expiry > new Date() : true;
    return isPaidTier && isNotExpired;
}

/**
 * Turn a cached payload into a SubscriptionStatus with fresh
 * `daysRemaining` and `isPremium` — those derive from `expiresAt`
 * so they must be recomputed on every read (they go stale as days pass).
 */
function statusFromCache(entry: CachedSubscription): SubscriptionStatus {
    const expiry = entry.expiresAtIso ? new Date(entry.expiresAtIso) : null;
    const isPremium = deriveIsPremium(entry.planType, entry.isActive, expiry);
    return {
        isPremium,
        planType: isPremium ? (entry.planType as "pro" | "premium") : "free",
        isActive: entry.isActive,
        expiresAt: expiry,
        daysRemaining: computeDaysRemaining(expiry),
        loading: false,
    };
}

function freeStatus(loading: boolean): SubscriptionStatus {
    return {
        isPremium: false,
        planType: "free",
        isActive: false,
        expiresAt: null,
        loading,
        daysRemaining: null,
    };
}

export function useSubscription(): SubscriptionStatus {
    const { user } = useAuth();
    const userId = user?.id;

    // Cache-first initial state — synchronous read, so the page never
    // shows GlobalLoader when a cached subscription exists.
    const [status, setStatus] = useState<SubscriptionStatus>(() => {
        if (!userId) return { ...freeStatus(true) };
        const cached = readSubscriptionCache(userId);
        if (cached) return statusFromCache(cached);
        return freeStatus(true);
    });

    const isMounted = useRef(true);
    useEffect(() => {
        isMounted.current = true;
        return () => {
            isMounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (!userId) {
            // Not logged in → nothing to fetch. Free tier, loading false.
            setStatus(freeStatus(false));
            return;
        }

        const cached = readSubscriptionCache(userId);
        const fresh = isCacheFresh(cached);

        // Paint cache synchronously (already done in initial state for the
        // first mount, but userId can change after mount — re-apply here).
        if (cached) {
            setStatus(statusFromCache(cached));
        }

        if (fresh) {
            // Fresh cache → no network at all.
            return;
        }

        // No cache or stale → fetch. If we have stale cache on screen,
        // loading stays false (silent background refresh). If nothing to
        // show, loading goes true and the page shows GlobalLoader once.
        if (!cached) {
            setStatus((prev) => ({ ...prev, loading: true }));
        }

        let cancelled = false;
        (async () => {
            try {
                const { data: sub, error: subError } = await supabase
                    .from("subscriptions")
                    .select("plan_type, is_active, expires_at")
                    .eq("user_id", userId)
                    .maybeSingle();

                if (cancelled || !isMounted.current) return;

                if (sub && !subError && sub.is_active) {
                    const expiry = sub.expires_at ? new Date(sub.expires_at) : null;
                    const isPremium = deriveIsPremium(
                        sub.plan_type as "pro" | "premium" | "free" | null,
                        !!sub.is_active,
                        expiry,
                    );
                    const next: SubscriptionStatus = {
                        isPremium,
                        planType: isPremium
                            ? (sub.plan_type as "pro" | "premium")
                            : "free",
                        isActive: !!sub.is_active,
                        expiresAt: expiry,
                        daysRemaining: computeDaysRemaining(expiry),
                        loading: false,
                    };
                    setStatus(next);
                    writeSubscriptionCache(userId, {
                        planType: next.planType,
                        isActive: next.isActive,
                        expiresAtIso: expiry ? expiry.toISOString() : null,
                        timestamp: Date.now(),
                    });
                } else {
                    setStatus(freeStatus(false));
                    writeSubscriptionCache(userId, {
                        planType: "free",
                        isActive: false,
                        expiresAtIso: null,
                        timestamp: Date.now(),
                    });
                }
            } catch (error) {
                console.error("Error checking subscription:", error);
                // Do NOT wipe any cached state — leave whatever painted.
                // If there was nothing to show, flip loading off so the page
                // doesn't hang on GlobalLoader forever.
                if (!cancelled && isMounted.current) {
                    setStatus((prev) => ({ ...prev, loading: false }));
                }
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [userId]);

    return status;
}