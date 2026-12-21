import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { readCachedProfile, writeCachedProfile, writeLegacyProfile } from "../storage";
import type { Profile } from "../types";

const withTimeout = <T,>(promise: Promise<T>, ms = 10000): Promise<T> => {
    let settled = false;
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error("Network timeout"));
        }, ms);
        promise
            .then((res) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(res);
            })
            .catch((err) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(err);
            });
    });
};

export function useProfileCache(isOnline: boolean) {
    const initial = readCachedProfile();
    const [profile, setProfile] = useState<Profile | null>(initial);
    const [avatarPreview, setAvatarPreview] = useState<string | null>(initial?.avatar_url || null);
    const [userId, setUserId] = useState<string | null>(null);
    const [fetching, setFetching] = useState(initial === null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    useEffect(() => {
        let cancelled = false;

        const applyCache = () => {
            const cached = readCachedProfile();
            if (cached && !cancelled) {
                setProfile(cached);
                setAvatarPreview(cached.avatar_url || null);
                setFetching(false);
            }
        };

        applyCache();

        if (!isOnline) {
            setFetching(false);
            return;
        }

        const fetchProfile = async () => {
            if (!readCachedProfile()) setFetching(true);
            try {
                const authRes = await withTimeout(supabase.auth.getUser(), 8000);
                const user = authRes?.data?.user;
                if (cancelled || authRes?.error || !user) { setFetching(false); return; }
                setUserId(user.id);

                const cached = readCachedProfile();
                if (cached) { setProfile(cached); setAvatarPreview(cached.avatar_url || null); }

                const { data, error } = await withTimeout(
                    supabase.from("profiles").select("*").eq("user_id", user.id).single(),
                    10000
                );

                if (cancelled) return;

                if (error) {
                    // keep cache
                } else if (data) {
                    setProfile(data);
                    setAvatarPreview(data.avatar_url || null);
                    writeCachedProfile(data);
                    writeLegacyProfile(data);
                    try {
                        if (data.role) {
                            localStorage.setItem(`userRole_${user.id}`, data.role);
                            localStorage.setItem("last_known_role", data.role);
                        }
                    } catch { /* quota */ }
                    window.dispatchEvent(new CustomEvent("profileUpdated", { detail: data }));
                }
            } catch { /* timeout/network */ }
            finally { if (!cancelled) setFetching(false); }
        };

        fetchProfile();
        return () => { cancelled = true; };
    }, [isOnline]);

    // Re-fetch on reconnect
    useEffect(() => {
        if (!isOnline || !userId) return;
        let cancelled = false;
        (async () => {
            try {
                const { data, error } = await withTimeout(
                    supabase.from("profiles").select("*").eq("user_id", userId).single(),
                    10000
                );
                if (cancelled || error || !data) return;
                setProfile(data);
                setAvatarPreview(data.avatar_url || null);
                writeCachedProfile(data);
                window.dispatchEvent(new CustomEvent("profileUpdated", { detail: data }));
            } catch { /* silent */ }
        })();
        return () => { cancelled = true; };
    }, [isOnline, userId]);

    return {
        profile, setProfile,
        avatarPreview, setAvatarPreview,
        userId, setUserId,
        fetching, setFetching,
    };
}