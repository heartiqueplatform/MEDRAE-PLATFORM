"use client";

import {
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { Lottie } from "lottie-react";
import loginAnimation from "@/assets/lottie/Login.json";

interface LoginSplashProps {
    /** Total time before closing, in ms. Default 4000. */
    duration?: number;
    /** Called after the splash fully unmounts. */
    onDone?: () => void;
}

const PREFIX = "Welcome back to ";
const BRAND_A = "Medrae";
const BRAND_B = " Nursing";
const FULL_TEXT = PREFIX + BRAND_A + BRAND_B;
const TOTAL_CHARS = FULL_TEXT.length;

export default function LoginSplash({
    duration = 4000,
    onDone,
}: LoginSplashProps) {
    // ── Reduced-motion (read once, then listen for OS change) ──────
    const [reducedMotion, setReducedMotion] = useState(() => {
        if (typeof window === "undefined") return false;
        return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    });

    useEffect(() => {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        mq.addEventListener?.("change", onChange);
        return () => mq.removeEventListener?.("change", onChange);
    }, []);

    // ── Lifecycle flags ────────────────────────────────────────────
    const [closing, setClosing] = useState(false);
    const [mounted, setMounted] = useState(true);
    const [typedCount, setTypedCount] = useState(0);

    // Stable onDone so effects don't restart if parent re-renders
    const onDoneRef = useRef(onDone);
    useEffect(() => {
        onDoneRef.current = onDone;
    }, [onDone]);

    // ── Typewriter (single interval, self-clearing) ────────────────
    const typeStart = 400;
    const typeEnd = Math.max(
        typeStart + 400,
        (reducedMotion ? 800 : duration) - 700
    );
    const typingWindow = Math.max(1, typeEnd - typeStart);
    const charDelay = typingWindow / TOTAL_CHARS;

    useEffect(() => {
        if (reducedMotion) {
            setTypedCount(TOTAL_CHARS);
            return;
        }
        let cancelled = false;
        let interval: ReturnType<typeof setInterval> | undefined;

        const startTimer = setTimeout(() => {
            if (cancelled) return;
            interval = setInterval(() => {
                setTypedCount((prev) => {
                    const next = prev + 1;
                    if (next >= TOTAL_CHARS) {
                        if (interval) clearInterval(interval);
                        return TOTAL_CHARS;
                    }
                    return next;
                });
            }, charDelay);
        }, typeStart);

        return () => {
            cancelled = true;
            clearTimeout(startTimer);
            if (interval) clearInterval(interval);
        };
    }, [reducedMotion, charDelay, typeStart]);

    // ── Auto-close ─────────────────────────────────────────────────
    useEffect(() => {
        const closeAt = reducedMotion ? 600 : duration;
        const t1 = setTimeout(() => setClosing(true), closeAt);
        const t2 = setTimeout(() => {
            setMounted(false);
            onDoneRef.current?.();
        }, closeAt + 500);
        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, [duration, reducedMotion]);

    // ── Split typed text into 3 segments (cheap, memoized) ─────────
    const { prefixShown, brandAShown, brandBShown } = useMemo(() => {
        const typed = FULL_TEXT.slice(0, typedCount);
        const pEnd = Math.min(typed.length, PREFIX.length);
        const aEnd = Math.min(typed.length, PREFIX.length + BRAND_A.length);
        return {
            prefixShown: typed.slice(0, pEnd),
            brandAShown: typed.slice(pEnd, aEnd),
            brandBShown: typed.slice(aEnd),
        };
    }, [typedCount]);

    const handleComplete = useCallback(() => {
        /* Lottie finished — no action needed; timers drive closing */
    }, []);

    if (!mounted) return null;

    const showCaret =
        !reducedMotion && typedCount < TOTAL_CHARS && !closing;

    return (
        <div
            className={`fixed inset-0 z-[10000] flex flex-col items-center justify-center
        bg-white/95 backdrop-blur-md
        transition-[opacity,transform] duration-500 ease-out
        will-change-[opacity,transform]
        ${closing ? "opacity-0 scale-95 pointer-events-none" : "opacity-100 scale-100"}`}
            aria-hidden={closing}
        >
            {/* Lottie — mounted once, never re-renders */}
            <div className="w-[min(280px,60vw)] aspect-square animate-in zoom-in-50 duration-500">
                {reducedMotion ? (
                    <img
                        src="/pwa-192x192.jpeg"
                        alt="MedRae Nursing"
                        className="w-full h-full object-contain"
                    />
                ) : (
                    <Suspense fallback={null}>
                        <Lottie
                            src={loginAnimation}
                            loop={false}
                            autoplay
                            onComplete={handleComplete}
                            rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
                            style={{ width: "100%", height: "100%" }}
                        />
                    </Suspense>
                )}
            </div>

            {/* Typed headline — fixed height so nothing jumps */}
            <div className="mt-4 text-center px-4 w-full">
                <h1
                    className="text-lg md:text-2xl font-bold tracking-tight text-slate-800
            min-h-[1.4em] leading-[1.4]"
                // block-level min-height reserves space → zero layout shift
                >
                    <span className="text-slate-800">{prefixShown}</span>
                    <span className="text-red-500">{brandAShown}</span>
                    <span className="text-slate-900">{brandBShown}</span>
                    {showCaret && (
                        <span
                            className="inline-block w-[2px] md:w-[3px] h-[1em] align-[-0.15em] ml-0.5 bg-slate-800 animate-pulse"
                            aria-hidden
                        />
                    )}
                </h1>

                <p
                    className={`mt-1 text-xs md:text-sm text-slate-500 italic transition-opacity duration-500
            ${typedCount >= TOTAL_CHARS ? "opacity-100" : "opacity-0"}`}
                >
                    We learn with love. We care with heart.
                </p>
            </div>
        </div>
    );
}