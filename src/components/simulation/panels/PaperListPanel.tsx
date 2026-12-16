// src/components/simulation/panels/PaperListPanel.tsx
import { memo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, GraduationCap, Lock, X, CheckCircle2, Sparkles } from "lucide-react";
import { PaperCard } from "./PaperCard";
import {
    STUDENT_SIMULATION_SUBSCRIPTION,
    TUTOR_SIMULATION_SUBSCRIPTION,
} from "../constants";
import type { SimulationPaper } from "../types";
import { haptic } from "@/lib/haptics";

type Props = {
    papers: SimulationPaper[];
    isPremium: boolean | null;
    isTutor: boolean;
    loading: boolean;
    premiumOverlayPaper: SimulationPaper | null;
    onCloseOverlay: () => void;
    onOpenOverlay: (p: SimulationPaper) => void;
    onBegin: (p: SimulationPaper) => void;
    onReset: (p: SimulationPaper) => void;
    onBack: () => void;
    onUpgrade: () => void;
    resettingId: string | null;
    paperTitleCount: number;
};

export const PaperListPanel = memo(function PaperListPanel({
    papers,
    isPremium,
    isTutor,
    premiumOverlayPaper,
    onCloseOverlay,
    onOpenOverlay,
    onBegin,
    onReset,
    onBack,
    onUpgrade,
    resettingId,
    paperTitleCount,
}: Props) {
    const handleBack = () => {
        try {
            haptic(20);
        } catch {
            /* ignore */
        }
        onBack();
    };

    return (
        <div className="h-[100dvh] w-full flex flex-col bg-background overflow-hidden">
            <header className="flex-shrink-0 w-full flex items-center gap-3 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-gray-100 dark:border-gray-800 bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80 z-30 safe-top">
                <button
                    onClick={handleBack}
                    aria-label="Go back"
                    className="flex items-center justify-center h-10 w-10 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-all touch-manipulation"
                >
                    <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0 flex-1">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight text-gray-900 dark:text-white truncate">
                        Examination Portal
                    </h1>
                    <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 truncate">
                        {paperTitleCount} paper{paperTitleCount === 1 ? "" : "s"} available
                    </p>
                </div>
            </header>

            <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden no-scrollbar">
                <div className="w-full px-2 py-4 md:p-6 lg:p-10 pb-24 safe-bottom font-sans">
                    <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                        {papers.map((paper) => (
                            <PaperCard
                                key={paper.id}
                                paper={paper}
                                isPremium={isPremium}
                                onBegin={onBegin}
                                onUnlock={onOpenOverlay}
                                onReset={onReset}
                                resettingId={resettingId}
                            />
                        ))}
                    </div>
                </div>
            </div>

            <AnimatePresence>
                {premiumOverlayPaper && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={onCloseOverlay}
                            className="absolute inset-0 bg-black/70 backdrop-blur-md"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="relative max-w-md w-full bg-white dark:bg-gray-900 rounded-3xl shadow-2xl overflow-hidden"
                        >
                            <div
                                className={`relative p-8 text-center ${isTutor
                                    ? "bg-gradient-to-br from-purple-500 via-indigo-500 to-blue-500"
                                    : "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500"
                                    }`}
                            >
                                <div className="absolute top-0 right-0 p-4">
                                    <button
                                        onClick={onCloseOverlay}
                                        className="text-white/80 hover:text-white"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                                <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4 backdrop-blur-sm">
                                    {isTutor ? (
                                        <GraduationCap className="w-12 h-12 text-white" />
                                    ) : (
                                        <Lock className="w-12 h-12 text-white" />
                                    )}
                                </div>
                                <h3 className="text-2xl font-bold text-white mb-2">
                                    {isTutor
                                        ? "Tutor Pro Access Required"
                                        : "Premium Assessment"}
                                </h3>
                                <p className="text-white/90 text-sm">
                                    {premiumOverlayPaper.title}
                                </p>
                            </div>

                            <div className="p-8">
                                <div className="space-y-4 mb-8">
                                    {(isTutor
                                        ? TUTOR_SIMULATION_SUBSCRIPTION.features
                                        : STUDENT_SIMULATION_SUBSCRIPTION.features
                                    ).map((feature, idx) => (
                                        <div
                                            key={idx}
                                            className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400"
                                        >
                                            <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                                            <span>{feature}</span>
                                        </div>
                                    ))}
                                </div>

                                <div className="text-center mb-6">
                                    <span className="text-3xl font-bold">
                                        {isTutor
                                            ? TUTOR_SIMULATION_SUBSCRIPTION.currency
                                            : STUDENT_SIMULATION_SUBSCRIPTION.currency}
                                        {isTutor
                                            ? TUTOR_SIMULATION_SUBSCRIPTION.price
                                            : STUDENT_SIMULATION_SUBSCRIPTION.price}
                                    </span>
                                    <span className="text-sm text-gray-500 dark:text-gray-400">
                                        {" "}
                                        /{" "}
                                        {isTutor
                                            ? TUTOR_SIMULATION_SUBSCRIPTION.duration
                                            : STUDENT_SIMULATION_SUBSCRIPTION.duration}
                                    </span>
                                </div>

                                <button
                                    onClick={onUpgrade}
                                    className={`w-full font-bold py-4 px-6 rounded-2xl transition-all active:scale-95 flex items-center justify-center gap-2 group mb-3 border-0 ${isTutor
                                        ? "bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white"
                                        : "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white"
                                        }`}
                                >
                                    <Sparkles className="w-5 h-5" />
                                    <span>
                                        {isTutor
                                            ? `Upgrade to Tutor Pro — ${TUTOR_SIMULATION_SUBSCRIPTION.currency} ${TUTOR_SIMULATION_SUBSCRIPTION.price}`
                                            : `Unlock All — ${STUDENT_SIMULATION_SUBSCRIPTION.currency} ${STUDENT_SIMULATION_SUBSCRIPTION.price} for ${STUDENT_SIMULATION_SUBSCRIPTION.duration}`}
                                    </span>
                                </button>

                                <button
                                    onClick={onCloseOverlay}
                                    className="w-full text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm font-medium"
                                >
                                    Maybe later
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
});