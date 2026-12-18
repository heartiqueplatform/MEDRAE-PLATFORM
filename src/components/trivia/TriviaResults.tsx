// src/components/trivia/TriviaResults.tsx
// ─────────────────────────────────────────────────────────────
// The "Congratulations!" screen shown after a user finishes trivia.
// Hero image = auto-rotating Cloudinary photos with a smooth fade
// dissolve between images (no flash, no spinner, no layout shift).
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from "react";
import { Target, Timer, TrendingUp, Trophy, ArrowRight } from "lucide-react";

// ── HERO HEIGHT — EDIT HERE ───────────────────────────────────
const HERO_HEIGHT = "h-[380px] sm:h-[380px]";

// Seconds each image stays before rotating to the next
const ROTATE_MS = 4000;

// Fade duration (ms) — must match the CSS transition below
const FADE_MS = 1000;

const HERO_IMAGES = [
    "https://res.cloudinary.com/dpj5vprwf/image/upload/v1797604551/Smiling_Student_in_a_Bright_Classroom_czbtsd.jpg",
    "https://res.cloudinary.com/dpj5vprwf/image/upload/v1797604551/Friends_Chatting_by_School_Lockers_ocf70l.jpg",
    "https://res.cloudinary.com/dpj5vprwf/image/upload/v1797604551/Smiling_Nursing_Student_in_Campus_Corridor_swuczm.jpg",
    "https://res.cloudinary.com/dpj5vprwf/image/upload/v1797415318/Joyful_Nursing_Students_on_Campus_abh99e.jpg",
    "https://res.cloudinary.com/dpj5vprwf/image/upload/v1797414833/KMTC_Nursing_Students_Outdoor_Study_Session_hmmsn4.jpg",
];

// ── PRELOAD — run once on import ──────────────────────────────
// All 5 images start downloading the moment this module loads.
// By the time the results card renders (after quiz completion),
// they're already decoded and cached → zero flash on first paint.
let preloaded = false;
function preloadHeroImages() {
    if (preloaded || typeof window === "undefined") return;
    preloaded = true;
    HERO_IMAGES.forEach((src) => {
        const img = new Image();
        img.decoding = "async";
        img.src = src;
    });
}
preloadHeroImages();

export interface TriviaResultsProps {
    correct: number;
    total: number;
    timeUsed: number | null;
    scorePercentage: number;
    timePercentage: number;
    motivationalMessage: string;
    onExploreQuizzes: () => void;
}

export function TriviaResults({
    correct,
    total,
    timeUsed,
    scorePercentage,
    timePercentage,
    motivationalMessage,
    onExploreQuizzes,
}: TriviaResultsProps) {
    // Visible image index
    const [imgIndex, setImgIndex] = useState(() =>
        Math.floor(Math.random() * HERO_IMAGES.length)
    );
    // Previous image — kept mounted for the fade duration
    const [prevIndex, setPrevIndex] = useState<number | null>(null);
    const [imageFailed, setImageFailed] = useState(false);

    const fadeTimerRef = useRef<number | null>(null);
    // Skip the fade animation on very first paint
    const firstPaintRef = useRef(true);

    // ── Auto-rotate ──────────────────────────────────────────
    useEffect(() => {
        if (imageFailed) return;

        const id = window.setInterval(() => {
            setImgIndex((cur) => {
                const next = (cur + 1) % HERO_IMAGES.length;
                setPrevIndex(cur);                              // hold old img
                firstPaintRef.current = false;                  // enable fade
                if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
                fadeTimerRef.current = window.setTimeout(
                    () => setPrevIndex(null),                   // drop old img after fade
                    FADE_MS + 150
                );
                return next;
            });
        }, ROTATE_MS);

        return () => {
            window.clearInterval(id);
            if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
        };
    }, [imageFailed]);

    const accuracyTone =
        scorePercentage >= 80
            ? "text-emerald-600 dark:text-emerald-400"
            : scorePercentage >= 60
                ? "text-amber-600 dark:text-amber-400"
                : "text-rose-600 dark:text-rose-400";

    const accuracyLabel =
        scorePercentage >= 80
            ? "Elite"
            : scorePercentage >= 60
                ? "Average"
                : "Review";

    const accuracyPill =
        scorePercentage >= 80
            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            : scorePercentage >= 60
                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : "bg-rose-500/10 text-rose-700 dark:text-rose-300";

    const timeTone =
        timePercentage <= 50
            ? "text-emerald-600 dark:text-emerald-400"
            : timePercentage <= 70
                ? "text-amber-600 dark:text-amber-400"
                : "text-rose-600 dark:text-rose-400";

    const timeLabel =
        timePercentage <= 50
            ? "Fast"
            : timePercentage <= 70
                ? "Steady"
                : "Take your time";

    const timePill =
        timePercentage <= 50
            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            : timePercentage <= 70
                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : "bg-rose-500/10 text-rose-700 dark:text-rose-300";

    // The two layers we render
    const outgoingSrc = prevIndex !== null ? HERO_IMAGES[prevIndex] : null;
    const incomingSrc = HERO_IMAGES[imgIndex];

    return (
        <div className="mt-4 w-full max-w-xl mx-auto animate-fade-in">
            <div className="overflow-hidden rounded-xl bg-card">
                {/* ── HERO ─────────────────────────────────── */}
                <div
                    className={`relative ${HERO_HEIGHT} overflow-hidden bg-gradient-to-br from-slate-800 to-slate-950`}
                >
                    {imageFailed ? (
                        <div className="absolute inset-0 flex items-center justify-center">
                            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 backdrop-blur-sm">
                                <Trophy className="h-7 w-7 text-amber-300" />
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* OUTGOING — stays at full opacity while the
                                incoming fades in on top of it. This is what
                                eliminates the flash. */}
                            {outgoingSrc && (
                                <img
                                    key={`out-${prevIndex}`}
                                    src={outgoingSrc}
                                    alt=""
                                    aria-hidden="true"
                                    referrerPolicy="no-referrer"
                                    decoding="async"
                                    className="absolute inset-0 h-full w-full object-cover"
                                />
                            )}

                            {/* INCOMING — starts transparent, fades to 1 */}
                            <img
                                key={`in-${imgIndex}`}
                                src={incomingSrc}
                                alt=""
                                onError={() => setImageFailed(true)}
                                loading="eager"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="absolute inset-0 h-full w-full object-cover"
                                style={{
                                    opacity: firstPaintRef.current ? 1 : 0,
                                    transition: firstPaintRef.current
                                        ? "none"
                                        : `opacity ${FADE_MS}ms ease-in-out`,
                                    // Trigger the fade on the next frame
                                    animation: firstPaintRef.current
                                        ? undefined
                                        : `heroFadeIn ${FADE_MS}ms ease-in-out forwards`,
                                }}
                            />

                            {/* Lighter overlay — image stays visible */}
                            <div className="absolute inset-0 bg-slate-900/25" />
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-slate-900/10 to-transparent" />
                        </>
                    )}

                    {/* Glass text card — quiet, doesn't crowd the photo */}
                    <div className="relative z-10 flex h-full flex-col justify-end p-3 sm:p-4">
                        <div className="rounded-lg bg-black/40 backdrop-blur-md px-2.5 py-1.5 sm:px-3 sm:py-2">
                            <div className="flex items-center gap-1.5">
                                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15">
                                    <Trophy className="h-3 w-3 text-amber-300" />
                                </div>
                                <div className="min-w-0 flex-1 text-left">
                                    <h2 className="text-xs sm:text-sm font-semibold tracking-tight text-white truncate">
                                        Quiz complete
                                    </h2>
                                    <p className="text-[10px] text-white/80 truncate">
                                        {motivationalMessage}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Dots */}
                    {!imageFailed && (
                        <div className="absolute bottom-2 right-2 z-20 flex gap-1">
                            {HERO_IMAGES.map((_, i) => (
                                <button
                                    key={i}
                                    aria-label={`Show image ${i + 1}`}
                                    onClick={() => {
                                        if (i === imgIndex) return;
                                        setPrevIndex(imgIndex);
                                        setImgIndex(i);
                                        firstPaintRef.current = false;
                                        if (fadeTimerRef.current)
                                            window.clearTimeout(fadeTimerRef.current);
                                        fadeTimerRef.current = window.setTimeout(
                                            () => setPrevIndex(null),
                                            FADE_MS + 150
                                        );
                                    }}
                                    className={`h-1.5 rounded-full transition-all ${i === imgIndex
                                        ? "bg-white w-3"
                                        : "bg-white/40 hover:bg-white/70 w-1.5"
                                        }`}
                                />
                            ))}
                        </div>
                    )}

                    {/* Fade keyframe — defined inline so it always works */}
                    <style>{`
                        @keyframes heroFadeIn {
                            from { opacity: 0; }
                            to   { opacity: 1; }
                        }
                    `}</style>
                </div>

                {/* ── STATS ─────────────────────────────────── */}
                <div className="grid grid-cols-2 gap-2 p-3 sm:p-4">
                    <div className="rounded-lg bg-muted/50 p-2.5 sm:p-3">
                        <div className="flex items-center gap-1 text-muted-foreground">
                            <Target className="h-3 w-3" />
                            <span className="text-[9px] font-semibold uppercase tracking-wider">
                                Score
                            </span>
                        </div>
                        <p className="mt-1.5 text-lg font-bold text-foreground tabular-nums leading-none">
                            {correct}
                            <span className="text-xs font-medium text-muted-foreground">
                                /{total}
                            </span>
                        </p>
                        <span
                            className={`mt-1.5 inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${accuracyPill}`}
                        >
                            {accuracyLabel} · {scorePercentage}%
                        </span>
                    </div>

                    <div className="rounded-lg bg-muted/50 p-2.5 sm:p-3">
                        <div className="flex items-center gap-1 text-muted-foreground">
                            <Timer className="h-3 w-3" />
                            <span className="text-[9px] font-semibold uppercase tracking-wider">
                                Time
                            </span>
                        </div>
                        <p className="mt-1.5 text-lg font-bold text-foreground tabular-nums leading-none">
                            {timeUsed !== null ? `${timeUsed}s` : "0s"}
                        </p>
                        <span
                            className={`mt-1.5 inline-block rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${timePill}`}
                        >
                            {timeLabel}
                        </span>
                    </div>
                </div>

                {/* ── PERFORMANCE ───────────────────────────── */}
                <div className="px-3 pb-3 sm:px-4 sm:pb-4">
                    <div className="mb-1.5 flex items-center gap-1.5 text-muted-foreground">
                        <TrendingUp className="h-3 w-3" />
                        <span className="text-[9px] font-semibold uppercase tracking-wider">
                            Performance
                        </span>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-2">
                            <span className="text-[11px] font-medium text-muted-foreground">
                                Accuracy
                            </span>
                            <span className={`text-sm font-bold tabular-nums ${accuracyTone}`}>
                                {scorePercentage}%
                            </span>
                        </div>

                        <div className="flex items-center justify-between rounded-lg bg-muted/50 px-2.5 py-2">
                            <span className="text-[11px] font-medium text-muted-foreground">
                                Speed
                            </span>
                            <span className={`text-sm font-bold tabular-nums ${timeTone}`}>
                                {timeUsed !== null
                                    ? `${Math.floor(timeUsed / 60)}m ${timeUsed % 60}s`
                                    : "—"}
                            </span>
                        </div>
                    </div>
                </div>

                {/* ── CTA ───────────────────────────────────── */}
                <div className="px-3 pb-3 sm:px-4 sm:pb-4">
                    <button
                        onClick={onExploreQuizzes}
                        className="group flex w-full items-center justify-between gap-2 rounded-lg bg-primary px-3 py-2.5 text-primary-foreground transition-all active:scale-[0.98] hover:bg-primary/90"
                    >
                        <span className="text-left">
                            <span className="block text-xs font-semibold">
                                Explore Medrae Quizzes
                            </span>
                            <span className="block text-[10px] opacity-80">
                                Thousands of organized questions
                            </span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </button>
                </div>
            </div>

            <p className="mt-2 text-center text-[9px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                Medrae · Care begins with love
            </p>
        </div>
    );
}