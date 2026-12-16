// src/pages/grouppay/parts/PaymentStatusCard.tsx

import { memo } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { GROUPPAY_CONFIG, type GroupPaymentStatus } from '@/types/grouppay';
import { PaymentBadge } from './atoms';
import { tap } from './helpers';

interface PaymentStatusCardProps {
    status: GroupPaymentStatus;
    isCreator: boolean;
    onRetry: () => void;
}

export const PaymentStatusCard = memo(function PaymentStatusCard({
    status, isCreator, onRetry,
}: PaymentStatusCardProps) {
    return (
        <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-2">
            <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Payment status
                </p>
                <PaymentBadge status={status} />
            </div>

            <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Total amount</span>
                <span className="text-[11px] font-bold text-slate-900 dark:text-white tabular-nums">
                    {GROUPPAY_CONFIG.CURRENCY} {status.total_amount}
                </span>
            </div>

            {status.mpesa_receipt && (
                <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Receipt</span>
                    <code className="text-[11px] font-mono tabular-nums bg-slate-100 dark:bg-white/[0.06] px-1.5 py-0.5 rounded">
                        {status.mpesa_receipt}
                    </code>
                </div>
            )}

            {status.result_desc && status.status === 'failed' && (
                <div className="flex items-start gap-1.5 p-2 rounded-lg bg-rose-50 dark:bg-rose-400/10 text-[11px] text-rose-700 dark:text-rose-400 leading-snug">
                    <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
                    <span>{status.result_desc}</span>
                </div>
            )}

            {status.status === 'failed' && isCreator && (
                <button
                    onClick={() => { tap(); onRetry(); }}
                    className="w-full h-9 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-[12px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform"
                    style={{ touchAction: 'manipulation' }}
                >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry payment
                </button>
            )}
        </section>
    );
});