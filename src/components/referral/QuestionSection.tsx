import { ChevronRight } from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { Scenario } from "./types";

export const QuestionSection: React.FC<{
    scenario: Scenario;
    onAnswer: (index: number) => void;
    reduceMotion: boolean;
    wrongAnswer: number | null;
}> = ({ scenario, onAnswer, reduceMotion, wrongAnswer }) => {
    const options = [scenario.option_1, scenario.option_2, scenario.option_3, scenario.option_4];

    // Small internal flag so we can show the tiny "Try again" label briefly.
    const [showWrongLabel, setShowWrongLabel] = useState<number | null>(null);
    useEffect(() => {
        if (wrongAnswer == null) { setShowWrongLabel(null); return; }
        setShowWrongLabel(wrongAnswer);
        const t = window.setTimeout(() => setShowWrongLabel(null), 1400);
        return () => window.clearTimeout(t);
    }, [wrongAnswer]);

    return (
        <div className="flex flex-col gap-4">
            <motion.div
                initial={reduceMotion ? {} : { opacity: 0, y: 8 }}
                animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
                transition={{ duration: 0.26, delay: 0.08 }}
                className="rounded-2xl bg-slate-50 dark:bg-white/[0.03] p-4 sm:p-5"
            >
                <p className="text-slate-800 dark:text-slate-100 font-semibold text-[14.5px] leading-relaxed break-words">
                    {scenario.question}
                </p>
            </motion.div>

            <div className="flex flex-col gap-2">
                {options.map((opt, idx) => {
                    const answerValue = idx + 1;
                    const isWrong = wrongAnswer === answerValue;
                    const showLabel = showWrongLabel === answerValue;

                    return (
                        <motion.button
                            key={idx}
                            initial={reduceMotion ? {} : { opacity: 0, x: -8 }}
                            animate={
                                isWrong && !reduceMotion
                                    ? { opacity: 1, x: [0, -6, 6, -4, 4, 0] }
                                    : reduceMotion ? {} : { opacity: 1, x: 0 }
                            }
                            transition={
                                isWrong && !reduceMotion
                                    ? { duration: 0.32, ease: "easeInOut" }
                                    : { duration: 0.22, delay: 0.14 + idx * 0.04 }
                            }
                            whileTap={reduceMotion ? {} : { scale: 0.98 }}
                            onClick={() => onAnswer(answerValue)}
                            disabled={isWrong}
                            className={`flex items-center gap-3 w-full text-left p-3.5 rounded-xl transition-colors group ${isWrong
                                ? "bg-rose-50 dark:bg-rose-500/10 ring-1 ring-rose-200 dark:ring-rose-500/30"
                                : "bg-slate-50 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.06] active:bg-slate-200/70 dark:active:bg-white/[0.09]"
                                }`}
                        >
                            <span
                                className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-[11px] font-bold transition-colors ${isWrong
                                    ? "bg-rose-500 text-white"
                                    : "bg-white dark:bg-white/[0.08] text-slate-500 dark:text-slate-400 group-hover:bg-teal-600 group-hover:text-white"
                                    }`}
                            >
                                {String.fromCharCode(65 + idx)}
                            </span>

                            <span
                                className={`text-[13px] font-medium leading-snug break-words flex-1 ${isWrong
                                    ? "text-rose-700 dark:text-rose-300"
                                    : "text-slate-700 dark:text-slate-200"
                                    }`}
                            >
                                {opt}
                            </span>

                            {showLabel ? (
                                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 shrink-0">
                                    Try again
                                </span>
                            ) : (
                                <ChevronRight
                                    className={`w-4 h-4 shrink-0 transition-colors ${isWrong
                                        ? "text-rose-400"
                                        : "text-slate-300 dark:text-slate-600 group-hover:text-teal-500"
                                        }`}
                                />
                            )}
                        </motion.button>
                    );
                })}
            </div>
        </div>
    );
};