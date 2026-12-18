// src/components/ErrorBoundary.tsx

import React from "react";
import { RefreshCw, ChevronLeft, Check } from "lucide-react";
import OfflineLottie from "@/components/OfflineLottie";

interface Props {
    children: React.ReactNode;
    /** What to render when a crash is caught. Defaults to a friendly UI. */
    fallback?: React.ReactNode;
    /** Optional label for console logs — helps you spot which boundary fired. */
    label?: string;
}

interface State {
    hasError: boolean;
    error?: Error;
    isChunkError?: boolean;
}

function isChunkLoadError(error?: Error): boolean {
    if (!error?.message) return false;
    const m = error.message.toLowerCase();
    return (
        m.includes("failed to fetch dynamically imported module") ||
        m.includes("importing a module script failed") ||
        m.includes("loading chunk") ||
        m.includes("loading css chunk") ||
        m.includes("dynamically imported module") ||
        m.includes("error loading dynamically imported module")
    );
}

const vibrate = (pattern: number | number[] = 20) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(pattern);
    }
};

export class ErrorBoundary extends React.Component<Props, State> {
    state: State = { hasError: false };

    static getDerivedStateFromError(error: Error): State {
        return {
            hasError: true,
            error,
            isChunkError: isChunkLoadError(error),
        };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error(
            `[ErrorBoundary${this.props.label ? ` · ${this.props.label}` : ""}]`,
            error,
            info.componentStack
        );
    }

    private handleRetry = () => {
        vibrate(15);
        window.location.reload();
    };

    private handleGoBack = () => {
        vibrate(15);
        if (window.history.length > 1) {
            window.history.back();
        } else {
            window.location.replace("/");
        }
    };

    render() {
        if (!this.state.hasError) {
            return this.props.children;
        }

        if (this.props.fallback) {
            return this.props.fallback;
        }

        const online =
            typeof navigator !== "undefined" && navigator.onLine !== false;
        const isChunk = !!this.state.isChunkError;

        // ── Clean, natural copy ──
        const title = !online
            ? "You're offline"
            : isChunk
                ? "This page isn't ready yet"
                : "Something went wrong";

        const message = !online
            ? "This page hasn't been saved to your device yet. Connect to the internet and we'll load it for you."
            : isChunk
                ? "We couldn't load this page right now. Please try again — it usually works on the second attempt."
                : "We hit an unexpected bump. Try again, and if it keeps happening, our team is here to help.";

        const reassurance = !online
            ? [
                "Cached lessons and notes stay available",
                "Your progress is saved locally",
                "Everything syncs automatically on reconnect",
            ]
            : isChunk
                ? [
                    "Your progress is safe — nothing was lost",
                    "Most pages load fine after a retry",
                    "If it keeps happening, chat with us on WhatsApp",
                ]
                : [
                    "Your progress is safe — nothing was lost",
                    "Try again — most bumps fix themselves",
                    "If it keeps happening, chat with us on WhatsApp",
                ];

        return (
            <div
                className="fixed inset-0 z-[2147483646]
                           bg-white dark:bg-[#0d1117]
                           flex flex-col
                           animate-in fade-in duration-200"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="eb-title"
                aria-describedby="eb-desc"
            >
                <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
                    <div className="
                        min-h-full
                        flex flex-col items-center justify-center
                        px-5 sm:px-8 lg:px-12
                        py-8 sm:py-10
                        max-w-2xl mx-auto w-full
                    ">
                        {/* Lottie */}
                        <div className="
                            w-48 h-48
                            sm:w-60 sm:h-60
                            md:w-72 md:h-72
                            lg:w-80 lg:h-80
                            xl:w-[360px] xl:h-[360px]
                            shrink-0
                        ">
                            <OfflineLottie />
                        </div>

                        {/* Text */}
                        <div className="mt-6 sm:mt-8 text-center space-y-3 max-w-md">
                            <h2
                                id="eb-title"
                                className="
                                    text-2xl sm:text-3xl lg:text-4xl
                                    font-bold tracking-tight
                                    text-slate-900 dark:text-white
                                "
                            >
                                {title}
                            </h2>

                            <p
                                id="eb-desc"
                                className="
                                    text-sm sm:text-base
                                    text-slate-500 dark:text-slate-400
                                    leading-relaxed
                                "
                            >
                                {message}
                            </p>

                            {/* Small brand footer — subtle, not leading the sentence */}
                            <p className="text-[11px] font-semibold tracking-wide uppercase text-slate-400 dark:text-slate-500 pt-1">
                                <span className="text-red-600 dark:text-red-500">Medrae</span>{" "}
                                <span className="text-slate-500 dark:text-slate-400">Nursing</span>
                            </p>
                        </div>

                        {/* Feature list */}
                        <div className="
                            mt-6 sm:mt-8
                            w-full max-w-sm
                            rounded-2xl
                            bg-slate-50 dark:bg-white/[0.03]
                            px-4 sm:px-5
                            py-3.5 sm:py-4
                            space-y-2.5
                        ">
                            {reassurance.map((line, i) => (
                                <div key={i} className="flex items-start gap-2.5">
                                    <Check
                                        className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                                        strokeWidth={2.4}
                                    />
                                    <span className="text-[13px] sm:text-sm text-slate-600 dark:text-slate-300 leading-snug">
                                        {line}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {/* Actions */}
                        <div className="mt-6 sm:mt-8 w-full max-w-sm space-y-2.5">
                            <button
                                type="button"
                                onClick={this.handleRetry}
                                className="
                                    w-full h-12 sm:h-13
                                    rounded-2xl
                                    bg-violet-600 text-white
                                    text-sm sm:text-base font-bold
                                    active:scale-[0.97] transition-transform
                                    flex items-center justify-center gap-1.5
                                    focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60
                                "
                                style={{ touchAction: "manipulation" }}
                            >
                                <RefreshCw className="h-4 w-4" strokeWidth={2.4} />
                                {online ? "Try again" : "Retry connection"}
                            </button>
                        </div>

                        {/* Help line */}
                        <p className="mt-6 text-[11px] text-slate-500 dark:text-slate-400 text-center">
                            Still stuck?{" "}
                            <a
                                href="https://wa.me/254704473503"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-emerald-600 dark:text-emerald-400 underline underline-offset-2"
                            >
                                Chat with us on WhatsApp
                            </a>{" "}
                            <span className="font-semibold">0704473503</span>
                        </p>
                    </div>
                </div>
            </div>
        );
    }
}