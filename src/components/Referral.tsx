"use client";

import { useEffect, useState } from "react";
import { Award, BriefcaseMedical, Sparkles, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { loadSound } from "@/lib/soundManager";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { BACKGROUND_IMAGES } from "./referral/constants";
import { QuestionSection } from "./referral/QuestionSection";
import { SuccessSection } from "./referral/SuccessSection";
import { useReferralChallenge } from "./referral/useReferralChallenge";

loadSound("start", "/sounds/start.mp3");

const Referral: React.FC = () => {
    const reduceMotion = useReducedMotion();
    const {
        user, showPopup, scenario, scenarioAnswered,
        tokens, tokensToday,
        shareOnWhatsApp, shareOnTelegram, handleScenarioAnswer, closePopup,
        wrongAnswer,          // 👈 add
    } = useReferralChallenge();
    const [bgIndex, setBgIndex] = useState(0);
    useEffect(() => {
        if (!showPopup) return;
        const id = setInterval(() => setBgIndex((p) => (p + 1) % BACKGROUND_IMAGES.length), 6000);
        return () => clearInterval(id);
    }, [showPopup]);

    // Tell the Footer to hide when the popup is open
    useEffect(() => {
        if (typeof window === "undefined") return;
        window.dispatchEvent(new CustomEvent("referral-popup-visibility", { detail: { open: showPopup } }));
        return () => {
            window.dispatchEvent(new CustomEvent("referral-popup-visibility", { detail: { open: false } }));
        };
    }, [showPopup]);

    if (!showPopup || !user?.id) return null;

    return (
        <CenteredModal
            open={showPopup}
            onClose={closePopup}
            hideHeader
            maxWidthClass="max-w-2xl"
            maxHeight="92vh"
            fullBleedTop
        >
            <div className="flex flex-col md:flex-row md:h-[min(92vh,640px)]">
                {/* LEFT — background image (desktop only) */}
                <div className="hidden md:block md:w-1/2 relative overflow-hidden shrink-0">
                    {BACKGROUND_IMAGES.map((img, index) => (
                        <div
                            key={index}
                            className={`absolute inset-0 bg-cover bg-center transition-opacity duration-1000 ease-in-out ${index === bgIndex ? "opacity-100" : "opacity-0"}`}
                            style={{ backgroundImage: `url(/${img})` }}
                        />
                    ))}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/30">
                        <motion.div
                            initial={reduceMotion ? {} : { opacity: 0, y: 12 }}
                            animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
                            transition={{ duration: 0.3, delay: 0.1 }}
                            className="absolute bottom-8 left-8 right-8 text-white space-y-3"
                        >
                            <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-md px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase">
                                <span className="relative flex h-1.5 w-1.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75" />
                                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-teal-500" />
                                </span>
                                Weekend Challenge
                            </div>
                            <h1 className="text-3xl font-bold leading-tight tracking-tight">
                                {scenarioAnswered ? "Challenge Complete" : "Clinical Case Challenge"}
                            </h1>
                            <p className="text-white/70 text-sm max-w-xs leading-relaxed">
                                {scenarioAnswered
                                    ? "Share your success and earn rewards."
                                    : "Test your clinical reasoning and earn bonus tokens."}
                            </p>
                        </motion.div>
                    </div>
                </div>

                {/* RIGHT — content */}
                <div className="w-full md:w-1/2 flex flex-col min-h-0 bg-white dark:bg-[#161b22]">
                    {/* Header */}
                    <div className="relative bg-gradient-to-br from-teal-600 via-teal-700 to-blue-800 text-white shrink-0 rounded-t-3xl md:rounded-t-none md:rounded-tr-2xl">
                        <BriefcaseMedical className="absolute -right-8 -top-8 w-28 h-28 opacity-10 rotate-12 pointer-events-none" />
                        <button
                            onClick={closePopup}
                            aria-label="Close"
                            className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 transition-all flex items-center justify-center text-white/80 hover:text-white"
                        >
                            <X className="w-4 h-4" />
                        </button>

                        <div className="relative z-10 px-5 pt-5 pb-5">
                            <div className="flex items-center gap-2.5 mb-2">
                                <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                                    <Award className="w-4 h-4 text-teal-100" />
                                </div>
                                <span className="text-[10px] font-bold uppercase tracking-widest text-teal-100">
                                    Weekend Challenge
                                </span>
                            </div>
                            <h2 className="text-xl font-bold tracking-tight leading-tight">
                                {scenarioAnswered ? "Challenge Mastered" : "Clinical Case Challenge"}
                            </h2>
                            <p className="text-teal-50/85 text-[13px] leading-relaxed mt-1.5">
                                {scenarioAnswered
                                    ? "Brilliant work. Now share the knowledge and earn even more."
                                    : "Correct diagnosis earns you bonus tokens. Ready to prove your skills?"}
                            </p>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4">
                        {scenario && !scenarioAnswered ? (
                            <QuestionSection
                                scenario={scenario}
                                onAnswer={handleScenarioAnswer}
                                reduceMotion={!!reduceMotion}
                                wrongAnswer={wrongAnswer}      // 👈 add
                            />
                        ) : scenarioAnswered ? (
                            <SuccessSection
                                tokensToday={tokensToday}
                                tokens={tokens}
                                onWhatsAppShare={shareOnWhatsApp}
                                onTelegramShare={shareOnTelegram}
                                onClose={closePopup}
                                reduceMotion={!!reduceMotion}
                            />
                        ) : (
                            <div className="flex items-center justify-center h-48">
                                <div className="text-center">
                                    <div className="w-10 h-10 border-4 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                                    <p className="text-slate-500 dark:text-slate-400 text-sm">Loading challenge…</p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Footer — question state only */}
                    {!scenarioAnswered && scenario && (
                        <div
                            className="px-5 py-2.5 bg-white dark:bg-[#161b22] shrink-0 flex items-center justify-center gap-1.5 border-t border-slate-100 dark:border-slate-800/60"
                            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)" }}
                        >
                            <Sparkles className="w-3 h-3 text-teal-500" />
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Test your clinical reasoning
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </CenteredModal>
    );
};

export default Referral;