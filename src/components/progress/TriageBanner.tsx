// src/components/progress/TriageBanner.tsx

import { memo } from "react";
import { Activity, BookOpen, Star } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { playSound } from "@/lib/soundManager";
import { getTriageCode } from "@/components/progress/triageConfig";

const vibrate = (p: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator)
        navigator.vibrate(p);
};
const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

function Chip({
    icon,
    children,
}: {
    icon: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <span className="inline-flex items-center gap-1
                     bg-white/70 dark:bg-white/[0.08]
                     text-slate-700 dark:text-slate-200
                     text-[10px] font-bold
                     px-2 py-0.5 rounded-full tabular-nums">
            {icon}
            {children}
        </span>
    );
}

function TriageBannerInner({
    overallProgress,
    hasData,
    totalStars,
    totalUnits,
}: {
    overallProgress: number;
    hasData: boolean;
    totalStars: number;
    totalUnits: number;
}) {
    const navigate = useNavigate();
    const triage = getTriageCode(overallProgress, hasData);
    const solidBg =
        (triage.color || "").split(" ")[0]?.replace(/^text-/, "bg-") ||
        "bg-slate-400";
    const solidText = (triage.color || "").split(" ")[0] || "text-slate-500";

    return (
        <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className={`rounded-2xl p-4 ${triage.bgColor}`}
        >
            <div className="flex items-start gap-3">
                <div className="h-14 w-14 rounded-2xl bg-white dark:bg-[#161b22]
                        flex flex-col items-center justify-center shrink-0">
                    <span
                        className={`text-[9px] font-bold uppercase tracking-wider ${solidText}`}
                    >
                        Code
                    </span>
                    <span
                        className={`text-base font-bold leading-none mt-0.5 ${solidText}`}
                    >
                        {triage.code}
                    </span>
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 mb-1">
                        <h2 className={`text-sm font-bold tracking-tight ${solidText}`}>
                            {triage.label}
                        </h2>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            Status
                        </span>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug line-clamp-2">
                        {triage.description}
                    </p>

                    {hasData && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            <Chip icon={<Activity className="h-2.5 w-2.5" />}>
                                {overallProgress}%
                            </Chip>
                            <Chip
                                icon={
                                    <Star className="h-2.5 w-2.5 text-amber-500 fill-amber-500" />
                                }
                            >
                                {totalStars}
                            </Chip>
                            <Chip icon={<BookOpen className="h-2.5 w-2.5" />}>
                                {totalUnits}
                            </Chip>
                        </div>
                    )}
                </div>
            </div>

            <button
                onClick={() => {
                    tap();
                    navigate(triage.actionLink);
                }}
                className={`mt-3 w-full h-10 rounded-xl ${solidBg} text-white
                    text-[12px] font-bold
                    active:scale-[0.97] transition-transform`}
                style={{ touchAction: "manipulation" }}
            >
                {triage.actionText}
            </button>
        </motion.div>
    );
}

export const TriageBanner = memo(TriageBannerInner);