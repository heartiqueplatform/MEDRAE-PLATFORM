import { memo } from "react";
import { Send, Sparkles, Trophy, RefreshCw, Users, Flame, Gift } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import SuccessLottie from "@/components/lottie/SuccessLottie";
import { OfflineBanner } from "./OfflineBanner";
import { ENCOURAGEMENT } from "../constants";
import { getTimeGreeting, pickMedraeLine } from "../utils/medrae";
import type { ReferralStats } from "@/lib/referrals";
import { useEffect, useState } from "react";

function useMedraeReadiness(firstName: string) {
    const [text, setText] = useState<string | null>(null);
    useEffect(() => {
        if (typeof window === "undefined") return;
        const read = () => {
            try {
                const raw = localStorage.getItem("medrae_algo_book_cache");
                if (!raw) return;
                const parsed = JSON.parse(raw);
                const score = Number(parsed?.overall_prediction?.predicted_score);
                if (!Number.isFinite(score)) return;
                setText(pickMedraeLine(score, firstName || "there").text);
            } catch { /* silent */ }
        };
        read();
        const onFocus = () => read();
        const onStorage = (e: StorageEvent) => { if (e.key === "medrae_algo_book_cache") read(); };
        window.addEventListener("focus", onFocus);
        window.addEventListener("storage", onStorage);
        return () => {
            window.removeEventListener("focus", onFocus);
            window.removeEventListener("storage", onStorage);
        };
    }, [firstName]);
    return text;
}

export const StreakWelcomeModal = memo(({
    name, streak, bestStreak, isOnline, pendingCount,
    hasReferral, referralStats,
    onClose, onShareFeeling, onViewCommunity, onResuscitateClick, onOpenReferral,
}: {
    name: string;
    streak: number | null;
    bestStreak: number | null;
    isOnline: boolean;
    pendingCount: number;
    hasReferral: boolean;
    referralStats?: ReferralStats | null;
    onClose: () => void;
    onShareFeeling: () => void;
    onViewCommunity: () => void;
    onResuscitateClick: () => void;
    onOpenReferral: () => void;
}) => {
    const readiness = useMedraeReadiness(name || "there");
    const message = readiness ?? ENCOURAGEMENT[(streak ?? 0) % ENCOURAGEMENT.length];
    const greeting = getTimeGreeting(new Date().getHours());
    const dateLine = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    const clock = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    const canResuscitate = bestStreak != null && streak != null && bestStreak > streak;

    return (
        <CenteredModal open onClose={onClose} hideHeader maxWidthClass="max-w-sm" maxHeight="90vh">
            {!isOnline && <OfflineBanner pendingCount={pendingCount} />}

            <div className="px-5 pt-5 pb-3 text-center">
                {streak != null && streak > 0 && (
                    <div className="relative w-24 h-24 mx-auto -mt-1 mb-1">
                        <div className="absolute inset-0">
                            <SuccessLottie loop={false} />
                        </div>
                    </div>
                )}

                <h2 className="text-lg font-semibold text-slate-900 dark:text-white leading-tight">
                    {greeting}, {name}
                </h2>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {dateLine} · {clock}
                </p>

                <div className="mt-3 inline-flex items-baseline justify-center gap-1.5 min-h-[44px]">
                    <Flame className="w-6 h-6 text-amber-500 self-center" />
                    {streak == null ? (
                        <span className="inline-block h-9 w-16 rounded-lg bg-slate-200 dark:bg-slate-700 animate-pulse" aria-label="Loading streak" />
                    ) : (
                        <>
                            <span className="text-4xl font-bold text-slate-900 dark:text-white tracking-tight leading-none">{streak}</span>
                            <span className="text-sm font-medium text-slate-500 dark:text-slate-400 self-center">
                                {streak === 1 ? "day" : "days"}
                            </span>
                        </>
                    )}
                </div>

                {bestStreak != null && bestStreak > 0 && (
                    <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        <Trophy size={10} className="text-amber-500" />
                        Best {bestStreak}
                    </div>
                )}

                <p className="mt-3 text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed px-2">{message}</p>
            </div>

            <div className="px-5 pb-4 space-y-1.5">
                {canResuscitate && (
                    <button
                        onClick={onResuscitateClick}
                        className="w-full h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-[12.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                    >
                        <RefreshCw size={13} />
                        Restore your best streak
                    </button>
                )}

                <button
                    onClick={onShareFeeling}
                    className="w-full h-10 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[12.5px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                >
                    <Send size={13} />
                    Share how you feel
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                    <button
                        onClick={onViewCommunity}
                        className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-[12px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-colors"
                    >
                        <Users size={13} />
                        Community
                    </button>
                    <button
                        onClick={onOpenReferral}
                        disabled={!hasReferral}
                        className="h-10 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-semibold text-[12px] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <Gift size={13} />
                        Earn Premium
                    </button>
                </div>
            </div>

            <div className="px-5 pb-3">
                <p className="text-[9.5px] text-center text-slate-400 dark:text-slate-500 flex items-center justify-center gap-1">
                    <Sparkles size={9} />
                    One check in a day. That is it.
                </p>
            </div>
        </CenteredModal>
    );
});
StreakWelcomeModal.displayName = "StreakWelcomeModal";