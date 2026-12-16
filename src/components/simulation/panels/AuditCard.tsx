// src/components/simulation/panels/AuditCard.tsx
import { memo } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { SimulationQuestion } from "../types";

const COLOR_MAP = {
    green: {
        header: "bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-400",
        badge: "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300",
    },
    rose: {
        header: "bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400",
        badge: "bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300",
    },
    amber: {
        header: "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-400",
        badge: "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300",
    },
    blue: {
        header: "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400",
        badge: "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300",
    },
} as const;

type Props = {
    title: string;
    count: number;
    icon: React.ReactNode;
    color: keyof typeof COLOR_MAP;
    list: SimulationQuestion[];
    answers?: Record<string, string>;
};

export const AuditCard = memo(function AuditCard({
    title,
    count,
    icon,
    color,
    list,
    answers,
}: Props) {
    return (
        <Card className="border-0 shadow-none rounded-2xl overflow-hidden bg-white dark:bg-muted/30 flex flex-col">
            <CardHeader className={`${COLOR_MAP[color].header} py-3 px-4 rounded-t-2xl`}>
                <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider">
                        {icon} {title}
                    </div>
                    <span
                        className={`${COLOR_MAP[color].badge} px-2 py-0.5 rounded-full text-xs font-bold`}
                    >
                        {count}
                    </span>
                </div>
            </CardHeader>
            <CardContent className="p-0 flex-1">
                <ScrollArea className="h-40 md:h-48 p-3 custom-scrollbar">
                    <ul className="space-y-2.5">
                        {list.map((q, i) => (
                            <li key={q.id} className="text-[11px] leading-tight group">
                                <span className="font-bold text-slate-400 mr-1">Q{i + 1}</span>
                                <span className="text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                                    {q.question_text.slice(0, 45)}...
                                </span>
                                {answers && answers[q.id] && (
                                    <div className="mt-1 text-[10px] text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 rounded px-1.5 py-0.5 inline-block">
                                        {answers[q.id]}
                                    </div>
                                )}
                            </li>
                        ))}
                        {list.length === 0 && (
                            <div className="flex flex-col items-center justify-center h-24 md:h-32 opacity-30 italic text-xs text-slate-400">
                                No items recorded
                            </div>
                        )}
                    </ul>
                </ScrollArea>
            </CardContent>
        </Card>
    );
});