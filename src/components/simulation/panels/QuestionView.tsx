// src/components/simulation/panels/QuestionView.tsx
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    ChevronLeft,
    ChevronRight,
    Clock,
    CornerRightDown,
    Flag,
    RefreshCw,
} from "lucide-react";
import type { SimulationQuestion } from "../types";
import { formatTime } from "../hooks/useExamTimer";

type Props = {
    questions: SimulationQuestion[];
    currentIndex: number;
    answers: Record<string, string>;
    flags: string[];
    skipped: string[];
    timeLeft: number;
    loudWarning: boolean;
    mediaAllowed: boolean;
    cameraStream: MediaStream | null;
    videoEl: HTMLVideoElement | null;
    setVideoEl: (el: HTMLVideoElement | null) => void;
    setCanvasEl: (el: HTMLCanvasElement | null) => void;
    onSelect: (opt: string) => void;
    onFlag: () => void;
    onSkip: () => void;
    onPrev: () => void;
    onNext: () => void;
    onJump: (i: number) => void;
    onSubmit: () => void;
    onReset: () => void;
    onResetMedia: () => void;
};

export const QuestionView = memo(function QuestionView({
    questions,
    currentIndex,
    answers,
    flags,
    skipped,
    timeLeft,
    loudWarning,
    mediaAllowed,
    cameraStream,
    setVideoEl,
    setCanvasEl,
    onSelect,
    onFlag,
    onSkip,
    onPrev,
    onNext,
    onJump,
    onSubmit,
    onReset,
    onResetMedia,
}: Props) {
    const q = questions[currentIndex];
    if (!q) return null;

    return (
        <div className="min-h-screen w-full overflow-x-hidden bg-background text-foreground grid md:grid-cols-3 grid-cols-1 gap-4 md:gap-6 px-2 py-4 md:p-8 hide-scrollbar">
            <div className="md:col-span-2 space-y-4">
                <Card className="min-h-[400px] bg-white dark:bg-gray-900 border-0 shadow-none rounded-2xl">
                    <CardHeader>
                        <CardTitle>
                            Question {currentIndex + 1} of {questions.length}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <p className="font-barlow text-sm leading-relaxed">
                            {q.question_text}
                        </p>
                        <div className="flex flex-col gap-3">
                            {(["A", "B", "C", "D"] as const).map((opt) => {
                                const isSelected = answers[q.id] === opt;
                                const optText = (q as any)[`option_${opt.toLowerCase()}`];
                                return (
                                    <div
                                        key={opt}
                                        onClick={() => onSelect(opt)}
                                        className="flex items-start gap-3 cursor-pointer"
                                    >
                                        <div
                                            className={`w-5 h-5 flex-shrink-0 rounded-full border-2 mt-1 transition-colors duration-200 ${isSelected
                                                ? "bg-blue-500 border-blue-500"
                                                : "bg-white border-gray-400 dark:bg-black dark:border-gray-500"
                                                }`}
                                        />
                                        <span className="whitespace-normal font-barlow text-sm leading-relaxed">
                                            {optText}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>

                <div className="flex flex-wrap justify-center gap-2 mt-4">
                    <Button
                        onClick={onPrev}
                        disabled={currentIndex === 0}
                        className="flex items-center gap-2 border-0"
                    >
                        <ChevronLeft className="w-5 h-5" />
                        Previous
                    </Button>
                    <Button
                        variant="outline"
                        onClick={onFlag}
                        className="flex items-center gap-2 border-0 bg-slate-100"
                    >
                        <Flag className="w-5 h-5" />
                        Flag
                    </Button>
                    <Button
                        variant="ghost"
                        onClick={onSkip}
                        className="flex items-center gap-2 border-0"
                    >
                        Skip
                        <CornerRightDown className="w-5 h-5" />
                    </Button>
                    <Button
                        onClick={onNext}
                        disabled={currentIndex === questions.length - 1}
                        className="flex items-center gap-2 border-0"
                    >
                        Next
                        <ChevronRight className="w-5 h-5" />
                    </Button>
                    <Button
                        variant="default"
                        onClick={onSubmit}
                        disabled={currentIndex !== questions.length - 1}
                        title={
                            currentIndex !== questions.length - 1
                                ? "You must reach the last question to submit"
                                : "Submit your answers"
                        }
                        className="border-0"
                    >
                        Submit & Generate PDF
                    </Button>
                </div>

                <div className="flex justify-center gap-4 mt-2">
                    <Button
                        size="sm"
                        variant="secondary"
                        disabled={skipped.length === 0}
                        className="border-0"
                        onClick={() => {
                            if (skipped.length > 0) {
                                const idx = questions.findIndex(
                                    (q2) => q2.id === skipped[0]
                                );
                                if (idx >= 0) onJump(idx);
                            }
                        }}
                    >
                        ⏭ Skipped ({skipped.length})
                    </Button>
                    <Button
                        size="sm"
                        variant="destructive"
                        disabled={flags.length === 0}
                        className="border-0"
                        onClick={() => {
                            if (flags.length > 0) {
                                const idx = questions.findIndex(
                                    (q2) => q2.id === flags[0]
                                );
                                if (idx >= 0) onJump(idx);
                            }
                        }}
                    >
                        Flagged ({flags.length})
                    </Button>
                </div>

                <div className="flex gap-4 mt-6 items-start">
                    <div className="rounded-lg overflow-hidden w-24 h-16 bg-slate-900">
                        {mediaAllowed && cameraStream ? (
                            <video
                                ref={setVideoEl}
                                className="w-full h-full object-cover"
                                muted
                                autoPlay
                                playsInline
                            />
                        ) : (
                            <p className="text-center text-xs text-gray-400 p-2">
                                Camera not available
                            </p>
                        )}
                    </div>

                    <div className="rounded-lg overflow-hidden w-24 h-16 relative flex items-center justify-center bg-slate-100 dark:bg-slate-800">
                        <canvas
                            ref={setCanvasEl}
                            width={256}
                            height={192}
                            className="w-full h-full"
                        />
                        {loudWarning && (
                            <span className="absolute top-1 left-1 text-[10px] text-red-600 font-bold bg-white px-1 rounded">
                                Loud noise
                            </span>
                        )}
                    </div>

                    <Button
                        size="sm"
                        variant="outline"
                        onClick={onResetMedia}
                        className="flex items-center gap-2 border-0 bg-slate-100"
                    >
                        <RefreshCw className="w-4 h-4" />
                        Reset Cam & Mic
                    </Button>
                </div>
            </div>

            <div className="space-y-2">
                <Card className="bg-transparent text-foreground dark:text-gray-100 shadow-none border-0 rounded-none p-2">
                    <div className="flex items-center justify-center gap-2 mb-2">
                        <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                            Medrae Self-Test: Proctorium Lite
                        </p>
                    </div>
                    <CardHeader className="flex justify-between items-center">
                        <CardTitle>Time Left</CardTitle>
                        <button className="p-1 rounded hover:bg-green-100 transition border-0">
                            <Clock className="w-5 h-5 text-green-600" />
                        </button>
                    </CardHeader>
                    <CardContent className="text-center space-y-2">
                        <p className="text-sm text-muted-foreground">
                            {new Date().toLocaleDateString(undefined, {
                                weekday: "long",
                                year: "numeric",
                                month: "long",
                                day: "numeric",
                            })}
                        </p>
                        <p className="text-2xl font-bold">{formatTime(timeLeft)}</p>
                    </CardContent>
                </Card>

                <Card className="max-h-[400px] overflow-y-auto pr-2 bg-transparent text-foreground dark:text-gray-100 shadow-none border-0 rounded-none custom-scrollbar">
                    <CardHeader className="flex justify-between items-center sticky top-0 bg-background z-10">
                        <CardTitle>Questions</CardTitle>
                        <Button size="sm" variant="ghost" onClick={onReset} className="border-0">
                            Reset
                        </Button>
                    </CardHeader>
                    <CardContent className="grid grid-cols-[repeat(auto-fit,minmax(40px,1fr))] gap-2">
                        {questions.map((q2, i) => (
                            <Button
                                key={q2.id}
                                size="sm"
                                className="border-0"
                                variant={
                                    currentIndex === i
                                        ? "default"
                                        : answers[q2.id]
                                            ? "secondary"
                                            : flags.includes(q2.id)
                                                ? "destructive"
                                                : "outline"
                                }
                                onClick={() => onJump(i)}
                            >
                                {i + 1}
                            </Button>
                        ))}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
});