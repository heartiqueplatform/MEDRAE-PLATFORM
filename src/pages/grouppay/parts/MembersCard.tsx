// src/pages/grouppay/parts/MembersCard.tsx

import { memo } from 'react';
import { Users, Crown } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { UserAvatar } from '@/components/ui/avatar';
import type { StudyGroup } from '@/types/grouppay';

interface MembersCardProps {
    group: StudyGroup;
    currentUserId?: string;
    currentMemberCount: number;
    maxMembers: number;
}

const MemberRow = memo(function MemberRow({
    member, currentUserId,
}: {
    member: NonNullable<StudyGroup['members']>[number];
    currentUserId?: string;
}) {
    const isLeader = member.role === 'leader';
    const isCurrentUser = member.user_id === currentUserId;
    return (
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 dark:bg-[#0d1117]">
            <UserAvatar
                src={member.profile?.avatar_url || undefined}
                name={member.profile?.name || 'Unknown'}
                size="sm"
            />
            <div className="flex-1 min-w-0">
                <p className="text-[12px] font-bold flex items-center gap-1.5 truncate text-slate-900 dark:text-white">
                    <span className="truncate">{member.profile?.name || 'Unknown'}</span>
                    {isLeader && <Crown className="h-3 w-3 text-amber-500 shrink-0" />}
                    {isCurrentUser && (
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 shrink-0">
                            You
                        </span>
                    )}
                </p>
                {isLeader && (
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mt-0.5">
                        Leader
                    </p>
                )}
            </div>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                {formatDistanceToNow(new Date(member.joined_at), { addSuffix: true })}
            </span>
        </div>
    );
});

export const MembersCard = memo(function MembersCard({
    group, currentUserId, currentMemberCount, maxMembers,
}: MembersCardProps) {
    return (
        <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-violet-400/10 flex items-center justify-center shrink-0">
                        <Users className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400 leading-none mb-1">
                            Members
                        </p>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                            {currentMemberCount}/{maxMembers}
                        </h3>
                    </div>
                </div>
            </div>
            <div className="space-y-1.5">
                {group.members?.map((member) => (
                    <MemberRow key={member.id} member={member} currentUserId={currentUserId} />
                ))}
            </div>
        </section>
    );
});