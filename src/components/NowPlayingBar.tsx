"use client";
import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMusicPlayer } from "./MusicPlayerProvider";

interface NowPlayingBarProps {
    scrollRef?: React.RefObject<HTMLElement | null>;
}

const AUTO_HIDE_MS = 3 * 1000; // 👈 show for 3 seconds, then hide
const SWIPE_THRESHOLD_PX = 80;
const SWIPE_VELOCITY_THRESHOLD = 400;

export function NowPlayingBar({ scrollRef }: NowPlayingBarProps = {}) {
    const {
        isPlaying,
        currentTrack,
        togglePlay,
        tracks,
        currentIndex,
        progress: playbackProgress,
        audioRef,
    } = useMusicPlayer();

    const activeTrack = currentTrack ?? tracks?.[currentIndex ?? 0];
    const hasTrack = (tracks?.length ?? 0) > 0 && !!activeTrack;

    // Scroll-hide state
    const [hidden, setHidden] = useState(false);
    // User swipe-dismiss / auto-hide state
    const [dismissed, setDismissed] = useState(false);

    const lastY = React.useRef(0);

    // ── Re-show the bar whenever the track changes ──
    useEffect(() => {
        setDismissed(false);
    }, [currentIndex]);

    // ── Re-show the bar whenever play/pause is toggled ──
    useEffect(() => {
        setDismissed(false);
    }, [isPlaying]);

    // ── Auto-hide 3 seconds after it becomes visible (playing OR paused) ──
    useEffect(() => {
        if (!hasTrack) return;
        if (dismissed) return; // already gone — don't restart the timer

        const t = setTimeout(() => setDismissed(true), AUTO_HIDE_MS);
        return () => clearTimeout(t);
    }, [isPlaying, hasTrack, dismissed, currentIndex]);

    // ── Smart scroll (mostly unchanged, but respects `dismissed`) ──
    useEffect(() => {
        let container: Element | null = null;
        let detach: (() => void) | null = null;

        const findScrollContainer = (): Element | null => {
            const explicit = document.querySelector("[data-scroll-container]");
            if (explicit) return explicit;
            if (scrollRef?.current) return scrollRef.current;
            const candidates = document.querySelectorAll(
                ".overflow-auto, .overflow-y-auto, [data-scroll], main"
            );
            for (const el of Array.from(candidates)) {
                if (el.scrollHeight > el.clientHeight + 10) return el;
            }
            return document.scrollingElement as Element | null;
        };

        let rafId = 0;

        const onScroll = () => {
            if (rafId) return;
            rafId = requestAnimationFrame(() => {
                rafId = 0;
                const y = container
                    ? (container as HTMLElement).scrollTop
                    : window.scrollY;

                if (y <= 12) {
                    setHidden((prev) => (prev ? false : prev));
                    lastY.current = y;
                    return;
                }

                const dy = y - lastY.current;
                if (dy > 6 && !hidden) setHidden(true);
                else if (dy < -6 && hidden) setHidden(false);
                lastY.current = y;
            });
        };

        const attach = (next: Element | null) => {
            if (next === container) return;
            if (detach) { detach(); detach = null; }
            container = next;
            if (!container) return;
            container.addEventListener("scroll", onScroll, { passive: true });
            detach = () => container!.removeEventListener("scroll", onScroll);
            lastY.current = (container as HTMLElement).scrollTop || 0;
            setHidden(false);
        };

        attach(findScrollContainer());

        const observer = new MutationObserver(() => {
            const next = findScrollContainer();
            if (next && next !== container) attach(next);
        });
        observer.observe(document.body, { childList: true, subtree: true });

        const t0 = setTimeout(() => attach(findScrollContainer()), 0);
        const t1 = setTimeout(() => attach(findScrollContainer()), 300);

        return () => {
            observer.disconnect();
            clearTimeout(t0);
            clearTimeout(t1);
            if (detach) detach();
            if (rafId) cancelAnimationFrame(rafId);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scrollRef]);

    const openPlayer = () => {
        setDismissed(false);
        if (typeof window.__studifyOpen === "function") {
            window.__studifyOpen("player");
        } else {
            window.location.href = "/listen";
        }
    };

    const title =
        activeTrack?.name || activeTrack?.showTitle || "Medrae Podcasts";
    const subtitle = isPlaying ? "Now playing" : "Paused";

    const pct = Math.min(1, Math.max(0, playbackProgress || 0));
    const currentTime = activeTrack?.duration ? activeTrack.duration * pct : 0;

    const formatTime = (s: number) => {
        if (!isFinite(s) || s < 0) return "0:00";
        const m = Math.floor(s / 60);
        const r = Math.floor(s % 60);
        return `${m}:${r.toString().padStart(2, "0")}`;
    };

    const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
        const audio = audioRef?.current;
        if (!audio || !audio.duration) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        try {
            audio.currentTime = ratio * audio.duration;
        } catch {
            /* ignore */
        }
    };

    const handleDragEnd = (
        _e: unknown,
        info: { offset: { x: number; y: number }; velocity: { x: number; y: number } }
    ) => {
        const { offset, velocity } = info;
        const swipeX =
            Math.abs(offset.x) > SWIPE_THRESHOLD_PX ||
            Math.abs(velocity.x) > SWIPE_VELOCITY_THRESHOLD;
        const swipeY =
            Math.abs(offset.y) > SWIPE_THRESHOLD_PX ||
            Math.abs(velocity.y) > SWIPE_VELOCITY_THRESHOLD;

        if (swipeX || swipeY) {
            setDismissed(true);
        }
    };

    const visible = hasTrack && !dismissed;

    return (
        <AnimatePresence initial={false}>
            {visible && (
                <div
                    // 👇 moved lower: mt-3 (was mt-1) and a bit extra bottom breathing room
                    className="absolute inset-x-0 top-full mt-8 pb-2 z-[45] flex justify-center px-3 pointer-events-none"
                    style={{ willChange: "transform" }}
                >
                    <motion.div
                        initial={{ opacity: 0, y: -16, scale: 0.96 }}
                        animate={
                            hidden
                                ? { opacity: 0, y: -16, scale: 0.96 }
                                : { opacity: 1, y: 0, scale: 1 }
                        }
                        exit={{ opacity: 0, y: -16, scale: 0.96 }}
                        transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 34,
                            mass: 0.9,
                        }}
                        drag
                        dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                        dragElastic={0.25}
                        dragMomentum={false}
                        onDragEnd={handleDragEnd}
                        className="
                            pointer-events-auto
                            w-full sm:w-[440px] md:w-[480px]
                            max-w-[calc(100%-1.5rem)]
                            touch-pan-y
                        "
                        style={{ pointerEvents: hidden ? "none" : "auto" }}
                    >
                        {/* Card — unchanged */}
                        <div
                            className="
                                relative overflow-hidden
                                flex items-center gap-3 px-2.5 py-2 h-14 rounded-2xl
                                bg-white dark:bg-[#161b22]
                                backdrop-blur-2xl
                                shadow-[0_10px_30px_-8px_rgba(0,0,0,0.18),0_2px_6px_-2px_rgba(0,0,0,0.08)]
                                dark:shadow-[0_10px_30px_-8px_rgba(0,0,0,0.65),0_2px_6px_-2px_rgba(0,0,0,0.4)]
                            "
                        >
                            <button
                                onClick={openPlayer}
                                aria-label="Open player"
                                className="relative h-10 w-10 rounded-full overflow-hidden shrink-0
                                           bg-slate-900 dark:bg-slate-800 flex items-center justify-center
                                           active:scale-95 transition-transform"
                            >
                                {activeTrack?.artwork ? (
                                    <img
                                        src={activeTrack.artwork}
                                        alt=""
                                        className={`h-full w-full object-cover ${isPlaying ? "animate-[spin_6s_linear_infinite]" : ""}`}
                                    />
                                ) : (
                                    <svg viewBox="0 0 24 24" className="h-4 w-4 text-white/90" fill="none" stroke="currentColor" strokeWidth={2}>
                                        <path d="M3 14v-3a9 9 0 0 1 18 0v3" />
                                        <path d="M21 19a2 2 0 0 1-2 2h-1v-6h3v4zM3 19a2 2 0 0 0 2 2h1v-6H3v4z" />
                                    </svg>
                                )}
                                {isPlaying && (
                                    <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#161b22]" />
                                )}
                            </button>

                            <button
                                onClick={openPlayer}
                                className="flex flex-col min-w-0 flex-1 text-left active:opacity-70 transition-opacity"
                            >
                                <span className="text-[9px] uppercase tracking-widest font-bold text-emerald-600 dark:text-emerald-400 leading-none truncate">
                                    {subtitle}
                                </span>
                                <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate leading-tight mt-0.5">
                                    {title}
                                </span>

                                {activeTrack?.duration ? (
                                    <div className="flex items-center justify-between mt-1 text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                                        <span>{formatTime(currentTime)}</span>
                                        <span>{formatTime(activeTrack.duration)}</span>
                                    </div>
                                ) : null}
                            </button>

                            <button
                                onClick={togglePlay}
                                aria-label={isPlaying ? "Pause" : "Play"}
                                className="h-10 w-10 shrink-0 rounded-full
                                           bg-slate-900 dark:bg-white text-white dark:text-slate-900
                                           flex items-center justify-center
                                           active:scale-95 transition-transform"
                            >
                                {isPlaying ? (
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                                        <rect x="6" y="5" width="4" height="14" rx="1.5" />
                                        <rect x="14" y="5" width="4" height="14" rx="1.5" />
                                    </svg>
                                ) : (
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M8.5 5.5v13a1 1 0 0 0 1.55.83l9.5-6.5a1 1 0 0 0 0-1.66l-9.5-6.5A1 1 0 0 0 8.5 5.5Z" />
                                    </svg>
                                )}
                            </button>

                            <div
                                className="absolute left-0 right-0 bottom-0 h-[2.5px]
                                           bg-slate-200/70 dark:bg-white/[0.08]
                                           cursor-pointer"
                                onClick={handleSeek}
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={Math.round(pct * 100)}
                                aria-label="Playback progress"
                            >
                                <div
                                    className="h-full bg-emerald-500 transition-[width] duration-150 ease-linear"
                                    style={{ width: `${pct * 100}%` }}
                                />
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}