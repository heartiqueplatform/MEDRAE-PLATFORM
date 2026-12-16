// src/pages/grouppay/parts/ActionsCard.tsx

import { memo } from 'react';
import { UserPlus, UserMinus, DollarSign, Trash2, Info } from 'lucide-react';
import { AddMember } from '@/components/grouppay/AddMember';
import { InfoCallout } from './atoms';
import { tap } from './helpers';
import type { StudyGroup } from '@/types/grouppay';

interface ActionsCardProps {
    group: StudyGroup;
    isMember: boolean;
    isCreator: boolean;
    isFull: boolean;
    hasMinimumMembers: boolean;
    membersNeeded: number;
    maxMembers: number;
    currentMemberCount: number;
    joining: boolean;
    leaving: boolean;
    deleting: boolean;
    onJoin: () => void;
    onRequestLeave: () => void;
    onRequestDelete: () => void;
    onOpenPayment: () => void;
    onMemberAdded: () => void;
}

export const ActionsCard = memo(function ActionsCard({
    group, isMember, isCreator, isFull, hasMinimumMembers,
    membersNeeded, maxMembers, currentMemberCount,
    joining, leaving, deleting,
    onJoin, onRequestLeave, onRequestDelete, onOpenPayment, onMemberAdded,
}: ActionsCardProps) {
    const showJoin = !isMember && !isFull && group.status !== 'closed' && !group.is_locked;
    const showMemberActions = isMember && !isCreator;
    const payDisabled = group.status === 'active' || !hasMinimumMembers;

    return (
        <section className="space-y-2">
            {showJoin && (
                <button
                    onClick={() => { tap('success'); onJoin(); }}
                    disabled={joining}
                    className="w-full h-11 rounded-xl bg-blue-600 text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform disabled:opacity-60"
                    style={{ touchAction: 'manipulation' }}
                >
                    <UserPlus className="h-4 w-4" />
                    {joining ? 'Joining…' : 'Join group'}
                </button>
            )}

            {showMemberActions && (
                <div className="grid grid-cols-2 gap-2">
                    <button
                        onClick={() => { tap('warning'); onRequestLeave(); }}
                        disabled={leaving}
                        className="h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-sm font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform"
                        style={{ touchAction: 'manipulation' }}
                    >
                        <UserMinus className="h-4 w-4" /> Leave
                    </button>
                    <button
                        onClick={() => { tap(); onOpenPayment(); }}
                        disabled={payDisabled}
                        className={`h-11 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition-transform ${payDisabled ? 'bg-slate-200 dark:bg-white/[0.08] text-slate-400 cursor-not-allowed' : 'bg-emerald-600 text-white active:scale-[0.97]'}`}
                        style={{ touchAction: 'manipulation' }}
                    >
                        <DollarSign className="h-4 w-4" />
                        {group.status === 'active' ? 'Active' : 'Pay'}
                    </button>
                </div>
            )}

            {isCreator && (
                <div className="grid grid-cols-2 gap-2">
                    <button
                        onClick={() => { tap('warning'); onRequestDelete(); }}
                        disabled={deleting}
                        className="h-11 rounded-xl bg-rose-50 dark:bg-rose-400/10 text-rose-700 dark:text-rose-400 text-sm font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform"
                        style={{ touchAction: 'manipulation' }}
                    >
                        <Trash2 className="h-4 w-4" /> Delete
                    </button>
                    <button
                        onClick={() => { tap(); onOpenPayment(); }}
                        disabled={payDisabled}
                        className={`h-11 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition-transform ${payDisabled ? 'bg-slate-200 dark:bg-white/[0.08] text-slate-400 cursor-not-allowed' : 'bg-emerald-600 text-white active:scale-[0.97]'}`}
                        style={{ touchAction: 'manipulation' }}
                    >
                        <DollarSign className="h-4 w-4" />
                        {group.status === 'active' ? 'Active' : 'Pay'}
                    </button>
                </div>
            )}

            {isCreator && group.status === 'open' && !group.is_locked && !isFull && (
                <AddMember
                    groupId={group.id}
                    existingMemberIds={(group.members ?? []).map((m) => m.user_id)}
                    currentMemberCount={currentMemberCount}
                    maxMembers={maxMembers}
                    onMemberAdded={onMemberAdded}
                />
            )}

            {isFull && !isMember && (
                <div className="rounded-xl bg-slate-100 dark:bg-white/[0.06] p-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Group full
                </div>
            )}
            {group.is_locked && !isMember && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-400/10 p-3 text-center text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                    Locked
                </div>
            )}
            {group.status === 'closed' && !isMember && (
                <div className="rounded-xl bg-slate-100 dark:bg-white/[0.06] p-3 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Closed
                </div>
            )}

            {isCreator && !hasMinimumMembers && group.status !== 'active' && (
                <InfoCallout
                    tone="amber"
                    icon={<Info className="h-3.5 w-3.5" />}
                    title={`Need ${membersNeeded} more member${membersNeeded > 1 ? 's' : ''}`}
                    body={`Your group activates once all ${maxMembers} slots are filled. Share the code with friends.`}
                />
            )}
        </section>
    );
});