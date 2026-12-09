// src/components/StudentFilters.tsx
import { useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
    School, Brain, Radio, Trophy, FileText, Activity, LayoutGrid,
    Sparkles,
} from "lucide-react";
import { usePulseCount } from "@/lib/dailystatus/usePulseCount";
import { WorkbenchFilterChip } from "@/components/workbench/WorkbenchFilterChip";
import {
    unlockAudioFromGesture,
    playWrappedMusic,
} from "@/features/wrapped/utils/wrappedAudio";


export type StudentFilter = {
    id: string;
    label: string;
    icon: React.ElementType;
    targetId: string;
    accent?: "blue" | "amber" | "emerald" | "violet" | "rose";
};

export const STUDENT_FILTERS: StudentFilter[] = [
    { id: "dailystatus", label: "Community Pulse", icon: Activity, targetId: "sec-dailystatus", accent: "rose" },
    { id: "dose", label: "Medrae Studify", icon: Radio, targetId: "sec-dailydose", accent: "rose" },
    { id: "wars", label: "School Board", icon: School, targetId: "sec-schoolwars", accent: "violet" },
    { id: "algo", label: "Exam Readiness", icon: Brain, targetId: "sec-algorithm", accent: "emerald" },
    { id: "papers", label: "Proctorium", icon: FileText, targetId: "sec-proctorium", accent: "blue" },
    { id: "countdown", label: "Countdown", icon: Activity, targetId: "sec-countdown", accent: "amber" },
    { id: "leader", label: "Leaderboard", icon: Trophy, targetId: "sec-leaderboard", accent: "amber" },
    { id: "feed", label: "Feed", icon: LayoutGrid, targetId: "sec-feed", accent: "violet" },
];

const ACCENT_MAP: Record<string, string> = {
    blue: "bg-blue-600 text-white",
    amber: "bg-amber-500 text-white",
    emerald: "bg-emerald-500 text-white",
    violet: "bg-violet-500 text-white",
    rose: "bg-rose-500 text-white",
};

const tapSafe = {
    tabIndex: -1 as const,
    onMouseDown: (e: React.MouseEvent) => {
        e.preventDefault();
    },
    onTouchStart: () => {
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body && typeof active.blur === "function") {
            active.blur();
        }
    },
    onTouchEnd: () => {
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body && typeof active.blur === "function") {
            active.blur();
        }
    },
};

const blurActiveOnTouchCapture = () => {
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && typeof active.blur === "function") {
        active.blur();
    }
};

type Props = {
    activeId: string | null;
    onChange: (filter: StudentFilter) => void;
};

export default function StudentFilters({ activeId, onChange }: Props) {
    const railRef = useRef<HTMLDivElement>(null);
    const pulseCount = usePulseCount();
    const navigate = useNavigate();

    useEffect(() => {
        if (!activeId || !railRef.current) return;
        if (activeId === "workbench") return;
        if (activeId === "wrapped") return;
        const el = railRef.current.querySelector<HTMLElement>(
            `[data-filter-id="${activeId}"]`
        );
        if (el) {
            el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        }
    }, [activeId]);

    const handleClick = useCallback(
        (filter: StudentFilter) => {
            if (navigator.vibrate) navigator.vibrate(10);
            onChange(filter);
        },
        [onChange]
    );

    // ── Wrapped pill: unlock audio INSIDE the gesture, then navigate ──
    const handleWrappedClick = useCallback(
        (e: React.MouseEvent<HTMLButtonElement>) => {
            e.stopPropagation();
            if (navigator.vibrate) navigator.vibrate(10);

            // 1. Unlock the AudioContext synchronously (required by browsers)
            unlockAudioFromGesture();

            // 2. Start music RIGHT NOW inside the same gesture.
            //    This is safe — the AudioContext is unlocked by step 1,
            //    so playWrappedMusic resolves immediately once the buffer
            //    is decoded (which started preloading moments ago).
            playWrappedMusic().catch(() => {
                /* ignore — will retry on WrappedPage mount */
            });

            // 3. Navigate after the audio call is kicked off
            queueMicrotask(() => {
                navigate("/wrapped");
            });
        },
        [navigate]
    );

    return (
        <div className="sticky top-0 z-20 px-2 sm:px-2 pt-1 pb-0 bg-transparent">
            <div
                ref={railRef}
                onTouchStartCapture={blurActiveOnTouchCapture}
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth"
                style={{
                    WebkitOverflowScrolling: "touch",
                    touchAction: "manipulation",
                }}
            >
                {/* ── All ── */}
                <button
                    data-filter-id="all"
                    onClick={() =>
                        onChange({
                            id: "all",
                            label: "All",
                            icon: LayoutGrid,
                            targetId: "top",
                        })
                    }
                    {...tapSafe}
                    className={cn(
                        "shrink-0 flex items-center gap-1 h-8 px-3 rounded-full text-[11.5px] font-semibold",
                        "transition-all duration-200 active:scale-95",
                        activeId === "all" || !activeId
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200/70 " +
                            "dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    )}
                    style={{ touchAction: "manipulation" }}
                >
                    <LayoutGrid className="w-3 h-3" />
                    All
                </button>

                <WorkbenchFilterChip />

                {/* ── Wrapped — audio unlock gateway ── */}
                <button
                    data-filter-id="wrapped"
                    onClick={handleWrappedClick}
                    {...tapSafe}
                    className={cn(
                        "shrink-0 flex items-center gap-1 h-8 px-3 rounded-full text-[11.5px] font-semibold",
                        "transition-all duration-200 active:scale-95",
                        "bg-gradient-to-r from-fuchsia-600 via-violet-600 to-indigo-600 text-white",
                        "shadow-[0_2px_10px_-2px_rgba(139,92,246,0.6)] hover:shadow-[0_4px_14px_-2px_rgba(139,92,246,0.75)]"
                    )}
                    style={{ touchAction: "manipulation" }}
                    aria-label="Open your Medrae Wrapped"
                >
                    <Sparkles className="w-3 h-3" />
                    Wrapped
                </button>

                {STUDENT_FILTERS.map((f) => {
                    const Icon = f.icon;
                    const isActive = activeId === f.id;
                    const showBadge = f.id === "dailystatus" && pulseCount > 0;

                    return (
                        <button
                            key={f.id}
                            data-filter-id={f.id}
                            onClick={() => handleClick(f)}
                            {...tapSafe}
                            className={cn(
                                "shrink-0 flex items-center gap-1 h-8 px-3 rounded-full text-[11.5px] font-semibold",
                                "transition-all duration-200 active:scale-95",
                                isActive
                                    ? ACCENT_MAP[f.accent ?? "blue"]
                                    : "bg-white text-slate-600 ring-1 ring-slate-200/70 hover:bg-slate-50 " +
                                    "dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700"
                            )}
                            style={{ touchAction: "manipulation" }}
                        >
                            <Icon className="w-3 h-3" />
                            {f.label}

                            {showBadge && (
                                <span
                                    className={cn(
                                        "ml-0.5 inline-flex items-center justify-center min-w-[14px] h-[14px] px-1 rounded-full",
                                        "text-[8.5px] font-black tabular-nums leading-none",
                                        isActive
                                            ? "bg-white text-rose-600"
                                            : "bg-rose-500 text-white"
                                    )}
                                >
                                    {pulseCount > 99 ? "99+" : pulseCount}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}