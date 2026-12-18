import { memo, useState, useEffect } from "react";
import { motion } from "framer-motion";
import { AlertCircle, Eye } from "lucide-react";
import type { TriviaQuestion } from "./types";

// ── QUESTION OPTION ───────────────────────────────────────────
export const QuestionOption = memo(
    ({
        letter,
        text,
        isSelected,
        isDisabled,
        onClick,
    }: {
        letter: string;
        text: string;
        isSelected: boolean;
        isDisabled: boolean;
        onClick: () => void;
    }) => (
        <motion.div
            whileTap={!isDisabled ? { scale: 0.98 } : {}}
            transition={{ type: "spring", stiffness: 500, damping: 20 }}
            className={`flex items-start gap-4 cursor-pointer p-2 rounded-lg transition-colors ${!isDisabled ? "hover:bg-gray-100 dark:hover:bg-gray-800" : ""
                }`}
            onClick={onClick}
        >
            <div
                className={`w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-all duration-150
                    ${isSelected
                        ? "bg-blue-600 border-blue-600"
                        : "border-gray-400 bg-white dark:bg-gray-800"
                    }`}
            >
                {isSelected && <div className="w-2 h-2 bg-white rounded-full" />}
            </div>
            <p className="text-sm break-words leading-relaxed">{text}</p>
        </motion.div>
    )
);
QuestionOption.displayName = "QuestionOption";

// ── TIME WARNING ──────────────────────────────────────────────
export const TimeWarning = memo(
    ({ timeLeft, onDismiss }: { timeLeft: number; onDismiss: () => void }) => {
        const [show, setShow] = useState(true);

        useEffect(() => {
            const timer = setTimeout(() => {
                setShow(false);
                onDismiss();
            }, 8000);
            return () => clearTimeout(timer);
        }, [onDismiss]);

        if (!show) return null;

        return (
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="mb-4 p-4 bg-amber-50 dark:bg-amber-900/30 border-0 rounded-xl"
            >
                <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                        <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                            Time is running out!
                        </p>
                        <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                            {timeLeft <= 30 ? (
                                <span className="font-bold text-red-600 dark:text-red-400">
                                    Less than {timeLeft} seconds remaining! Auto-submitting soon...
                                </span>
                            ) : (
                                <span>
                                    You have {Math.floor(timeLeft / 60)} minute
                                    {Math.floor(timeLeft / 60) !== 1 ? "s" : ""} left.
                                    Work on your speed to get better and come back tomorrow for more practice!
                                </span>
                            )}
                        </p>
                        <div className="mt-2 w-full bg-amber-200 dark:bg-amber-800/50 rounded-full h-1.5">
                            <div
                                className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-1000"
                                style={{ width: `${(timeLeft / 300) * 100}%` }}
                            />
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            setShow(false);
                            onDismiss();
                        }}
                        className="text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-200"
                    >
                        ✕
                    </button>
                </div>
            </motion.div>
        );
    }
);
TimeWarning.displayName = "TimeWarning";

// ── QUESTION CARD ─────────────────────────────────────────────
interface QuestionCardProps {
    question: TriviaQuestion | undefined;
    questionIndex: number;
    totalQuestions: number;
    answers: Record<string, string>;
    started: boolean;
    completed: boolean;
    showTimeWarning: boolean;
    timeLeft: number;
    onDismissWarning: () => void;
    onAnswer: (questionId: string, letter: string) => void;
    /** Count of students who attempted today (0 = hidden). */
    attemptsToday: number;
}

export function TriviaQuestionCard({
    question,
    questionIndex,
    totalQuestions,
    answers,
    started,
    completed,
    showTimeWarning,
    timeLeft,
    onDismissWarning,
    onAnswer,
    attemptsToday,
}: QuestionCardProps) {
    if (!question) return null;

    return (
        <div className="w-full min-h-[200px]">
            {showTimeWarning && started && (
                <TimeWarning timeLeft={timeLeft} onDismiss={onDismissWarning} />
            )}

            <motion.div
                key={questionIndex}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2 }}
            >
                <div className="w-full bg-gray-50 dark:bg-muted/40 rounded-xl">
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-0 p-4">
                        Question {questionIndex + 1} of {totalQuestions}
                    </p>
                    <p className="font-semibold text-lg mb-6 mt-0 p-2 leading-relaxed">
                        {question.question_text}
                    </p>
                    <div className="flex flex-col gap-3 p-4">
                        {(["A", "B", "C", "D"] as const).map((letter) => {
                            const text = question[
                                `option_${letter.toLowerCase()}` as keyof TriviaQuestion
                            ] as string;
                            const isSelected = answers[question.id] === letter;
                            const isDisabled = !started || completed;

                            return (
                                <QuestionOption
                                    key={letter}
                                    letter={letter}
                                    text={text}
                                    isSelected={isSelected}
                                    isDisabled={isDisabled}
                                    onClick={() => onAnswer(question.id, letter)}
                                />
                            );
                        })}
                    </div>

                    {/* Number of students who attempted today — simple, below options */}
                    {attemptsToday > 0 && (
                        <div className="flex items-center justify-center gap-1.5 pb-3 px-4 text-[11px] font-medium text-muted-foreground">
                            <Eye className="w-3.5 h-3.5" />
                            {attemptsToday === 1
                                ? "1 medical student competed today"
                                : `${attemptsToday} medical students competed today`}
                        </div>
                    )}
                </div>
            </motion.div>
        </div>
    );
}