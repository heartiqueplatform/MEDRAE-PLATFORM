// src/components/QuizPage/ExplanationOverlay.tsx

"use client";

import { X, CheckCircle2, AlertCircle, BookOpen, Lightbulb, PlayCircle } from "lucide-react";
import { Flashcard } from "@/components/Flashcard";
import { useEffect, useRef, useState, useMemo } from "react";

type ExplanationOverlayProps = {
    open: boolean;
    onClose: () => void;
    isCorrect: boolean;
    correctAnswer: string;
    explanation?: string;
    additional?: string;
    imageUrl?: string;
    videoUrl?: string;
};

// ── Image with onError fallback ──────────────────────────
function ExplanationImage({ src, alt }: { src: string; alt: string }) {
    const [failed, setFailed] = useState(false);
    useEffect(() => { setFailed(false); }, [src]);

    if (failed) {
        return (
            <div className="flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 h-full w-full">
                <BookOpen className="w-8 h-8" />
                <span className="text-[10px] mt-1">Image unavailable offline</span>
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt}
            onError={() => setFailed(true)}
            className="object-cover w-full h-full"
        />
    );
}

export function ExplanationOverlay({
    open,
    onClose,
    isCorrect,
    correctAnswer,
    explanation,
    additional,
    imageUrl,
    videoUrl,
}: ExplanationOverlayProps) {
    const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
    const contentRef = useRef<HTMLDivElement>(null);

    const CORRECT_VERDICTS = [
        "Correct Answer",
        "Answer Confirmed",
        "Well Done",
        "Accurate Response",
        "That's Right",
    ];

    const WRONG_VERDICTS = [
        "Incorrect Answer",
        "Review Answer",
        "Not Quite",
        "Answer Missed",
        "Needs Review",
    ];

    const verdict = useMemo(() => {
        const pool = isCorrect ? CORRECT_VERDICTS : WRONG_VERDICTS;
        const seed = (correctAnswer || "").length + (explanation || "").length;
        return pool[seed % pool.length];
    }, [isCorrect, correctAnswer, explanation]);

    useEffect(() => {
        if (open) {
            setHasScrolledToBottom(false);
            if (contentRef.current) contentRef.current.scrollTop = 0;
        }
    }, [open, explanation, additional, imageUrl, videoUrl]);

    useEffect(() => {
        if (!open) return;
        const originalBody = document.body.style.overflow;
        const originalHtml = document.documentElement.style.overflow;
        document.body.style.overflow = "hidden";
        document.documentElement.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = originalBody;
            document.documentElement.style.overflow = originalHtml;
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const el = contentRef.current;
        if (!el) return;

        const handleScroll = () => {
            const { scrollTop, scrollHeight, clientHeight } = el;
            const isScrollable = scrollHeight > clientHeight;
            const isAtBottom = scrollTop + clientHeight >= scrollHeight - 10;

            if (isAtBottom && isScrollable && !hasScrolledToBottom) {
                setHasScrolledToBottom(true);
                if (navigator.vibrate) navigator.vibrate(10);
            }
        };

        el.addEventListener("scroll", handleScroll, { passive: true });
        window.addEventListener("resize", handleScroll);

        const timeoutId = setTimeout(handleScroll, 120);

        return () => {
            el.removeEventListener("scroll", handleScroll);
            window.removeEventListener("resize", handleScroll);
            clearTimeout(timeoutId);
        };
    }, [open, hasScrolledToBottom, explanation, additional, imageUrl, videoUrl]);

    if (!open) return null;

    const renderAsBulletPoints = (text: string) => {
        const sentences = text
            .split(/(?<=[.!?])\s+/)
            .map((s) => s.trim())
            .filter(Boolean);

        if (sentences.length <= 2) {
            return (
                <p className="text-[14px] leading-[1.6] text-slate-700 dark:text-slate-300 font-medium">
                    {text}
                </p>
            );
        }

        return (
            <div className="space-y-2">
                {sentences.map((sentence, idx) => (
                    <div
                        key={idx}
                        className="text-[14px] leading-[1.6] text-slate-700 dark:text-slate-300 font-medium"
                    >
                        {sentence}
                    </div>
                ))}
            </div>
        );
    };

    const renderAdditionalAsBulletPoints = (text: string) => {
        let sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
        sentences = sentences.map((s) => s.trim()).filter((s) => s.length > 0);

        if (sentences.length <= 2) {
            return (
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-600 dark:text-slate-400 italic">
                    {text}
                </p>
            );
        }

        return (
            <ul className="space-y-2 list-disc pl-5">
                {sentences.map((sentence, idx) => (
                    <li
                        key={idx}
                        className="whitespace-pre-wrap text-[13px] leading-relaxed text-slate-600 dark:text-slate-400 italic"
                    >
                        {sentence}
                    </li>
                ))}
            </ul>
        );
    };

    const isContentScrollable = () => {
        const el = contentRef.current;
        if (!el) return false;
        return el.scrollHeight > el.clientHeight;
    };

    return (
        <div
            className="fixed inset-0 z-[9999] flex flex-col
                       bg-white dark:bg-[#0d1117]"
        >
            {/* Header — no border, tighter padding */}
            <div
                className="px-3 sm:px-4 py-3 flex items-center justify-between shrink-0
                           bg-white dark:bg-[#0d1117]"
            >
                <div className="flex items-start gap-2 min-w-0">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h2 className="font-bold text-base leading-tight text-slate-900 dark:text-white">
                                {verdict}
                            </h2>
                            {isCorrect ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                            )}
                        </div>

                        <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                            {isCorrect ? (
                                <>
                                    You selected{" "}
                                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                        {correctAnswer}
                                    </span>
                                </>
                            ) : (
                                <>
                                    Correct answer:{" "}
                                    <span className="font-bold text-slate-900 dark:text-white">
                                        {correctAnswer}
                                    </span>
                                </>
                            )}
                        </p>
                    </div>
                </div>

                <button
                    onClick={onClose}
                    aria-label="Close"
                    className="h-9 w-9 rounded-full flex items-center justify-center shrink-0
                               text-slate-400
                               active:bg-slate-100 dark:active:bg-white/5
                               transition-colors"
                    style={{ touchAction: "manipulation" }}
                >
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* Scroll container — no border/shadow, tighter edge padding */}
            <div
                ref={contentRef}
                className="flex-1 min-h-0 overflow-y-auto hide-scrollbar"
            >
                <div className="mx-auto w-full max-w-2xl xl:max-w-3xl px-3 sm:px-4 py-3 sm:py-4 space-y-3">
                    {/* Media (optional) */}
                    {(imageUrl || videoUrl) && (
                        <div className="space-y-2">
                            {imageUrl && (
                                <div className="relative rounded-lg overflow-hidden aspect-video
                                                bg-slate-100 dark:bg-[#0d1117]">
                                    <ExplanationImage src={imageUrl} alt="Explanation" />
                                </div>
                            )}

                            {videoUrl && (
                                <div className="relative rounded-lg overflow-hidden aspect-video
                                                bg-slate-100 dark:bg-[#0d1117]
                                                flex items-center justify-center">
                                    <div className="flex flex-col items-center gap-2 text-slate-400">
                                        <PlayCircle className="w-10 h-10" />
                                        <span className="text-xs font-bold uppercase tracking-wider">
                                            Video tutorial
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Concept breakdown — no border */}
                    {explanation && (
                        <section className="space-y-2 rounded-xl p-3 sm:p-4
                                            bg-slate-50 dark:bg-[#161b22]">
                            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                                <BookOpen className="w-4 h-4" />
                                <h3 className="font-bold text-[11px] uppercase tracking-wider">
                                    Concept breakdown
                                </h3>
                            </div>
                            {renderAsBulletPoints(explanation)}
                        </section>
                    )}

                    {/* Expert insights — no border */}
                    {additional && (
                        <section className="rounded-xl p-3 sm:p-4 space-y-2
                                            bg-purple-50/60 dark:bg-purple-400/[0.08]">
                            <div className="flex items-center gap-2
                                            text-purple-700 dark:text-purple-300">
                                <Lightbulb className="w-4 h-4" />
                                <h3 className="font-bold text-[11px] uppercase tracking-wider">
                                    Expert insights
                                </h3>
                            </div>
                            {renderAdditionalAsBulletPoints(additional)}
                        </section>
                    )}

                    {/* Flashcard — no border */}
                    <div className="w-full rounded-xl overflow-hidden
                                    bg-white dark:bg-[#0d1117]">
                        <Flashcard />
                    </div>

                    <div className="h-1" />
                </div>
            </div>

            {/* Footer — no border */}
            <div
                className={`shrink-0 px-3 py-2.5 transition-colors duration-300
                            ${hasScrolledToBottom
                        ? "bg-emerald-50 dark:bg-emerald-400/[0.08]"
                        : "bg-white dark:bg-[#0d1117]"
                    }`}
            >
                <button
                    onClick={onClose}
                    className={`block mx-auto w-full max-w-xs sm:max-w-sm
                                py-2.5 px-6 rounded-full font-bold text-[13px]
                                transition-transform active:scale-[0.98]
                                ${hasScrolledToBottom
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200"
                        }`}
                    style={{ touchAction: "manipulation" }}
                >
                    {hasScrolledToBottom ? "Perfect! Got it." : "Got it, Thanks!"}
                </button>

                {!hasScrolledToBottom && isContentScrollable() && (
                    <p className="text-[11px] text-center mt-1.5
                                  text-slate-400 dark:text-slate-500
                                  animate-pulse">
                        ↓ Keep scrolling for a surprise ↓
                    </p>
                )}
                {hasScrolledToBottom && (
                    <p className="text-[11px] text-center mt-1.5
                                  text-emerald-600 dark:text-emerald-400">
                        You reached the end. Amazing.
                    </p>
                )}
            </div>
        </div>
    );
}