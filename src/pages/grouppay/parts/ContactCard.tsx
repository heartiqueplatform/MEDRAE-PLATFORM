// src/pages/grouppay/parts/ContactCard.tsx

import { memo, useCallback } from 'react';
import { Phone, Copy, MessageCircle, Mail, AlertTriangle, ExternalLink } from 'lucide-react';
import { GROUPPAY_CONFIG, type StudyGroup } from '@/types/grouppay';
import { toast } from 'sonner';
import { ContactRow, MiniBtn, InfoCallout } from './atoms';
import { tap, phoneHref, whatsappUrl, emailHref } from './helpers';

interface ContactCardProps {
    group: StudyGroup;
    pricePerMember: number;
}

export const ContactCard = memo(function ContactCard({ group, pricePerMember }: ContactCardProps) {
    const hasAny = !!(group.leader_phone || group.leader_whatsapp || group.leader_email);
    if (!hasAny) return null;

    const onCall = useCallback(() => {
        tap();
        window.location.href = phoneHref(group.leader_phone || '');
    }, [group.leader_phone]);

    const onCopyPhone = useCallback(() => {
        tap();
        navigator.clipboard.writeText(group.leader_phone || '');
        toast.success('Phone number copied!');
    }, [group.leader_phone]);

    const onWhatsApp = useCallback(() => {
        tap();
        window.open(whatsappUrl(group.leader_whatsapp || ''), '_blank');
    }, [group.leader_whatsapp]);

    const onEmail = useCallback(() => {
        tap();
        window.location.href = emailHref(group.leader_email || '');
    }, [group.leader_email]);

    return (
        <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3">
            <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-blue-400/10 flex items-center justify-center shrink-0">
                    <Phone className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 leading-none mb-1">
                        Contributions
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                        Group leader contact
                    </h3>
                </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Send your contribution ({GROUPPAY_CONFIG.CURRENCY} {pricePerMember}) directly to the leader.
            </p>

            <div className="space-y-2">
                {group.leader_phone && (
                    <ContactRow
                        icon={<Phone className="h-3.5 w-3.5" />}
                        label="Phone"
                        value={group.leader_phone}
                        actions={
                            <>
                                <MiniBtn icon={<Phone className="h-3.5 w-3.5" />} label="Call" onClick={onCall} />
                                <MiniBtn icon={<Copy className="h-3.5 w-3.5" />} label="Copy" onClick={onCopyPhone} />
                            </>
                        }
                    />
                )}
                {group.leader_whatsapp && (
                    <ContactRow
                        icon={<MessageCircle className="h-3.5 w-3.5" />}
                        label="WhatsApp"
                        value={group.leader_whatsapp}
                        actions={
                            <MiniBtn icon={<ExternalLink className="h-3.5 w-3.5" />} label="Chat" onClick={onWhatsApp} />
                        }
                    />
                )}
                {group.leader_email && (
                    <ContactRow
                        icon={<Mail className="h-3.5 w-3.5" />}
                        label="Email"
                        value={group.leader_email}
                        actions={
                            <MiniBtn icon={<Mail className="h-3.5 w-3.5" />} label="Email" onClick={onEmail} />
                        }
                    />
                )}
            </div>

            <InfoCallout
                tone="amber"
                icon={<AlertTriangle className="h-3.5 w-3.5" />}
                body="Only send money to group leaders you know personally. Medrae does not handle individual contributions."
            />
        </section>
    );
});