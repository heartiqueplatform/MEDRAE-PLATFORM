// src/components/challenge/tabs/CompletedTab.tsx

import { History, Trophy, Flame } from "lucide-react";

interface CompletedTabProps {
    completed: any[];
    user: any;
}

export function CompletedTab({ completed, user }: CompletedTabProps) {
    if (completed.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-3 opacity-50 px-2">
                <History size={48} className="text-slate-300" />
                <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">No Battle History</p>
                <p className="text-xs text-slate-400">Complete challenges to see your history</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col">
            {completed.slice(0, 20).map((challenge: any) => {
                const isWin = challenge.winner_id === user.id;
                const opponent =
                    challenge.from_user_id === user.id
                        ? challenge.to_user
                        : challenge.from_user;

                return (
                    <div
                        key={challenge.id}
                        className="group flex items-center gap-3 px-3 py-2.5
                                   transition-colors duration-150
                                   hover:bg-slate-50 dark:hover:bg-white/5"
                    >
                        <div className="relative shrink-0">
                            <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                                {opponent?.avatar_url ? (
                                    <img
                                        src={opponent.avatar_url}
                                        className="w-full h-full object-cover"
                                        alt={opponent.name}
                                        loading="lazy"
                                    />
                                ) : (
                                    <img
                                        src="/pwa-512x512.png"
                                        className="w-full h-full object-cover"
                                        alt="Medrae Logo"
                                    />
                                )}
                            </div>
                            <span
                                className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 ${isWin ? "bg-emerald-500" : "bg-rose-500"
                                    }`}
                            >
                                {isWin ? (
                                    <Trophy size={8} className="text-white" />
                                ) : (
                                    <Flame size={8} className="text-white" />
                                )}
                            </span>
                        </div>

                        <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm text-slate-900 dark:text-white truncate leading-tight">
                                {opponent?.name || "Unknown"}
                            </p>
                            <p
                                className={`text-xs truncate leading-tight mt-0.5 font-semibold ${isWin
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                    }`}
                            >
                                {isWin ? "Victory" : "Defeat"} •{" "}
                                {challenge.from_user_id === user.id
                                    ? challenge.score_to_beat
                                    : challenge.opponent_score}{" "}
                                vs{" "}
                                {challenge.from_user_id === user.id
                                    ? challenge.opponent_score
                                    : challenge.score_to_beat}
                            </p>
                        </div>

                        <span
                            className={`shrink-0 px-2 py-1 rounded-full text-[10px] font-bold ${isWin
                                ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                                : "bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400"
                                }`}
                        >
                            {isWin ? "Win" : "Loss"}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}