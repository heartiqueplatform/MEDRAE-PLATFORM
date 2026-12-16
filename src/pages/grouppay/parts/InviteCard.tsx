// src/pages/grouppay/parts/InviteCard.tsx

import { memo, useCallback } from 'react';
import { Copy, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { IconBtn } from './atoms';
import { tap } from './helpers';
import type { StudyGroup } from '@/types/grouppay';

interface InviteCardProps {
    group: StudyGroup;
}

export const InviteCard = memo(function InviteCard({ group }: InviteCardProps) {
    const onCopy = useCallback(() => {
        tap();
        navigator.clipboard.writeText(group.group_code);
        toast.success('Invite code copied to clipboard!');
    }, [group.group_code]);

    const onShare = useCallback(async () => {
        tap();
        try {
            await navigator.share({
                title: `Join ${group.group_name} on Medrae GroupPay`,
                text: `Join our study group "${group.group_name}" using code: ${group.group_code}`,
                url: window.location.href,
            });
        } catch { /* cancelled */ }
    }, [group.group_name, group.group_code]);

    return (
        <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
                <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none mb-1">
                        Invite code
                    </p>
                    <code className="text-lg font-bold tabular-nums tracking-widest text-slate-900 dark:text-white">
                        {group.group_code}
                    </code>
                </div>
                <div className="flex items-center gap-1.5">
                    <IconBtn icon={<Copy className="h-4 w-4" />} label="Copy" onClick={onCopy} />
                    <IconBtn icon={<Share2 className="h-4 w-4" />} label="Share" onClick={onShare} />
                </div>
            </div>
        </section>
    );
});