import { supabase } from "@/lib/supabaseClient";
import { getProfileCache } from "@/lib/profileCache";
import { KEYS, CACHE_EXPIRY } from "./constants";
import type { UserProfileSnapshot, UserRole } from "./types";

export function readNumberCache(key: string): number {
    try {
        const raw = localStorage.getItem(key);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (typeof parsed?.data === "number") return parsed.data;
        }
    } catch { /* ignore */ }
    return 0;
}

export function writeNumberCache(key: string, value: number): void {
    try {
        localStorage.setItem(key, JSON.stringify({ data: value, timestamp: Date.now() }));
    } catch { /* ignore */ }
}

export function preloadUserProfile(userId?: string | null): UserProfileSnapshot {
    const empty: UserProfileSnapshot = { name: "", email: "", role: "", avatar_url: "", streak: 0 };
    if (typeof window === "undefined") return empty;
    try {
        const sharedCache = getProfileCache(userId);
        if (sharedCache && sharedCache.name && sharedCache.name !== "Unknown User") {
            return {
                name: sharedCache.name,
                email: "",
                role: sharedCache.role || "Student",
                avatar_url: sharedCache.avatar_url || "",
                streak: 0, // ← streak now lives in useStreak, not here
            };
        }
        if (userId) {
            try {
                const raw = localStorage.getItem(`v2_user_profile_${userId}`);
                if (raw) {
                    const parsed = JSON.parse(raw)?.data;
                    if (parsed?.name && parsed.name !== "Unknown User") {
                        return {
                            name: parsed.name,
                            email: "",
                            role: parsed.role || "Student",
                            avatar_url: parsed.avatar || "",
                            streak: 0,
                        };
                    }
                }
            } catch { /* ignore */ }
        }
        return empty;
    } catch {
        return empty;
    }
}

export function preloadUserRole(userId?: string | null): UserRole | null {
    try {
        const sharedCache = getProfileCache(userId);
        const raw = (sharedCache?.role || "").toString().toLowerCase();
        if (raw === "tutor") return "tutor";
        if (raw === "student") return "student";
        if (raw === "staff") return "staff";
        return null;
    } catch { return null; }
}

export function getAvatarUrl(
    url: string | null | undefined,
    userId?: string | null,
): string | undefined {
    if (!url) {
        const cached = getProfileCache(userId);
        return cached?.avatar_url || undefined;
    }
    if (!userId) return url;
    const cacheKey = `avatar_cache_${userId}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
        try {
            const { url: cachedUrl, timestamp } = JSON.parse(cached);
            if (Date.now() - timestamp < CACHE_EXPIRY) return cachedUrl;
        } catch { /* ignore */ }
    }
    let finalUrl: string | undefined;
    if (url.startsWith("http")) finalUrl = url;
    else if (url.startsWith("/storage/") || url.includes("supabase")) {
        const { data } = supabase.storage.from("avatars").getPublicUrl(url);
        finalUrl = data.publicUrl;
    } else finalUrl = url;
    if (finalUrl) {
        try {
            localStorage.setItem(cacheKey, JSON.stringify({ url: finalUrl, timestamp: Date.now() }));
        } catch { /* ignore */ }
    }
    return finalUrl;
}