"use client";
import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
    motion,
    AnimatePresence,
    useMotionValue,
    useTransform,
} from "framer-motion";
import { Headphones, Play, Pause } from "lucide-react";
import { useMusicPlayer } from "./MusicPlayerProvider";

interface UniversalMusicFabProps {
    scrollRef?: React.RefObject<HTMLElement | null>;
}

export function UniversalMusicFab({ scrollRef }: UniversalMusicFabProps = {}) {
    const location = useLocation();
    const [visible, setVisible] = useState(false);
    const [playerOpen, setPlayerOpen] = useState(false);

    const {
        isPlaying,
        currentTrack,
        togglePlay,
        tracks,
        currentIndex,
        progress: playbackProgress, // 👈 0..1
    } = useMusicPlayer();

    const progress = useMotionValue(0); // scroll progress (unchanged)
    const COLLAPSE_START = 40;
    const COLLAPSE_END = 220;

    // ── Scroll discovery (unchanged) ──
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
        let last = -1;

        const compute = () => {
            rafId = 0;
            const y = container
                ? (container as HTMLElement).scrollTop
                : window.scrollY;
            const t = Math.min(
                1,
                Math.max(0, (y - COLLAPSE_START) / (COLLAPSE_END - COLLAPSE_START))
            );
            if (last !== -1 && Math.abs(t - last) < 0.004) return;
            last = t;
            progress.set(t);
        };

        const onScroll = () => {
            if (rafId) return;
            rafId = requestAnimationFrame(compute);
        };

        const attach = (next: Element | null) => {
            if (next === container) return;
            if (detach) {
                detach();
                detach = null;
            }
            container = next;
            if (!container) return;
            container.addEventListener("scroll", onScroll, { passive: true });
            detach = () => container!.removeEventListener("scroll", onScroll);
            compute();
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
    }, [progress, scrollRef]);

    // ── Derived values (unchanged) ──
    const width = useTransform(progress, [0, 0.6, 1], [240, 96, 56]);
    const paddingLeft = useTransform(progress, [0, 0.6, 1], [6, 6, 0]);
    const paddingRight = useTransform(progress, [0, 0.6, 1], [6, 6, 0]);
    const gap = useTransform(progress, [0, 0.6, 1], [8, 6, 0]);
    const textOpacity = useTransform(progress, [0, 0.35], [1, 0]);
    const textWidth = useTransform(progress, [0, 0.35], ["auto", "0px"]);
    const playOpacity = useTransform(progress, [0.4, 0.65], [1, 0]);
    const playTranslate = useTransform(progress, [0.4, 0.65], [0, 6]);
    const playPointerEvents = useTransform(progress, (v) =>
        v > 0.62 ? "none" : "auto"
    );
    const artSize = useTransform(progress, [0, 0.6, 1], [44, 44, 52]);
    const scale = useTransform(progress, [0, 0.6, 1], [1, 1, 1.02]);

    // 👇 Progress ring opacity — most visible in collapsed disc form
    const ringOpacity = useTransform(progress, [0, 0.5, 1], [0.35, 0.9, 1]);

    // ── Route gating ──
    useEffect(() => {
        const p = location.pathname;
        const onDashboard = p === "/dashboard" || p.startsWith("/dashboard/");
        const onListen = p === "/listen" || p.startsWith("/listen/");
        setVisible(onDashboard && !onListen);
    }, [location.pathname]);

    useEffect(() => {
        progress.set(0);
    }, [location.pathname, progress]);

    // ── Hide when full player is open ──
    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            setPlayerOpen(!!detail?.open);
        };
        window.addEventListener(
            "music-player-visibility",
            handler as EventListener
        );
        return () =>
            window.removeEventListener(
                "music-player-visibility",
                handler as EventListener
            );
    }, []);

    const openPlayer = () => {
        if (typeof window.__studifyOpen === "function") {
            window.__studifyOpen("episodes");
        } else {
            window.location.href = "/listen";
        }
    };

    // ── Playing-aware ──
    const activeTrack = currentTrack ?? tracks?.[currentIndex ?? 0];
    const hasTracks = (tracks?.length ?? 0) > 0 && !!activeTrack;
    const shouldShow = visible && !playerOpen && hasTracks;

    const pillTitle =
        activeTrack?.name || activeTrack?.showTitle || "Open podcasts";
    const pillShowTitle = activeTrack?.showTitle;
    const pillStatus = isPlaying ? "Now playing" : "Paused";

    // ── Ring math ──
    const pct = Math.min(1, Math.max(0, playbackProgress || 0));
    // 2πr — r is set below based on ring size
    const RING_RADIUS = 22;
    const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
    const dash = pct * RING_CIRCUMFERENCE;

    return (
        <AnimatePresence>
            {shouldShow && (
                <motion.div
                    initial={{ opacity: 0, y: 20, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 20, scale: 0.9 }}
                    transition={{ type: "spring", stiffness: 340, damping: 26 }}
                    className="fixed z-[60] right-4"
                    style={{
                        bottom: "calc(env(safe-area-inset-bottom, 0px) + 100px)",
                    }}
                >
                    <motion.div
                        style={{ width, scale, transformOrigin: "right center" }}
                        className="relative"
                    >
                        <motion.div
                            role="button"
                            tabIndex={0}
                            onClick={openPlayer}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    openPlayer();
                                }
                            }}
                            style={{ paddingLeft, paddingRight, gap }}
                            className="group flex items-center h-14 rounded-full
                                       bg-white dark:bg-[#161b22]
                                       shadow-[0_4px_16px_rgba(0,0,0,0.10)]
                                       dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]
                                       active:scale-95 transition-transform cursor-pointer
                                       overflow-hidden"
                        >
                            {/* 🎯 Artwork + circular progress ring */}
                            {/* 🎯 Artwork + circular progress ring */}
                            <motion.div
                                style={{ width: artSize, height: artSize }}
                                className="relative shrink-0 flex items-center justify-center"
                            >
                                {/* Ring wrapper — slightly larger than the artwork, so the stroke sits outside */}
                                <svg
                                    className="absolute pointer-events-none"
                                    style={{
                                        // 8px bigger than the artwork on each axis, so the ring floats around it
                                        width: "calc(100% + 8px)",
                                        height: "calc(100% + 8px)",
                                        top: "-4px",
                                        left: "-4px",
                                    }}
                                    viewBox="0 0 100 100"
                                    preserveAspectRatio="xMidYMid meet"
                                >
                                    {/* Background track */}
                                    <circle
                                        cx="50"
                                        cy="50"
                                        r="46"
                                        fill="none"
                                        strokeWidth="3.5"
                                        strokeLinecap="round"
                                        className="stroke-slate-200/80 dark:stroke-white/[0.1]"
                                    />
                                    {/* Progress arc */}
                                    <circle
                                        cx="50"
                                        cy="50"
                                        r="46"
                                        fill="none"
                                        strokeWidth="3.5"
                                        strokeLinecap="round"
                                        strokeDasharray={`${pct * 289} 289`}
                                        transform="rotate(-90 50 50)"
                                        className="stroke-emerald-500"
                                        style={{
                                            transition: "stroke-dasharray 200ms linear",
                                        }}
                                    />
                                </svg>

                                {/* Artwork — inset so it doesn't touch the ring */}
                                <div
                                    className="relative rounded-full overflow-hidden
                   bg-slate-900 dark:bg-slate-800
                   flex items-center justify-center"
                                    style={{ width: "calc(100% - 8px)", height: "calc(100% - 8px)" }}
                                >
                                    {activeTrack?.artwork ? (
                                        <img
                                            src={activeTrack.artwork}
                                            alt=""
                                            className={`h-full w-full object-cover ${isPlaying ? "animate-[spin_4s_linear_infinite]" : ""}`}
                                        />
                                    ) : (
                                        <Headphones className="h-5 w-5 text-white/90" />
                                    )}
                                </div>

                                {/* Playing dot */}
                                {isPlaying && (
                                    <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#161b22]" />
                                )}
                            </motion.div>

                            {/* Text */}
                            <motion.div
                                style={{ opacity: textOpacity, width: textWidth }}
                                className="flex flex-col min-w-0 overflow-hidden"
                            >
                                <span className="text-[9px] uppercase tracking-widest font-bold text-emerald-600 dark:text-emerald-400 leading-none whitespace-nowrap">
                                    {pillStatus}
                                </span>
                                <span className="text-[12px] font-bold text-slate-900 dark:text-white truncate leading-tight mt-0.5 whitespace-nowrap">
                                    {pillTitle}
                                </span>
                                {pillShowTitle && pillShowTitle !== pillTitle && (
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5 whitespace-nowrap">
                                        {pillShowTitle}
                                    </span>
                                )}
                            </motion.div>

                            {/* Play/Pause */}
                            <motion.button
                                style={{
                                    opacity: playOpacity,
                                    x: playTranslate,
                                    pointerEvents: playPointerEvents as any,
                                }}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    togglePlay();
                                }}
                                aria-label={
                                    isPlaying ? "Pause podcast" : "Play podcast"
                                }
                                className="h-11 w-11 shrink-0 rounded-full
                                           bg-slate-900 dark:bg-white
                                           text-white dark:text-slate-900
                                           flex items-center justify-center
                                           active:scale-95 transition-transform"
                            >
                                {isPlaying ? (
                                    <Pause className="h-4 w-4 fill-current" />
                                ) : (
                                    <Play className="h-4 w-4 fill-current ml-0.5" />
                                )}
                            </motion.button>
                        </motion.div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}