// src/pages/grouppay/parts/CelebrationModal.tsx

import { memo } from 'react';
import { PartyPopper, CheckCircle, Users, Rocket } from 'lucide-react';
import { GROUPPAY_CONFIG } from '@/types/grouppay';
import { MiniStat } from './atoms';
import { tap } from './helpers';

interface CelebrationModalProps {
    currentMemberCount: number;
    pricePerMember: number;
    totalAmount: number;
    totalSavings: number;
    durationLabel: string;
    onClose: () => void;
    onBrowse: () => void;
}

export const CelebrationModal = memo(function CelebrationModal({
    currentMemberCount, pricePerMember, totalAmount, totalSavings, durationLabel, onClose, onBrowse,
}: CelebrationModalProps) {
    return (
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-6">
            <div className="absolute inset-0 bg-black/60" style={{ touchAction: 'manipulation' }} />
            <div className="relative w-full sm:max-w-md bg-white dark:bg-[#161b22] rounded-t-2xl sm:rounded-2xl flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden">
                <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pt-6 pb-4 text-center space-y-4">
                    <div className="h-16 w-16 rounded-2xl bg-emerald-50 dark:bg-emerald-400/10 flex items-center justify-center mx-auto">
                        <PartyPopper className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                    </div>

                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                            Success
                        </p>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                            Group activated
                        </h2>
                        <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                            {durationLabel} premium unlocked for all {currentMemberCount} members
                        </p>
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-3 grid grid-cols-3 gap-2">
                        <MiniStat label="Members" value={String(currentMemberCount)} />
                        <MiniStat label="Per member" value={`${GROUPPAY_CONFIG.CURRENCY} ${pricePerMember}`} />
                        <MiniStat label="Total" value={`${GROUPPAY_CONFIG.CURRENCY} ${totalAmount}`} tone="emerald" />
                    </div>

                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-400/10 p-3 flex items-start gap-2 text-left">
                        <Rocket className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-snug">
                            Saved {GROUPPAY_CONFIG.CURRENCY} {totalSavings.toLocaleString()} vs {durationLabel} solo plans
                        </p>
                    </div>
                </main>

                <footer className="shrink-0 px-4 py-3 space-y-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                    <button
                        onClick={() => { tap(); onClose(); }}
                        className="w-full h-11 rounded-xl bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
                        style={{ touchAction: 'manipulation' }}
                    >
                        <CheckCircle className="h-4 w-4" />
                        Awesome, let's go
                    </button>
                    <button
                        onClick={() => { tap(); onBrowse(); }}
                        className="w-full h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
                        style={{ touchAction: 'manipulation' }}
                    >
                        <Users className="h-4 w-4" />
                        Browse groups
                    </button>
                </footer>
            </div>
        </div>
    );
});