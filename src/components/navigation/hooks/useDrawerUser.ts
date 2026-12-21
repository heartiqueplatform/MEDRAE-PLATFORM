// The drawer's user card + role + premium — all from shared caches + one profile refetch.
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { setProfileCache } from "@/lib/profileCache";
import { getCachedPremium, resolveSubscription } from "@/lib/subscription";
import { preloadUserProfile, preloadUserRole } from "../helpers";
import { CACHE_EXPIRY } from "../constants";
import type { UserProfileSnapshot, UserRole } from "../types";

export function useDrawerUser(authUserId: string | null | undefined, isOpen: boolean) {
    const [profile, setProfile] = useState<UserProfileSnapshot>(() => preloadUserProfile(authUserId));
    const [role, setRole] = useState<UserRole | null>(() => preloadUserRole(authUserId));
    const [activePlan, setActivePlan] = useState<string | null>(() => {
        return getCachedPremium(authUserId ?? undefined) ? "premium" : null;
    });

    // Re-seed when auth user changes
    useEffect(() => {
        if (!authUserId) {
            setProfile({ name: "", email: "", role: "", avatar_url: "", streak: 0 });
            return;
        }
        try { localStorage.removeItem("userProfile"); } catch { /* ignore */ }
        const seeded = preloadUserProfile(authUserId);
        if (seeded.name) setProfile(seeded);
        const seededRole = preloadUserRole(authUserId);
        if (seededRole) setRole(seededRole);
    }, [authUserId]);

    // On drawer open — refresh profile if cache is stale (per-user timestamp)
    useEffect(() => {
        if (!isOpen || !authUserId) return;
        const cached = preloadUserProfile(authUserId);
        if (cached.name) setProfile(cached);

        const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
        const tsKey = `userProfile_ts_${authUserId}`;
        const cacheTs = Number(localStorage.getItem(tsKey) || 0);
        if (isOffline || Date.now() - cacheTs < CACHE_EXPIRY) return;

        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await supabase
                    .from("profiles")
                    .select("name, role, avatar_url")
                    .eq("user_id", authUserId)
                    .maybeSingle();
                if (cancelled || error || !data) return;

                const next: UserProfileSnapshot = {
                    name: data.name || "User",
                    email: "",
                    role: data.role || "Student",
                    avatar_url: data.avatar_url || "",
                    streak: 0,
                };
                setProfile(next);
                setRole(
                    data.role === "tutor" ? "tutor"
                        : data.role === "student" ? "student"
                            : data.role === "staff" ? "staff"
                                : null
                );
                setProfileCache(authUserId, {
                    name: next.name,
                    role: next.role,
                    avatar_url: next.avatar_url,
                });
                try {
                    localStorage.setItem(tsKey, String(Date.now()));
                } catch { /* ignore */ }
            } catch { /* silent */ }
        })();

        return () => { cancelled = true; };
    }, [isOpen, authUserId]);

    // Premium status — on open
    useEffect(() => {
        if (!isOpen || !authUserId) return;
        const cached = getCachedPremium(authUserId);
        if (cached !== null) setActivePlan(cached ? "premium" : null);

        let cancelled = false;
        resolveSubscription(authUserId)
            .then((snap) => {
                if (!cancelled) setActivePlan(snap.isPremium ? (snap.plan_type || "premium") : null);
            })
            .catch(() => { /* ignore */ });
        return () => { cancelled = true; };
    }, [isOpen, authUserId]);

    useEffect(() => {
        if (!isOpen || !authUserId) return;
        const onOnline = () => {
            resolveSubscription(authUserId, { force: true })
                .then((snap) => setActivePlan(snap.isPremium ? (snap.plan_type || "premium") : null))
                .catch(() => { /* ignore */ });
        };
        window.addEventListener("online", onOnline);
        return () => window.removeEventListener("online", onOnline);
    }, [isOpen, authUserId]);

    return { profile, role, activePlan };
}