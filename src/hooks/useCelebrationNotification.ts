// src/hooks/useCelebrationNotification.ts
"use client";

import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";

export type CelebrationNotice = {
    id: string;
    title: string;
    message: string;
    type: string;
    link_url: string | null;
    created_at: string;
};

export function useCelebrationNotification() {
    const [notice, setNotice] = useState<CelebrationNotice | null>(null);
    const location = useLocation();

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from("notifications")
                .select("id, title, message, type, link_url, created_at")
                .eq("user_id", user.id)
                .eq("celebrate", true)
                .eq("is_read", false)
                // Referral types belong to ReferralOverlay — never claim them here.
                .not(
                    "type",
                    "in",
                    '("referral_referrer","referral_referee","referral_nudge")'
                )
                .order("created_at", { ascending: false })
                .limit(1);

            if (error) return;
            if (cancelled) return;

            setNotice(data && data.length > 0 ? (data[0] as CelebrationNotice) : null);
        };

        load();

        const onVisibility = () => {
            if (document.visibilityState === "visible") load();
        };
        document.addEventListener("visibilitychange", onVisibility);

        return () => {
            cancelled = true;
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [location.pathname]);

    return {
        notice,
        markRead: async (id: string) => {
            setNotice(null);
            await supabase
                .from("notifications")
                .update({ is_read: true })
                .where("id", id);
        },
    };
}