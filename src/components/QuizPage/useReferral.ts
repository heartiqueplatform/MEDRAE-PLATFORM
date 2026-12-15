// src/components/QuizPage/useReferral.ts

import { useEffect, useState, useCallback, useMemo } from "react";
import { useAuth } from "@/context/AuthProvider";
import {
    getMyReferralCode,
    buildReferralLink,
    buildWhatsAppMessage,
} from "@/lib/referrals";
import { playSound } from "@/lib/soundManager";

const FALLBACK_LINK = "https://medrae.vercel.app/";

const vibrate = (pattern: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(pattern);
    }
};

export function useReferral() {
    const { user } = useAuth();
    const [code, setCode] = useState<string | null>(null);

    useEffect(() => {
        if (!user?.id) return;
        let cancelled = false;
        getMyReferralCode(user.id)
            .then((c) => {
                if (!cancelled) setCode(c);
            })
            .catch(() => {
                /* network / offline — leave code null, fall back to FALLBACK_LINK */
            });
        return () => {
            cancelled = true;
        };
    }, [user?.id]);

    const referralLink = useMemo(
        () => (code ? buildReferralLink(code) : FALLBACK_LINK),
        [code]
    );

    const shareToWhatsApp = useCallback(() => {
        const message = code
            ? buildWhatsAppMessage(code)
            : `Join me on Medrae — the nursing study platform. ${referralLink}`;
        vibrate(15);
        playSound("ui-tap");
        window.open(
            `https://wa.me/?text=${encodeURIComponent(message)}`,
            "_blank",
            "noopener,noreferrer"
        );
    }, [code, referralLink]);

    const shareToTelegram = useCallback(() => {
        const text = code
            ? `Join me on Medrae — nursing quizzes, past papers, and a full NCK curriculum. You get 1 day of Premium when you sign up:`
            : `Ready to level up your nursing knowledge? Join Medrae.`;
        vibrate([20, 30, 20]);
        playSound("ui-tap");
        window.open(
            `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(text)}`,
            "_blank",
            "noopener,noreferrer"
        );
    }, [code, referralLink]);

    return { code, referralLink, shareToWhatsApp, shareToTelegram };
}