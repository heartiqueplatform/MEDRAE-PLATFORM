// src/hooks/useReferralOverlayTrigger.ts
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { OverlayVariant } from "@/lib/referral/overlayCopy";
import {
    isOverlayTriggerType,
    pickVariant,
} from "@/lib/referral/overlayTriggers";

interface UseOverlayOpts {
    userId: string | null;
    enabled?: boolean;
}

interface OverlayState {
    show: boolean;
    variant: OverlayVariant;
    triggerId: string | null;
}

export function useReferralOverlayTrigger({
    userId,
    enabled = true,
}: UseOverlayOpts) {
    const [state, setState] = useState<OverlayState>({
        show: false,
        variant: "first_time",
        triggerId: null,
    });

    const shownIdsRef = useRef<Set<string>>(new Set());

    const handleRow = useCallback(
        (row: { id: string; type: string | null; created_at: string; is_read?: boolean }) => {
            if (!userId || !enabled) return;
            if (!row?.type || !isOverlayTriggerType(row.type)) return;
            if (row.is_read === true) return;
            if (shownIdsRef.current.has(row.id)) return;

            const variant = pickVariant(row.type, {});
            shownIdsRef.current.add(row.id);
            setState({ show: true, variant, triggerId: row.id });
        },
        [userId, enabled]
    );

    useEffect(() => {
        if (!userId || !enabled) return;
        let cancelled = false;

        (async () => {
            const since = new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
            const { data } = await supabase
                .from("notifications")
                .select("id, type, created_at, is_read")
                .eq("user_id", userId)
                .eq("is_read", false)
                .gte("created_at", since)
                .in("type", ["referral_nudge", "referral_referrer", "referral_referee"])
                .order("created_at", { ascending: false })
                .limit(1);

            if (cancelled || !data || data.length === 0) return;
            handleRow(data[0] as any);
        })();

        return () => { cancelled = true; };
    }, [userId, enabled, handleRow]);

    useEffect(() => {
        if (!userId || !enabled) return;
        const ch = supabase
            .channel(`overlay-trigger:${userId}`)
            .on(
                "postgres_changes",
                {
                    event: "INSERT",
                    schema: "public",
                    table: "notifications",
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => handleRow(payload.new as any)
            )
            .subscribe();

        return () => { supabase.removeChannel(ch); };
    }, [userId, enabled, handleRow]);

    const dismiss = useCallback(async () => {
        setState((s) => ({ ...s, show: false }));

        if (!userId) return;

        // Mark ALL current unread referral notifications as read.
        // Prevents the overlay from firing again for each of the 100
        // referrals that just landed in the same minute.
        try {
            await supabase
                .from("notifications")
                .update({ is_read: true, read: true })
                .eq("user_id", userId)
                .eq("is_read", false)
                .in("type", ["referral_nudge", "referral_referrer", "referral_referee"]);
        } catch (err) {
            console.warn("[overlay] failed to mark referral notifications as read:", err);
        }
    }, [userId]);

    return { ...state, dismiss };
}