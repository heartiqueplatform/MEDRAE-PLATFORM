// src/components/challenge/StatsDashboard.tsx

import { Trophy, Flame, Clock } from "lucide-react";

interface StatsDashboardProps {
    wins: number;
    losses: number;
    unseenIncomingCount: number;
    loading: boolean;
}

function StatCardSkeleton() {
    return <div className="p-3 rounded-xl bg-gray-200 dark:bg-gray-700 animate-pulse h-20" />;
}

export function StatsDashboard({ wins, losses, unseenIncomingCount, loading }: StatsDashboardProps) {
    if (loading) {
        return (
            <div className="grid grid-cols-3 gap-2 text-center max-w-full mx-auto mb-3">
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
            </div>
        );
    }

    return (
        <div className="grid grid-cols-3 gap-2 text-center max-w-full mx-auto mb-3">
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10">
                <Trophy className="mx-auto mb-1.5 text-emerald-600 dark:text-emerald-400" size={18} />
                <p className="text-xl text-emerald-700 dark:text-emerald-400 leading-none">{wins}</p>
                <p className="text-[9px] font-bold text-emerald-600/60 uppercase tracking-widest mt-1.5">Wins</p>
            </div>
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10">
                <Flame className="mx-auto mb-1.5 text-rose-600 dark:text-rose-400" size={18} />
                <p className="text-xl text-rose-700 dark:text-rose-400 leading-none">{losses}</p>
                <p className="text-[9px] font-bold text-rose-600/60 uppercase tracking-widest mt-1.5">Losses</p>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10">
                <Clock className="mx-auto mb-1.5 text-amber-600 dark:text-amber-400" size={18} />
                <p className="text-xl text-amber-700 dark:text-amber-400 leading-none">{unseenIncomingCount}</p>
                <p className="text-[9px] font-bold text-amber-600/60 uppercase tracking-widest mt-1.5">Pending</p>
            </div>
        </div>
    );
}