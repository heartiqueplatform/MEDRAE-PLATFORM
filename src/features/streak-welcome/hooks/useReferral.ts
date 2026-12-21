import { useCallback, useEffect, useState } from "react";
import {
    getMyReferralCode,
    getMyReferralStats,
    type ReferralStats,
} from "@/lib/referrals";
import { readCachedReferral, writeCachedReferral } from "../storage";

export function useReferral(userId: string | undefined) {
    const cached = readCachedReferral();
    const [referralCode, setReferralCode] = useState<string | null>(cached?.code ?? null);
    const [referralStats, setReferralStats] = useState<ReferralStats | null>(cached?.stats ?? null);

    useEffect(() => {
        if (!userId) return;
        // Use cache immediately if fresh; refetch if stale (fixes stale-forever bug)
        const fresh = readCachedReferral();
        if (fresh) {
            setReferralCode(fresh.code);
            setReferralStats(fresh.stats);
            return;
        }

        let cancelled = false;
        (async () => {
            try {
                const [code, stats] = await Promise.all([
                    getMyReferralCode(userId),
                    getMyReferralStats(userId),
                ]);
                if (cancelled) return;
                setReferralCode(code);
                setReferralStats(stats);
                writeCachedReferral(code, stats);
            } catch { /* silent */ }
        })();
        return () => { cancelled = true; };
    }, [userId]);

    const refresh = useCallback(async () => {
        if (!userId) return;
        try {
            const [code, stats] = await Promise.all([
                getMyReferralCode(userId),
                getMyReferralStats(userId),
            ]);
            setReferralCode(code);
            setReferralStats(stats);
            writeCachedReferral(code, stats);
        } catch { /* silent */ }
    }, [userId]);

    return { referralCode, referralStats, refresh };
}