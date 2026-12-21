import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useSession } from "@supabase/auth-helpers-react";
import { getMyReferralCode, buildReferralLink, buildWhatsAppMessage } from "@/lib/referrals";
import { playSound } from "@/lib/soundManager";
import {
    FORCE_SHOW_IN_DEV, WHATSAPP_TOKENS, TELEGRAM_TOKENS,
    SCENARIO_CACHE_KEY, SCENARIO_CACHE_TTL_MS,
} from "./constants";
import type { Scenario } from "./types";

function readCachedScenario(): Scenario | null {
    try {
        const raw = localStorage.getItem(SCENARIO_CACHE_KEY);
        if (!raw) return null;
        const p = JSON.parse(raw);
        if (!p?.data || Date.now() - (p.ts || 0) > SCENARIO_CACHE_TTL_MS) return null;
        return p.data as Scenario;
    } catch { return null; }
}
function writeCachedScenario(s: Scenario) {
    try { localStorage.setItem(SCENARIO_CACHE_KEY, JSON.stringify({ data: s, ts: Date.now() })); } catch { }
}

export function useReferralChallenge() {
    const session = useSession();
    const user = session?.user || null;

    const [showPopup, setShowPopup] = useState(false);
    const [scenario, setScenario] = useState<Scenario | null>(null);
    const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
    const [wrongAnswer, setWrongAnswer] = useState<number | null>(null);
    const [scenarioAnswered, setScenarioAnswered] = useState(false);
    const [tokens, setTokens] = useState(0);
    const [tokensToday, setTokensToday] = useState(0);
    const [referralCode, setReferralCode] = useState<string | null>(null);

    useEffect(() => {
        const cached = readCachedScenario();
        if (cached) { setScenario(cached); return; }
        (async () => {
            const { data, error } = await supabase.from<Scenario>("referral_scenarios").select("*");
            if (!error && data && data.length > 0) {
                const pick = data[Math.floor(Math.random() * data.length)];
                setScenario(pick);
                writeCachedScenario(pick);
            }
        })();
    }, []);

    useEffect(() => {
        const load = async () => {
            if (!user) return;
            const dayOfWeek = new Date().getDay();
            const isWeekend = FORCE_SHOW_IN_DEV || dayOfWeek === 6 || dayOfWeek === 0;
            if (!isWeekend) return;

            const { data: profile, error } = await supabase
                .from("profiles").select("tokens").eq("user_id", user.id).single();
            if (error) { console.error("Error fetching tokens:", error); return; }

            setTokens(profile?.tokens ?? 0);
            getMyReferralCode(user.id).then(setReferralCode);

            const today = new Date().toDateString();
            const lastShown = localStorage.getItem(`referral_popup_${user.id}`);
            if (FORCE_SHOW_IN_DEV || lastShown !== today) setShowPopup(true);
        };
        load();
    }, [user]);

    const giveTokens = useCallback(async (amount: number, strong = false) => {
        if (!user?.id) return;
        const nextTokens = tokens + amount;
        const { error } = await supabase
            .from("profiles").update({ tokens: nextTokens }).eq("user_id", user.id);
        if (!error) { setTokens(nextTokens); setTokensToday((t) => t + amount); }
        if (navigator.vibrate) navigator.vibrate(strong ? 200 : 50);
    }, [user?.id, tokens]);

    const openAndReward = useCallback((url: string, amount: number, strong = false) => {
        const win = window.open(url, "_blank");
        if (!win) return;
        const handleFocus = () => {
            giveTokens(amount, strong);
            window.removeEventListener("focus", handleFocus);
        };
        window.addEventListener("focus", handleFocus);
    }, [giveTokens]);

    const referralLink = referralCode ? buildReferralLink(referralCode) : "https://medrae.vercel.app/";

    const shareOnWhatsApp = useCallback(() => {
        const message = referralCode
            ? buildWhatsAppMessage(referralCode)
            : `Join me on Medrae — the nursing study platform. ${referralLink}`;
        openAndReward(`https://wa.me/?text=${encodeURIComponent(message)}`, WHATSAPP_TOKENS, false);
    }, [referralCode, referralLink, openAndReward]);

    const shareOnTelegram = useCallback(() => {
        const text = referralCode
            ? `Join me on Medrae — nursing quizzes, past papers, and a full NCK curriculum. You get 1 day of Premium when you sign up:`
            : `Ready to level up your nursing knowledge? Join Medrae.`;
        openAndReward(
            `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(text)}`,
            TELEGRAM_TOKENS,
            true
        );
    }, [referralCode, referralLink, openAndReward]);

    const handleScenarioAnswer = useCallback((answerIndex: number) => {
        setSelectedAnswer(answerIndex);
        if (scenario && answerIndex === scenario.correct_option) {
            setWrongAnswer(null);
            setScenarioAnswered(true);
            playSound("start");
        } else {
            // Wrong — mark this option, vibrate, auto-clear after 900ms
            setWrongAnswer(answerIndex);
            if (navigator.vibrate) navigator.vibrate([40, 30, 40]);
            window.setTimeout(() => {
                setWrongAnswer((cur) => (cur === answerIndex ? null : cur));
            }, 900);
        }
    }, [scenario]);

    const closePopup = useCallback(() => {
        setShowPopup(false);
        setScenarioAnswered(false);
        setSelectedAnswer(null);
        setWrongAnswer(null);
        if (user?.id) localStorage.setItem(`referral_popup_${user.id}`, new Date().toDateString());
    }, [user?.id]);

    return {
        user, showPopup, scenario, selectedAnswer, wrongAnswer, scenarioAnswered,
        tokens, tokensToday, referralCode, referralLink,
        shareOnWhatsApp, shareOnTelegram, handleScenarioAnswer, closePopup,
    };
}