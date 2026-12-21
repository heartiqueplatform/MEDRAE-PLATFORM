// Badge counts shown in the drawer — one batched fetch on open, cache-first.
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { readNumberCache, writeNumberCache } from "../helpers";
import { KEYS } from "../constants";

export function useDrawerBadges(authUserId: string | null | undefined, isOpen: boolean, isLearner: boolean) {
    const [mistakes, setMistakes] = useState(() => readNumberCache(KEYS.MISTAKE_COUNT));
    const [episodes, setEpisodes] = useState(() => readNumberCache(KEYS.EPISODES_COUNT));
    const [announcements, setAnnouncements] = useState(() => readNumberCache(KEYS.ANNOUNCEMENTS));
    const [coins, setCoins] = useState(() => readNumberCache(KEYS.COINS_BALANCE));
    const [isAdmin, setIsAdmin] = useState<boolean>(() => {
        try {
            const raw = localStorage.getItem(KEYS.IS_COINS_ADMIN);
            if (raw) return JSON.parse(raw)?.data === true;
        } catch { /* ignore */ }
        return false;
    });

    useEffect(() => {
        if (!isOpen || !authUserId) return;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;

        let cancelled = false;
        (async () => {
            try {
                const [mistakesRes, episodesRes, walletRes, adminRes] = await Promise.allSettled([
                    isLearner
                        ? supabase.from("user_mistakes").select("*", { count: "exact", head: true })
                            .eq("user_id", authUserId).eq("resolved", false)
                        : Promise.resolve({ count: 0 } as any),
                    supabase.from("podcast_episodes").select("id", { count: "exact", head: true })
                        .eq("is_hidden", false),
                    isLearner
                        ? supabase.from("medrae_stu_wallets").select("balance")
                            .eq("user_id", authUserId).maybeSingle()
                        : Promise.resolve({ data: null, error: null } as any),
                    supabase.rpc("medrae_stu_is_admin"),
                ]);
                if (cancelled) return;

                if (mistakesRes.status === "fulfilled" && isLearner) {
                    const count = (mistakesRes.value as any)?.count || 0;
                    setMistakes(count);
                    writeNumberCache(KEYS.MISTAKE_COUNT, count);
                }
                if (episodesRes.status === "fulfilled") {
                    const count = (episodesRes.value as any)?.count || 0;
                    setEpisodes(count);
                    writeNumberCache(KEYS.EPISODES_COUNT, count);
                }
                if (walletRes.status === "fulfilled" && isLearner) {
                    const balance = Number((walletRes.value as any)?.data?.balance) || 0;
                    setCoins(balance);
                    writeNumberCache(KEYS.COINS_BALANCE, balance);
                }
                if (adminRes.status === "fulfilled") {
                    const adminNow = (adminRes.value as any)?.data === true;
                    setIsAdmin(adminNow);
                    try {
                        localStorage.setItem(KEYS.IS_COINS_ADMIN, JSON.stringify({ data: adminNow, timestamp: Date.now() }));
                    } catch { /* ignore */ }
                }
            } catch { /* silent */ }
        })();

        return () => { cancelled = true; };
    }, [isOpen, authUserId, isLearner]);

    return { mistakes, episodes, announcements, coins, isAdmin };
}