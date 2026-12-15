// src/components/progress/UnitRow.tsx

import { memo, useCallback, useState } from "react";
import { Star } from "lucide-react";
import { motion } from "framer-motion";
import { playSound } from "@/lib/soundManager";
import { getTriageCode } from "@/components/progress/triageConfig";
import type { UnitSubject } from "./types";

const vibrate = (p: number | number[] = 15) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator)
        navigator.vibrate(p);
};

const tap = () => {
    playSound("ui-tap");
    vibrate(12);
};

function UnitRowInner({
    subject,
    onOpen,
}: {
    subject: UnitSubject;
    onOpen: (id: string) => void;
}) {
    const unitTriage = getTriageCode(subject.progress, true);
    const barColor =
        unitTriage.code === "GREEN"
            ? "bg-emerald-600 dark:bg-emerald-400"
            : unitTriage.code === "YELLOW"
                ? "bg-amber-500 dark:bg-amber-400"
                : unitTriage.code === "RED"
                    ? "bg-rose-600 dark:bg-rose-400"
                    : "bg-slate-400 dark:bg-slate-500";

    const [imgError, setImgError] = useState(false);
    const initial = (subject.name || "?")
        .split(" ")
        .map((w: string) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();

    const handleOpen = useCallback(() => {
        tap();
        onOpen(subject.id);
    }, [onOpen, subject.id]);

    return (
        <button
            onClick={handleOpen}
            className="w-full flex items-center gap-3 p-3 text-left
                 active:bg-slate-50 dark:active:bg-white/[0.04]
                 transition-colors"
            style={{ touchAction: "manipulation" }}
        >
            <div className="h-16 w-16 rounded-full overflow-hidden shrink-0
                      bg-slate-100 dark:bg-white/[0.06]
                      flex items-center justify-center relative">
                {subject.imageUrl && !imgError ? (
                    <img
                        src={subject.imageUrl}
                        alt={subject.name}
                        className="h-full w-full object-cover"
                        onError={() => setImgError(true)}
                        loading="lazy"
                    />
                ) : (
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {initial}
                    </span>
                )}
                <span
                    className={`absolute bottom-0 right-0 h-3 w-3 rounded-full
                      ring-2 ring-white dark:ring-[#161b22] ${barColor}`}
                />
            </div>

            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                    <h3 className="text-[13px] font-bold text-slate-900 dark:text-white truncate flex-1">
                        {subject.name}
                    </h3>
                    <span className="shrink-0 inline-flex items-center gap-0.5
                           text-[10px] font-bold tabular-nums
                           text-amber-600 dark:text-amber-400">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        {subject.rating}
                    </span>
                </div>

                <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex items-center gap-[2px] shrink-0">
                        <div className="relative w-[34px] h-[10px] rounded-[3px]
                    border-[1.5px] border-slate-300 dark:border-slate-600
                    p-[1.5px] overflow-hidden">
                            <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${subject.progress}%` }}
                                transition={{
                                    duration: 0.6,
                                    ease: [0.34, 1.56, 0.64, 1],
                                }}
                                className={`h-full rounded-[1.5px] ${barColor}`}
                            />
                        </div>
                        <span className="w-[2px] h-[4px] rounded-r-[1px] bg-slate-300 dark:bg-slate-600 shrink-0" />
                    </div>

                    <span className="text-[10px] font-bold tabular-nums text-slate-600 dark:text-slate-300">
                        {subject.progress}%
                    </span>

                    <span className="ml-auto text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                        {subject.topicsCompleted} attempt
                        {subject.topicsCompleted === 1 ? "" : "s"}
                        <span className="mx-1 opacity-60">·</span>
                        {subject.hoursStudied}h
                    </span>
                </div>

                <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {subject.topicsCompleted} attempt
                    {subject.topicsCompleted === 1 ? "" : "s"}
                    <span className="mx-1 opacity-60">·</span>
                    {subject.hoursStudied}h studied
                    {subject.progress >= 80 && (
                        <>
                            <span className="mx-1 opacity-60">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                Mastered
                            </span>
                        </>
                    )}
                </p>
            </div>
        </button>
    );
}

export const UnitRow = memo(UnitRowInner);