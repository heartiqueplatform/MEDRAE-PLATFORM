// src/components/trivia/LeaderboardCard.tsx
import { memo } from "react";
import { motion } from "framer-motion";
import { Award, Timer } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import PlanLottie from "@/components/PlanLottie";
import type { TopStudent, ReactionType } from "./types";

// ── SVG ICONS ─────────────────────────────────────────────────
const LikeIcon = ({
    filled,
    className,
}: {
    filled: boolean;
    className?: string;
}) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        {filled ? (
            <path
                fill="currentColor"
                d="M2 21h4V9H2v12zM23 10c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.58 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"
            />
        ) : (
            <path
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"
            />
        )}
    </svg>
);

const FireIcon = ({
    filled,
    className,
}: {
    filled: boolean;
    className?: string;
}) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        {filled ? (
            <path
                fill="currentColor"
                d="M13.5 0.67s0.74 2.65 0.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l0.03-0.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5 0.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z"
            />
        ) : (
            <path
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 2c1 3 4 5 4 9a4 4 0 0 1-8 0c0-1.5.5-3 1.5-4.5C10 8 11 9.5 12 9.5c0-2 .5-4 0-7.5zm0 20a7 7 0 0 0 7-7c0-4-3-6-7-13-4 7-7 9-7 13a7 7 0 0 0 7 7z"
            />
        )}
    </svg>
);

const ClapIcon = ({
    filled,
    className,
}: {
    filled: boolean;
    className?: string;
}) => (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        {filled ? (
            <path
                fill="currentColor"
                d="M12 2a2 2 0 0 0-2 2v6.5a.5.5 0 0 1-1 0V3a2 2 0 1 0-4 0v8.5a.5.5 0 0 1-1 0V6a2 2 0 1 0-4 0v11a6 6 0 0 0 6 6h6a6 6 0 0 0 6-6v-5a2 2 0 1 0-4 0v3.5a.5.5 0 0 1-1 0V4a2 2 0 0 0-2-2z"
            />
        ) : (
            <path
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11 11V5a2 2 0 1 1 4 0v8m0-2.5a1.5 1.5 0 1 1 3 0V15m0-2a1.5 1.5 0 1 1 3 0v3a6 6 0 0 1-6 6h-3a6 6 0 0 1-6-6v-5a1.5 1.5 0 0 1 3 0m0 0V6a1.5 1.5 0 0 1 3 0v5"
            />
        )}
    </svg>
);

// ── REACTION BUTTON ───────────────────────────────────────────
const ReactionButton = memo(
    ({
        type,
        count,
        isActive,
        onClick,
    }: {
        type: ReactionType;
        count: number;
        isActive: boolean;
        onClick: (e: React.MouseEvent) => void;
    }) => {
        const palette = {
            like: {
                active: "text-blue-500",
                bg: "bg-blue-500/10",
                ring: "ring-blue-500/30",
                hover: "hover:bg-blue-500/10 hover:text-blue-500",
                Icon: LikeIcon,
                label: "Like",
            },
            fire: {
                active: "text-orange-500",
                bg: "bg-orange-500/10",
                ring: "ring-orange-500/30",
                hover: "hover:bg-orange-500/10 hover:text-orange-500",
                Icon: FireIcon,
                label: "Fire",
            },
            clap: {
                active: "text-emerald-500",
                bg: "bg-emerald-500/10",
                ring: "ring-emerald-500/30",
                hover: "hover:bg-emerald-500/10 hover:text-emerald-500",
                Icon: ClapIcon,
                label: "Clap",
            },
        }[type];

        const { Icon } = palette;

        return (
            <motion.button
                whileTap={{ scale: 1.25 }}
                whileHover={{ scale: 1.08 }}
                transition={{ type: "spring", stiffness: 500, damping: 25 }}
                onClick={onClick}
                aria-label={`${palette.label} (${count})`}
                aria-pressed={isActive}
                className={`group/rxn relative flex items-center gap-1 px-2 py-1 rounded-full
                    transition-colors duration-150 border-0 outline-none select-none
                    ${isActive
                        ? `${palette.bg} ${palette.active} ${palette.ring} ring-1`
                        : `text-muted-foreground ${palette.hover}`
                    }`}
            >
                <Icon
                    filled={isActive}
                    className={`w-4 h-4 transition-transform duration-200
                        ${isActive ? "scale-110" : "group-hover/rxn:scale-110"}`}
                />
                <span
                    className={`text-[10px] font-bold tabular-nums
                        ${isActive
                            ? palette.active
                            : "text-muted-foreground"
                        }`}
                >
                    {count}
                </span>
            </motion.button>
        );
    }
);
ReactionButton.displayName = "ReactionButton";

// ── LEADERBOARD ITEM ──────────────────────────────────────────
const LeaderboardItem = memo(
    ({
        student,
        idx,
        reactions,
        myReactions,
        toggleReaction,
        reactionBurst,
        formatTimeReadable,
        onSelect,
    }: {
        student: TopStudent;
        idx: number;
        reactions: Record<string, { like: number; fire: number; clap: number }>;
        myReactions: Record<string, string[]>;
        toggleReaction: (
            userId: string,
            reaction: ReactionType
        ) => Promise<void>;
        reactionBurst: (emoji: ReactionType) => void;
        formatTimeReadable: (sec: number) => string;
        onSelect: (userId: string) => void;
    }) => (
        <motion.div
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: idx * 0.05, duration: 0.2 }}
            whileHover={{ y: -4 }}
            onClick={() => onSelect(student.user_id)}
            className={`relative flex-shrink-0 w-40 p-4 rounded-2xl border-0 flex flex-col items-center cursor-pointer transition-all will-change-transform
                ${idx === 0
                    ? "bg-gradient-to-b from-amber-50/50 to-white dark:from-amber-900/10 dark:to-background border-0 shadow-none"
                    : "bg-card border-border shadow-none"
                }`}
        >
            <div
                className={`absolute -top-2 -right-2 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shadow-none border-0
                    ${idx === 0
                        ? "bg-amber-500 text-white border-0"
                        : idx === 1
                            ? "bg-slate-400 text-white border-0"
                            : idx === 2
                                ? "bg-orange-500 text-white border-0"
                                : "bg-muted text-muted-foreground border-0"
                    }`}
            >
                {idx + 1}
            </div>

            <div className="relative mb-3">
                <UserAvatar
                    src={student.avatar_url}
                    name={student.name}
                    size="lg"
                    alt={student.name}
                    className={`!w-16 !h-16 border-2 p-0.5 will-change-transform
                        ${idx === 0 ? "border-amber-400" : "border-transparent"}`}
                />
                {idx === 0 && (
                    <div className="absolute -bottom-1 -right-1 bg-white dark:bg-zinc-950 rounded-full p-1 shadow-sm">
                        <Award className="w-4 h-4 text-amber-500" />
                    </div>
                )}
            </div>

            <div className="text-center w-full space-y-1 mb-3">
                <div className="font-bold text-sm text-foreground truncate w-full px-1">
                    {student.name}
                </div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold truncate w-full">
                    {student.institution || "Independent"}
                </div>
            </div>

            <div className="flex flex-col items-center gap-1 w-full pt-2 border-0">
                <div className="text-sm font-bold text-primary">
                    {student.score.toLocaleString()}{" "}
                    <span className="text-[10px] font-medium opacity-70">
                        PTS
                    </span>
                </div>
                <div className="flex items-center gap-1 text-[9px] text-muted-foreground">
                    <Timer className="w-3 h-3" />
                    {student.timeUsed !== undefined
                        ? formatTimeReadable(student.timeUsed)
                        : "--"}
                </div>
            </div>

            <div className="flex items-center justify-center gap-1 mt-4 w-full border-0">
                <ReactionButton
                    type="like"
                    count={reactions[student.user_id]?.like || 0}
                    isActive={
                        myReactions[student.user_id]?.includes("like") || false
                    }
                    onClick={(e) => {
                        e.stopPropagation();
                        reactionBurst("like");
                        toggleReaction(student.user_id, "like");
                    }}
                />
                <ReactionButton
                    type="fire"
                    count={reactions[student.user_id]?.fire || 0}
                    isActive={
                        myReactions[student.user_id]?.includes("fire") || false
                    }
                    onClick={(e) => {
                        e.stopPropagation();
                        reactionBurst("fire");
                        toggleReaction(student.user_id, "fire");
                    }}
                />
                <ReactionButton
                    type="clap"
                    count={reactions[student.user_id]?.clap || 0}
                    isActive={
                        myReactions[student.user_id]?.includes("clap") || false
                    }
                    onClick={(e) => {
                        e.stopPropagation();
                        reactionBurst("clap");
                        toggleReaction(student.user_id, "clap");
                    }}
                />
            </div>
        </motion.div>
    )
);
LeaderboardItem.displayName = "LeaderboardItem";

// ── LEADERBOARD CARD ──────────────────────────────────────────
// NOTE: Title & subtitle removed — only the Lottie fallback shows when
// empty; the cards show as before when there are students.
export interface LeaderboardCardProps {
    students: TopStudent[];
    loading: boolean;
    reactions: Record<string, { like: number; fire: number; clap: number }>;
    myReactions: Record<string, string[]>;
    toggleReaction: (
        userId: string,
        reaction: ReactionType
    ) => Promise<void>;
    reactionBurst: (emoji: ReactionType) => void;
    formatTimeReadable: (sec: number) => string;
    onSelect: (userId: string) => void;
}

export const LeaderboardCard = memo(
    ({
        students,
        loading,
        reactions,
        myReactions,
        toggleReaction,
        reactionBurst,
        formatTimeReadable,
        onSelect,
    }: LeaderboardCardProps) => {
        return (
            <div className="mt-2 mb-2 px-1">
                <div
                    className="w-full overflow-x-auto overflow-y-hidden pb-4 pt-2 custom-scrollbar"
                    style={{ WebkitOverflowScrolling: "touch" }}
                >
                    {loading && students.length === 0 ? (
                        <div className="flex gap-3">
                            {Array.from({ length: 4 }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="flex-shrink-0 w-40 p-4 rounded-2xl border-0 bg-muted/30 shadow-none animate-pulse"
                                    aria-hidden="true"
                                >
                                    <div className="flex flex-col items-center">
                                        <div className="w-16 h-16 rounded-full bg-muted-foreground/10 mb-3" />
                                        <div className="w-20 h-4 rounded-full bg-muted-foreground/10 mb-2" />
                                        <div className="w-16 h-3 rounded-full bg-muted-foreground/10 mb-3" />
                                        <div className="w-14 h-3 rounded-full bg-muted-foreground/10 mb-1" />
                                        <div className="w-20 h-3 rounded-full bg-muted-foreground/10 mb-4" />
                                        <div className="w-full h-6 rounded-full bg-muted-foreground/10" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : students.length === 0 ? (
                        <div className="w-full py-2 flex flex-col items-center text-center">
                            <div className="w-full max-w-[220px] mx-auto">
                                <PlanLottie />
                            </div>
                            <p className="mt-1 text-[12px] font-semibold text-slate-700 dark:text-slate-200">
                                No one's on the board yet
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                Be the first to lead the way today.
                            </p>
                        </div>
                    ) : (
                        <div className="flex gap-3">
                            {students.map((student, idx) => (
                                <LeaderboardItem
                                    key={student.user_id}
                                    student={student}
                                    idx={idx}
                                    reactions={reactions}
                                    myReactions={myReactions}
                                    toggleReaction={toggleReaction}
                                    reactionBurst={reactionBurst}
                                    formatTimeReadable={formatTimeReadable}
                                    onSelect={onSelect}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    }
);
LeaderboardCard.displayName = "LeaderboardCard";