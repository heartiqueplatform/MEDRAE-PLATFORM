// src/pages/grouppay/parts/HeroCard.tsx

import { memo } from 'react';
import { Users, Crown, CheckCircle, Lock, Unlock, User, Calendar } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { GROUPPAY_CONFIG, type StudyGroup } from '@/types/grouppay';

interface HeroCardProps {
    group: StudyGroup;
    isCreator: boolean;
    durationLabel: string;
    savingsPerMember: number;
}

export const HeroCard = memo(function HeroCard({
    group, isCreator, durationLabel, savingsPerMember,
}: HeroCardProps) {
    return (
        <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
            <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-400/10 flex items-center justify-center shrink-0">
                    <Users className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        {isCreator && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-400/10 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 rounded-full">
                                <Crown className="h-2.5 w-2.5" /> Leader
                            </span>
                        )}
                        {group.status === 'active' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-400 px-1.5 py-0.5 rounded-full">
                                <CheckCircle className="h-2.5 w-2.5" /> Active
                            </span>
                        )}
                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full ${group.is_locked ? 'bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-400' : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'}`}>
                            {group.is_locked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                            {group.is_locked ? 'Locked' : 'Open'}
                        </span>
                    </div>
                    <h2 className="text-base font-bold leading-tight text-slate-900 dark:text-white truncate">
                        {group.group_name}
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {group.school}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider bg-violet-50 dark:bg-violet-400/10 text-violet-700 dark:text-violet-400 px-2 py-0.5 rounded-full">
                    {durationLabel}
                </span>
                <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-full">
                    Save {GROUPPAY_CONFIG.CURRENCY} {savingsPerMember}/person
                </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                    <User className="h-3 w-3" />
                    <span>
                        {group.creator?.name || 'Unknown'}
                        {isCreator && <span className="ml-1 opacity-70">(You)</span>}
                    </span>
                </div>
                <div className="flex items-center gap-1.5">
                    <Calendar className="h-3 w-3" />
                    <span>{formatDistanceToNow(new Date(group.created_at), { addSuffix: true })}</span>
                </div>
            </div>

            {group.description && (
                <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-3">
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {group.description}
                    </p>
                </div>
            )}
        </section>
    );
});