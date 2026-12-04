// src/components/challenge/BattleScreen.tsx

import { motion } from "framer-motion";
import { Check, Clock, ChevronLeft, ChevronRight, Send, Zap, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BattleScreenProps {
    activeChallenge: any;
    currentQIndex: number;
    setCurrentQIndex: (fn: (i: number) => number) => void;
    answers: string[];
    timeLeft: number;
    handleAnswer: (idx: number, opt: string) => void;
    onSubmitClick: () => void;
}

export function BattleScreen({
    activeChallenge,
    currentQIndex,
    setCurrentQIndex,
    answers,
    timeLeft,
    handleAnswer,
    onSubmitClick,
}: BattleScreenProps) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-slate-50 dark:bg-muted/100 flex flex-col overflow-hidden"
            style={{ willChange: "transform" }}
        >
            {/* Header - Clean, no border */}
            <div className="relative bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-lg">
                <div className="px-4 py-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <div className="relative">
                                <div className="absolute inset-0 bg-blue-500/20 rounded-full blur-xl" />
                                <div className="h-9 w-9 rounded-full overflow-hidden flex items-center justify-center ring-0 ring-primary/20 shadow-none">
                                    <svg
                                        viewBox="0 0 192 192"
                                        xmlns="http://www.w3.org/2000/svg"
                                        className="h-full w-full"
                                        aria-label="MEDRAE Nursing Logo"
                                    >
                                        <rect x="0" y="0" width="192" height="192" rx="35" fill="#FFFFFF" />
                                        <path
                                            d="M96 169 C91 165 31 116 20 91 C8 64 23 38 48 32 C67 27 84 35 96 50 C108 35 125 27 144 32 C169 38 184 64 172 91 C161 116 101 165 96 169 Z"
                                            fill="#FF1F1F"
                                        />
                                        <path d="M44 82 L96 63 L150 82 L96 101 Z" fill="#FFFFFF" />
                                        <path
                                            d="M62 88 V105 C62 111 77 119 96 122 C115 119 130 111 130 105 V88 L96 101 Z"
                                            fill="#FFFFFF"
                                        />
                                        <path
                                            d="M62 91 V105 C62 111 77 119 96 122 C115 119 130 111 130 105 V91"
                                            fill="none"
                                            stroke="#FF1F1F"
                                            strokeWidth="3"
                                            strokeLinecap="round"
                                        />
                                        <path d="M96 82 V101" stroke="#FF1F1F" strokeWidth="2.5" />
                                        <circle cx="94" cy="82" r="3.5" fill="#FF1F1F" />
                                        <path
                                            d="M94 82 C86 86 75 88 63 89"
                                            fill="none"
                                            stroke="#FF1F1F"
                                            strokeWidth="2"
                                        />
                                        <path
                                            d="M63 89 C61 94 61 98 61 103"
                                            fill="none"
                                            stroke="#FFFFFF"
                                            strokeWidth="2.5"
                                            strokeLinecap="round"
                                        />
                                        <circle cx="61" cy="105" r="4" fill="#FFFFFF" />
                                        <path d="M57 108 L65 108 L67 122 C63 124 59 124 55 122 Z" fill="#FFFFFF" />
                                    </svg>
                                </div>
                            </div>
                            <div>
                                <h2 className="text-xs text-slate-900 dark:text-white uppercase tracking-tight leading-none">
                                    Medrae Nursing Challenge
                                </h2>
                                <p className="text-[8px] font-bold text-slate-400 tracking-widest mt-0.5">
                                    {activeChallenge?.status === "self" ? "Setting Benchmark" : "Peer Challenge"}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="relative">
                                <svg className="w-11 h-11 transform -rotate-90">
                                    <circle
                                        cx="22"
                                        cy="22"
                                        r="18"
                                        stroke="currentColor"
                                        strokeWidth="2.5"
                                        fill="none"
                                        className="text-slate-200 dark:text-slate-700"
                                    />
                                    <circle
                                        cx="22"
                                        cy="22"
                                        r="18"
                                        stroke="currentColor"
                                        strokeWidth="2.5"
                                        fill="none"
                                        strokeDasharray={`${2 * Math.PI * 18}`}
                                        strokeDashoffset={`${2 * Math.PI * 18 * (1 - timeLeft / 300)}`}
                                        className={`transition-all duration-1000 ${timeLeft < 30 ? "text-rose-500" : "text-blue-500"}`}
                                    />
                                </svg>
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <span
                                        className={`text-xs tabular-nums ${timeLeft < 30 ? "text-rose-500 animate-pulse" : "text-slate-700 dark:text-slate-300"}`}
                                    >
                                        {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
                                    </span>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-[8px] text-slate-400 uppercase tracking-widest">Question</p>
                                <p className="text-lg text-slate-800 dark:text-white">
                                    {currentQIndex + 1}{" "}
                                    <span className="text-xs text-slate-400">/ {activeChallenge.questions.length}</span>
                                </p>
                            </div>
                        </div>
                    </div>
                    {/* Progress bar — color shifts by quarter, no dots */}
                    {(() => {
                        const total = activeChallenge.questions.length;
                        const progress = (currentQIndex + 1) / total;

                        let barColor = "from-blue-500 to-indigo-500";
                        if (progress > 0.25 && progress <= 0.5) {
                            barColor = "from-cyan-500 to-blue-500";
                        } else if (progress > 0.5 && progress <= 0.75) {
                            barColor = "from-amber-500 to-orange-500";
                        } else if (progress > 0.75 && progress < 1) {
                            barColor = "from-orange-500 to-rose-500";
                        } else if (progress >= 1) {
                            barColor = "from-emerald-500 to-green-500";
                        }

                        return (
                            <div className="mt-3 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <motion.div
                                    className={`h-full bg-gradient-to-r ${barColor} rounded-full`}
                                    initial={{ width: "0%" }}
                                    animate={{ width: `${progress * 100}%` }}
                                    transition={{ duration: 0.3, ease: "easeOut" }}
                                />
                            </div>
                        );
                    })()}
                </div>
            </div>

            {/* Main Content - Edge to edge */}
            <div className="flex-1 overflow-y-auto custom-scrollbar">
                <div className="px-4 py-6 md:py-8 max-w-2xl mx-auto">
                    <motion.div
                        key={currentQIndex}
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        transition={{ duration: 0.3 }}
                        className="space-y-5"
                    >
                        {/* Tags - Clean, no border */}
                        <div className="flex items-center gap-2 flex-wrap">
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 backdrop-blur-sm">
                                <Zap size={11} className="text-blue-600 fill-current" />
                                <span className="text-[10px] text-blue-600 tracking-wider">Clinical</span>
                            </div>
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10">
                                <Trophy size={11} className="text-amber-600" />
                                <span className="text-[10px] text-amber-600 tracking-wider">
                                    {activeChallenge?.status === "self" ? "Target" : "vs Peer"}
                                </span>
                            </div>
                        </div>

                        {/* Question - Reasonable font size */}
                        <div className="space-y-3">
                            <h3 className="text-lg md:text-xl lg:text-2xl font-bold leading-snug text-slate-900 dark:text-slate-100">
                                {activeChallenge.questions[currentQIndex].question_text}
                            </h3>
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="p-3 rounded-xl bg-blue-50 dark:bg-blue-500/5"
                            >
                                <p className="text-[11px] font-medium text-blue-700 dark:text-blue-300 flex items-center gap-2">
                                    <span className="text-sm">Hi</span>
                                    {currentQIndex === 0 && "Let's begin! Read carefully and choose the best answer."}
                                    {currentQIndex === Math.floor(activeChallenge.questions.length / 2) &&
                                        "You're doing great! Keep the momentum going!"}
                                    {currentQIndex === activeChallenge.questions.length - 2 &&
                                        "Almost there! One final push!"}
                                    {currentQIndex > 0 &&
                                        currentQIndex < Math.floor(activeChallenge.questions.length / 2) &&
                                        currentQIndex !== Math.floor(activeChallenge.questions.length / 2) &&
                                        "Stay focused, you've got this!"}
                                    {currentQIndex > Math.floor(activeChallenge.questions.length / 2) &&
                                        currentQIndex < activeChallenge.questions.length - 2 &&
                                        "Excellent progress! Keep going!"}
                                </p>
                            </motion.div>
                        </div>

                        {/* Options - Clean, no borders */}
                        <div className="grid grid-cols-1 gap-2.5 mt-5">
                            {["A", "B", "C", "D"].map((opt, optIndex) => {
                                const optionText =
                                    activeChallenge.questions[currentQIndex][`option_${opt.toLowerCase()}`];
                                const isSelected = answers[currentQIndex] === opt;
                                return (
                                    <motion.button
                                        key={opt}
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: optIndex * 0.05 }}
                                        onClick={() => {
                                            if (navigator.vibrate) navigator.vibrate(30);
                                            handleAnswer(currentQIndex, opt);
                                        }}
                                        className={`group relative p-3.5 rounded-xl text-left transition-all duration-300 flex items-start gap-3 active:scale-[0.99] ${isSelected
                                            ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xl shadow-blue-500/30"
                                            : "bg-white dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-700/50"
                                            }`}
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        <div
                                            className={`relative z-10 h-7 w-7 shrink-0 rounded-lg flex items-center justify-center text-xs transition-all duration-200 ${isSelected
                                                ? "bg-white/20 text-white"
                                                : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 group-hover:bg-blue-100 dark:group-hover:bg-blue-500/20"
                                                }`}
                                        >
                                            {opt}
                                        </div>
                                        <span
                                            className={`relative z-10 font-medium text-sm md:text-base leading-relaxed flex-1 ${isSelected ? "text-white" : "text-slate-700 dark:text-slate-300"
                                                }`}
                                        >
                                            {optionText}
                                        </span>
                                        {isSelected && (
                                            <motion.div
                                                initial={{ scale: 0 }}
                                                animate={{ scale: 1 }}
                                                className="absolute right-3 top-1/2 -translate-y-1/2"
                                            >
                                                <Check size={18} className="text-white" />
                                            </motion.div>
                                        )}
                                    </motion.button>
                                );
                            })}
                        </div>

                        {/* Progress indicator - Clean, no border */}
                        <div className="mt-5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/20">
                            <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-4">
                                    <div className="flex items-center gap-1.5">
                                        <Check size={11} className="text-emerald-500" />
                                        <span className="font-medium text-slate-600 dark:text-slate-400 text-[10px]">
                                            Answered: {answers.filter((a) => a).length}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <Clock size={11} className="text-amber-500" />
                                        <span className="font-medium text-slate-600 dark:text-slate-400 text-[10px]">
                                            Remaining: {activeChallenge.questions.length - answers.filter((a) => a).length}
                                        </span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="text-[9px] font-mono text-slate-400">
                                        Q{currentQIndex + 1}/{activeChallenge.questions.length}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>

            {/* Bottom Navigation - Clean, no border */}
            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-lg">
                <div className="px-4 py-3 max-w-2xl mx-auto">
                    <div className="flex items-center gap-3">
                        <Button
                            variant="outline"
                            onClick={() => {
                                if (navigator.vibrate) navigator.vibrate(20);
                                setCurrentQIndex((i) => Math.max(i - 1, 0));
                            }}
                            disabled={currentQIndex === 0}
                            className="flex-1 h-11 rounded-xl font-bold active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 bg-white dark:bg-slate-800 border-0 shadow-sm"
                        >
                            <ChevronLeft className="mr-2 w-4 h-4" />
                            <span className="hidden sm:inline text-xs">Previous</span>
                        </Button>
                        {currentQIndex < activeChallenge.questions.length - 1 ? (
                            <Button
                                onClick={() => {
                                    if (navigator.vibrate) navigator.vibrate(20);
                                    setCurrentQIndex((i) =>
                                        Math.min(i + 1, activeChallenge.questions.length - 1)
                                    );
                                }}
                                className="flex-1 h-11 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 dark:from-blue-600 dark:to-indigo-600 text-white font-bold active:scale-95 transition-all shadow-lg border-0"
                            >
                                <span className="hidden sm:inline text-xs">Next</span>
                                <ChevronRight className="ml-2 w-4 h-4" />
                            </Button>
                        ) : (
                            <Button
                                onClick={() => {
                                    if (navigator.vibrate) navigator.vibrate(50);
                                    onSubmitClick();
                                }}
                                className="flex-1 h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 text-white font-bold active:scale-95 transition-all shadow-lg shadow-emerald-500/20 border-0"
                            >
                                <Send className="mr-2 w-4 h-4" />
                                Submit
                            </Button>
                        )}
                    </div>
                    <p className="text-center text-[8px] font-medium text-slate-400 mt-1.5">
                        Tap option to select • Swipe to navigate
                    </p>
                </div>
            </div>
        </motion.div>
    );
}