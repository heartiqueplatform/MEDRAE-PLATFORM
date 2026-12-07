// src/components/NowPlayingBar.tsx
"use client";

import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
    Play,
    Pause,
    SkipBack,
    SkipForward,
    Headphones,
    ChevronRight,
    X,
} from "lucide-react";
import { useMusicPlayer } from "./MusicPlayerProvider";

interface NowPlayingBarProps {
    scrollRef?: React.RefObject<HTMLElement | null>;
}

const SWIPE_THRESHOLD_PX = 80;
const SWIPE_VELOCITY_THRESHOLD = 400;
const MAX_Z = 2147483647;
const PAUSED_AUTO_HIDE_MS = 5000;
function formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const m = Math.floor(seconds / 60);
    const r = Math.floor(seconds % 60);
    return `${m}:${r.toString().padStart(2, "0")}`;
}

function usePrefersReducedMotion() {
    const [reduced, setReduced] = useState(false);
    useEffect(() => {
        if (typeof window === "undefined" || !window.matchMedia) return;
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        const update = () => setReduced(mq.matches);
        update();
        mq.addEventListener?.("change", update);
        return () => mq.removeEventListener?.("change", update);
    }, []);
    return reduced;
}

function pickBenefit(track: any): { eyebrow: string; benefit: string } {
    const kind = (track?.type || track?.category || "").toLowerCase();
    const name = (track?.name || track?.showTitle || "").toLowerCase();

    if (kind.includes("podcast") || name.includes("podcast")) {
        return {
            eyebrow: "M E D R A E   P O D C A S T S",
            benefit:
                "Real nursing stories, exam tips, and ward wisdom — so you learn while you breathe.",
        };
    }
    if (kind.includes("nursing") || name.includes("nursing")) {
        return {
            eyebrow: "N U R S I N G   A U D I O",
            benefit:
                "Sharp clinical reasoning, one calm listen at a time — no pressure, no pager.",
        };
    }
    if (kind.includes("study") || name.includes("study")) {
        return {
            eyebrow: "S T U D Y   S E S S I O N",
            benefit:
                "Focus music that carries you through — so the hard chapters feel lighter.",
        };
    }
    return {
        eyebrow: "M E D R A E   L I S T E N",
        benefit:
            "A small listening break for a big nursing mind. Come back sharper.",
    };
}

export function NowPlayingBar(_props: NowPlayingBarProps = {}) {
    const {
        currentTrack,
        tracks,
        currentIndex,
        currentTime,
        totalDuration,
        progress,
        isPlaying,
        togglePlay,
        nextTrack,
        prevTrack,
        audioRef,
        setCurrentIndex,
    } = useMusicPlayer();

    const activeTrack = currentTrack ?? tracks[currentIndex];
    const hasTrack = !!activeTrack;

    const reducedMotion = usePrefersReducedMotion();

    const [dismissed, setDismissed] = useState(false);
    const [openedFor, setOpenedFor] = useState<string | null>(null);

    // Open overlay whenever a track starts / changes, UNLESS the user
    // has dismissed it for the current track.
    useEffect(() => {
        if (!hasTrack) return;
        setDismissed(false);
        setOpenedFor(activeTrack?.id ?? activeTrack?.name ?? "track");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentIndex]);

    useEffect(() => {
        if (!hasTrack) return;
        if (openedFor) return;
        setOpenedFor(activeTrack?.id ?? activeTrack?.name ?? "track");
        setDismissed(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasTrack]);

    // ⭐ NO AUTO-HIDE — overlay stays until the user closes it.

    // Escape dismiss
    useEffect(() => {
        if (dismissed || !hasTrack) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setDismissed(true);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [dismissed, hasTrack]);

    // Scroll lock while open
    useEffect(() => {
        if (dismissed || !hasTrack) return;
        const prevBody = document.body.style.overflow;
        const prevHtml = document.documentElement.style.overflow;
        document.body.style.overflow = "hidden";
        document.documentElement.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = prevBody;
            document.documentElement.style.overflow = prevHtml;
        };
    }, [dismissed, hasTrack]);
    // ── Auto-hide ONLY when paused ─────────────────────────────
    //    Playing  → overlay stays open until the user closes it.
    //    Paused   → overlay stays 5s, then closes itself.
    useEffect(() => {
        if (!hasTrack || dismissed) return;
        // Only schedule the timer when nothing is playing.
        if (isPlaying) return;
        const t = window.setTimeout(() => setDismissed(true), PAUSED_AUTO_HIDE_MS);
        return () => window.clearTimeout(t);
    }, [hasTrack, dismissed, isPlaying, currentIndex]);
    const duration = useMemo(
        () => (totalDuration > 0 ? totalDuration : activeTrack?.duration ?? 0),
        [totalDuration, activeTrack?.duration]
    );
    const safeProgress = Math.min(1, Math.max(0, Number(progress) || 0));
    const currentTimeSafe = Number.isFinite(currentTime) ? currentTime : 0;

    const title =
        activeTrack?.name || activeTrack?.showTitle || "Medrae Podcasts";
    const subtitle = isPlaying ? "Now playing" : "Paused";
    const artwork = activeTrack?.artwork ?? null;

    const dialogue = useMemo(() => pickBenefit(activeTrack), [activeTrack]);

    const quickPicks = useMemo(() => {
        if (!tracks?.length) return [] as { index: number; track: any }[];
        const out: { index: number; track: any }[] = [];
        for (let off = 1; off <= 3; off++) {
            const i = currentIndex + off;
            if (i < tracks.length) out.push({ index: i, track: tracks[i] });
        }
        return out;
    }, [tracks, currentIndex]);

    // Ambient backdrop (behind the card)
    const ambientBg = useMemo(
        () =>
            "radial-gradient(120% 90% at 20% 10%, rgba(16,185,129,0.65) 0%, rgba(16,185,129,0) 55%)," +
            "radial-gradient(120% 90% at 85% 15%, rgba(139,92,246,0.65) 0%, rgba(139,92,246,0) 55%)," +
            "radial-gradient(140% 120% at 50% 100%, rgba(11,18,32,0.98) 0%, rgba(11,18,32,1) 70%)",
        []
    );
    const vignetteBg = useMemo(
        () =>
            "radial-gradient(100% 100% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.6) 100%)",
        []
    );

    // ⭐ Galaxy glass background — replaces plain black.
    //    Multiple overlapping radial gradients for the nebula look.
    const galaxyBg = useMemo(
        () =>
            "radial-gradient(60% 50% at 20% 20%, rgba(99,102,241,0.55) 0%, rgba(99,102,241,0) 60%)," +
            "radial-gradient(55% 45% at 85% 15%, rgba(168,85,247,0.50) 0%, rgba(168,85,247,0) 60%)," +
            "radial-gradient(70% 55% at 15% 85%, rgba(20,184,166,0.45) 0%, rgba(20,184,166,0) 60%)," +
            "radial-gradient(60% 45% at 85% 90%, rgba(236,72,153,0.35) 0%, rgba(236,72,153,0) 60%)," +
            "radial-gradient(120% 90% at 50% 50%, rgba(30,27,75,0.95) 0%, rgba(10,10,26,1) 70%)",
        []
    );

    const openPlayer = useCallback(() => {
        setDismissed(true);
        if (typeof window.__studifyOpen === "function") {
            window.__studifyOpen("player");
        } else {
            window.location.href = "/listen";
        }
    }, []);

    const seekTo = useCallback(
        (value: number) => {
            const audio = audioRef.current;
            if (!audio || !Number.isFinite(audio.duration)) return;
            const ratio = Math.min(1, Math.max(0, value));
            try {
                audio.currentTime = ratio * audio.duration;
            } catch { /* ignore */ }
        },
        [audioRef]
    );

    const handleProgressClick = useCallback(
        (e: React.MouseEvent<HTMLDivElement>) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            seekTo(ratio);
        },
        [seekTo]
    );

    const pickEpisode = useCallback(
        (index: number) => {
            if (typeof setCurrentIndex === "function") {
                setCurrentIndex(index);
            }
            if (navigator.vibrate) navigator.vibrate(10);
        },
        [setCurrentIndex]
    );

    const swipeRef = useRef<{ x: number; y: number; t: number } | null>(null);

    const onCardPointerDown = useCallback((e: React.PointerEvent) => {
        swipeRef.current = {
            x: e.clientX,
            y: e.clientY,
            t: performance.now(),
        };
    }, []);

    const onCardPointerUp = useCallback((e: React.PointerEvent) => {
        const start = swipeRef.current;
        swipeRef.current = null;
        if (!start) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        const dt = Math.max(1, performance.now() - start.t);
        const vx = (dx / dt) * 1000;
        const vy = (dy / dt) * 1000;
        const swipeX =
            Math.abs(dx) > SWIPE_THRESHOLD_PX ||
            Math.abs(vx) > SWIPE_VELOCITY_THRESHOLD;
        const swipeY =
            Math.abs(dy) > SWIPE_THRESHOLD_PX ||
            Math.abs(vy) > SWIPE_VELOCITY_THRESHOLD;
        if (swipeX || swipeY) setDismissed(true);
    }, []);

    if (typeof document === "undefined") return null;
    if (!hasTrack) return null;

    const visible = !dismissed;

    return createPortal(
        <AnimatePresence initial={false}>
            {visible && (
                <motion.div
                    key="now-playing-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Now playing: ${title}. ${dialogue.benefit}`}
                    className="fixed flex items-center justify-center sm:px-6 sm:py-6"
                    style={{
                        zIndex: MAX_Z,
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        width: "100vw",
                        height: "100dvh",
                        WebkitTapHighlightColor: "transparent",
                    }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.28 }}
                    onClick={() => setDismissed(true)}
                >
                    <div
                        aria-hidden
                        className="absolute inset-0"
                        style={{ background: ambientBg }}
                    />
                    {artwork && (
                        <div
                            aria-hidden
                            className="absolute inset-0 opacity-30"
                            style={{
                                backgroundImage: `url(${artwork})`,
                                backgroundSize: "cover",
                                backgroundPosition: "center",
                                filter: "blur(60px) saturate(1.4)",
                                transform: "scale(1.15)",
                            }}
                        />
                    )}
                    <div
                        aria-hidden
                        className="absolute inset-0 pointer-events-none"
                        style={{ background: vignetteBg }}
                    />

                    {/*
                      ── CARD ──
                      On mobile: edge-to-edge (100vw × 100dvh, no rounding).
                      On sm+:    centered floating card, rounded, max 448px wide.
                    */}
                    <motion.div
                        initial={
                            reducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, y: 20, scale: 0.95 }
                        }
                        animate={
                            reducedMotion
                                ? { opacity: 1 }
                                : { opacity: 1, y: 0, scale: 1 }
                        }
                        exit={
                            reducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, y: -16, scale: 0.96 }
                        }
                        transition={{
                            type: "spring",
                            stiffness: 300,
                            damping: 28,
                            mass: 0.85,
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={onCardPointerDown}
                        onPointerUp={onCardPointerUp}
                        className="relative
                                   w-full h-full sm:h-auto
                                   sm:w-full sm:max-w-md
                                   sm:rounded-[32px]
                                   sm:max-h-[92dvh]
                                   overflow-hidden"
                        style={{
                            WebkitTapHighlightColor: "transparent",
                            // ⭐ Galaxy glass background replaces plain black
                            background: galaxyBg,
                            // Outer color glow (desktop only — on mobile
                            // edge-to-edge it'd be clipped anyway).
                            boxShadow:
                                "0 0 0 0.5px rgba(255,255,255,0.10) inset, " +
                                "0 -1px 0 0 rgba(168,85,247,0.45) inset, " +
                                "0 1px 0 0 rgba(20,184,166,0.45) inset, " +
                                "0 0 40px -8px rgba(20,184,166,0.35), " +
                                "0 0 60px -10px rgba(168,85,247,0.35), " +
                                "0 30px 80px -20px rgba(0,0,0,0.75)",
                        }}
                    >
                        {/* Subtle noise + glow bleeds over the galaxy bg */}
                        <div
                            aria-hidden
                            className="pointer-events-none absolute inset-0"
                            style={{
                                background:
                                    "radial-gradient(100% 60% at 50% 0%, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 55%)," +
                                    "radial-gradient(100% 70% at 50% 100%, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 60%)",
                            }}
                        />

                        {/* Close */}
                        <button
                            onClick={() => setDismissed(true)}
                            aria-label="Dismiss"
                            className="absolute top-4 right-4 z-10 h-9 w-9 rounded-full
                                       flex items-center justify-center
                                       bg-black/40 hover:bg-black/60 text-white/85
                                       active:scale-95 transition-all
                                       sm:top-3 sm:right-3 sm:h-8 sm:w-8"
                            style={{ WebkitTapHighlightColor: "transparent" }}
                        >
                            <X size={16} />
                        </button>

                        {/* Scrollable content */}
                        <div className="relative h-full sm:h-auto sm:max-h-[92dvh]
                                        overflow-y-auto overscroll-contain no-scrollbar
                                        sm:rounded-[32px]">
                            <div className="min-h-full flex flex-col justify-center
                                            px-6 pt-8 pb-8 sm:pt-7 sm:pb-6
                                            text-white">
                                {/* Eyebrow */}
                                <div className="text-center text-[9.5px] uppercase tracking-[0.32em] font-bold text-white/60">
                                    {dialogue.eyebrow}
                                </div>

                                {/* Live pill */}
                                <div className="mt-3 flex items-center justify-center gap-1.5 text-[10px] uppercase tracking-[0.22em] font-bold text-white/80">
                                    <span
                                        className={`inline-block h-1.5 w-1.5 rounded-full ${isPlaying ? "bg-emerald-400" : "bg-white/40"
                                            }`}
                                    />
                                    {subtitle}
                                </div>

                                {/* Disc */}
                                <div className="flex justify-center mt-6 mb-5">
                                    <motion.div
                                        className="relative h-40 w-40 sm:h-44 sm:w-44 rounded-full overflow-hidden
                                                   shadow-2xl"
                                        animate={
                                            isPlaying && !reducedMotion
                                                ? { rotate: 360 }
                                                : { rotate: 0 }
                                        }
                                        transition={
                                            isPlaying && !reducedMotion
                                                ? { duration: 14, repeat: Infinity, ease: "linear" }
                                                : { duration: 0.6, ease: "easeOut" }
                                        }
                                    >
                                        {artwork ? (
                                            <img
                                                src={artwork}
                                                alt=""
                                                loading="lazy"
                                                decoding="async"
                                                draggable={false}
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <div className="h-full w-full flex items-center justify-center bg-indigo-900/40">
                                                <Headphones size={40} className="text-white/80" />
                                            </div>
                                        )}
                                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                            <div className="h-9 w-9 rounded-full bg-black/55" />
                                        </div>
                                    </motion.div>
                                </div>

                                {/* Title */}
                                <h2 className="text-center text-[22px] sm:text-[22px] font-bold tracking-tight leading-snug line-clamp-2 px-2">
                                    {title}
                                </h2>
                                {activeTrack?.showTitle && activeTrack?.name && (
                                    <p className="mt-1 text-[12px] text-white/70 text-center line-clamp-1">
                                        {activeTrack.showTitle}
                                    </p>
                                )}

                                {/* Benefit line */}
                                <p className="mt-3 text-center text-[12.5px] leading-relaxed text-white/80 max-w-[300px] mx-auto">
                                    {dialogue.benefit}
                                </p>

                                {/* Progress */}
                                <div className="w-full mt-6">
                                    <div
                                        className="relative h-1.5 w-full rounded-full bg-white/20 overflow-hidden cursor-pointer"
                                        onClick={handleProgressClick}
                                        role="progressbar"
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        aria-valuenow={Math.round(safeProgress * 100)}
                                        aria-label="Playback progress"
                                    >
                                        <div
                                            className="h-full bg-white/90 rounded-full"
                                            style={{
                                                width: `${safeProgress * 100}%`,
                                                transition: "width 150ms linear",
                                            }}
                                        />
                                    </div>
                                    <div className="mt-1.5 flex items-center justify-between text-[10.5px] tabular-nums text-white/70">
                                        <span>{formatTime(currentTimeSafe)}</span>
                                        <span>{formatTime(duration)}</span>
                                    </div>
                                </div>

                                {/* Controls */}
                                <div className="mt-6 flex items-center justify-center gap-5">
                                    <button
                                        onClick={prevTrack}
                                        disabled={tracks.length < 2}
                                        aria-label="Previous episode"
                                        className="h-11 w-11 rounded-full flex items-center justify-center
                                                   text-white/85 hover:text-white
                                                   active:scale-95 transition
                                                   disabled:opacity-30"
                                        style={{ WebkitTapHighlightColor: "transparent" }}
                                    >
                                        <SkipBack size={22} fill="currentColor" />
                                    </button>

                                    <button
                                        onClick={() => togglePlay()}
                                        aria-label={isPlaying ? "Pause" : "Play"}
                                        className="h-16 w-16 rounded-full bg-white text-slate-900
                                                   flex items-center justify-center
                                                   shadow-lg active:scale-95 transition-transform"
                                        style={{ WebkitTapHighlightColor: "transparent" }}
                                    >
                                        {isPlaying ? (
                                            <Pause size={24} fill="currentColor" />
                                        ) : (
                                            <Play size={24} fill="currentColor" className="ml-0.5" />
                                        )}
                                    </button>

                                    <button
                                        onClick={nextTrack}
                                        disabled={tracks.length < 2}
                                        aria-label="Next episode"
                                        className="h-11 w-11 rounded-full flex items-center justify-center
                                                   text-white/85 hover:text-white
                                                   active:scale-95 transition
                                                   disabled:opacity-30"
                                        style={{ WebkitTapHighlightColor: "transparent" }}
                                    >
                                        <SkipForward size={22} fill="currentColor" />
                                    </button>
                                </div>

                                {/* Up next */}
                                {quickPicks.length > 0 && (
                                    <div className="w-full mt-6">
                                        <div className="flex items-center justify-between mb-2 px-1">
                                            <span className="text-[9.5px] uppercase tracking-[0.22em] font-bold text-white/60">
                                                Up next
                                            </span>
                                            <button
                                                onClick={openPlayer}
                                                className="text-[9.5px] uppercase tracking-[0.18em] font-bold text-white/75 hover:text-white flex items-center gap-0.5"
                                            >
                                                All <ChevronRight size={12} />
                                            </button>
                                        </div>
                                        <div className="space-y-1.5">
                                            {quickPicks.map(({ index, track }) => (
                                                <button
                                                    key={`${track?.id ?? track?.src ?? index}-${index}`}
                                                    onClick={() => pickEpisode(index)}
                                                    className="w-full flex items-center gap-2.5 px-2 py-2 rounded-xl
                                                               bg-white/5 hover:bg-white/15 active:bg-white/25
                                                               transition-colors text-left"
                                                    style={{ WebkitTapHighlightColor: "transparent" }}
                                                >
                                                    <div className="h-9 w-9 rounded-md overflow-hidden bg-slate-800 flex items-center justify-center shrink-0">
                                                        {track?.artwork ? (
                                                            <img
                                                                src={track.artwork}
                                                                alt=""
                                                                loading="lazy"
                                                                decoding="async"
                                                                className="h-full w-full object-cover"
                                                            />
                                                        ) : (
                                                            <Headphones size={14} className="text-white/70" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-[12px] font-semibold text-white truncate leading-tight">
                                                            {track?.name || "Untitled"}
                                                        </p>
                                                        <p className="text-[10px] text-white/60 truncate">
                                                            {track?.showTitle || "Medrae"}
                                                        </p>
                                                    </div>
                                                    <Play size={14} className="text-white/70 shrink-0" />
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Open full player */}
                                <button
                                    onClick={openPlayer}
                                    className="mt-6 h-11 px-6 rounded-full bg-white/15 hover:bg-white/25
                                               text-white text-[13px] font-semibold
                                               active:scale-95 transition-all self-center"
                                    style={{ WebkitTapHighlightColor: "transparent" }}
                                >
                                    Open full player
                                </button>

                                <p className="mt-3 mb-2 text-[10px] text-white/45 text-center">
                                    Tap outside or swipe to close
                                </p>
                            </div>
                        </div>
                    </motion.div>

                    <style>{`
                        .no-scrollbar::-webkit-scrollbar { display: none; }
                        .no-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
                        @media (prefers-reduced-motion: reduce) {
                            [role="dialog"] * { animation: none !important; }
                        }
                    `}</style>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
}