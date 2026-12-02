// src/pages/studentcoins/useWalletData.ts

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { toast } from "sonner";
import type { WalletPageData, Reward } from "./types";

export function useWalletData() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [data, setData] = useState<WalletPageData | null>(null);
    const [rewards, setRewards] = useState<Reward[]>([]);

    // Guard against setState after unmount / after a stale load
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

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

            if (silent) setRefreshing(true);
            else setLoading(true);

            // ── 1. Wallet page (the critical path) ────────────────────
            // We await this FIRST so `data` can populate before the
            // slower rewards query finishes.
            try {
                const pageRes = await supabase.rpc("get_wallet_page", {
                    p_user_id: user.id,
                });
                if (pageRes.error) throw pageRes.error;

                const d = pageRes.data || {};
                if (!mountedRef.current) return;
                setData({
                    wallet: d.wallet ?? null,
                    config: d.config ?? null,
                    enrollment: d.enrollment ?? null,
                    today_earned: Number(d.today_earned) || 0,
                    week_earned: Number(d.week_earned) || 0,
                    recent: Array.isArray(d.recent) ? d.recent : [],
                    redemptions: Array.isArray(d.redemptions) ? d.redemptions : [],
                });
            } catch (err) {
                console.error("[Wallet] page load failed:", err);
                if (mountedRef.current && !silent) {
                    toast.error("Could not load wallet");
                }
                // Do NOT null `data` — keep whatever we had so the page
                // doesn't re-blank on a transient error.
            } finally {
                if (mountedRef.current) setLoading(false);
            }

            // ── 2. Rewards (secondary — can lag behind wallet) ────────
            try {
                const rewardsRes = await supabase.rpc("get_active_rewards");
                if (rewardsRes.error) throw rewardsRes.error;
                if (rewardsRes.data && mountedRef.current) {
                    setRewards(rewardsRes.data as Reward[]);
                }
            } catch (err) {
                console.error("[Wallet] rewards load failed:", err);
                // Soft-fail: rewards stay [] and the Redeem tab shows
                // its own empty state.
            } finally {
                if (mountedRef.current) setRefreshing(false);
            }
        },
        [user?.id]
    );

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