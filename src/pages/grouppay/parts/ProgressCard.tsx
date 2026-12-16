// src/pages/grouppay/parts/ProgressCard.tsx

import { memo } from 'react';
import { Users, CheckCircle, AlertCircle } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { GROUPPAY_CONFIG } from '@/types/grouppay';
import { MiniStat } from './atoms';

interface ProgressCardProps {
    currentMemberCount: number;
    maxMembers: number;
    progress: number;
    hasMinimumMembers: boolean;
    membersNeeded: number;
    pricePerMember: number;
    individualPrice: number;
    totalAmount: number;
    totalSavings: number;
}

export const ProgressCard = memo(function ProgressCard({
    currentMemberCount, maxMembers, progress, hasMinimumMembers,
    membersNeeded, pricePerMember, individualPrice, totalAmount, totalSavings,
}: ProgressCardProps) {
    return (
        <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Members
                    </span>
                </div>
                <span className="text-[11px] font-bold text-slate-900 dark:text-white tabular-nums">
                    {currentMemberCount}/{maxMembers}
                </span>
            </div>

            <Progress value={Math.min(progress, 100)} className="h-1.5" />

            <div className={`flex items-start gap-1.5 text-[11px] leading-snug ${hasMinimumMembers ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {hasMinimumMembers ? (
                    <CheckCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                ) : (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                )}
                <span>
                    {hasMinimumMembers
                        ? 'Ready — group is full, activate any time'
                        : `Need ${membersNeeded} more member${membersNeeded > 1 ? 's' : ''} to fill the group`}
                </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-1">
                <MiniStat
                    label="Per member"
                    value={`${GROUPPAY_CONFIG.CURRENCY} ${pricePerMember}`}
                    sub={`${GROUPPAY_CONFIG.CURRENCY} ${individualPrice} solo`}
                />
                <MiniStat label="Members" value={`${currentMemberCount}`} />
                <MiniStat
                    label="Total"
                    value={`${GROUPPAY_CONFIG.CURRENCY} ${totalAmount}`}
                    tone="emerald"
                    sub={`Save ${GROUPPAY_CONFIG.CURRENCY} ${totalSavings.toLocaleString()}`}
                />
            </div>
        </section>
    );
});