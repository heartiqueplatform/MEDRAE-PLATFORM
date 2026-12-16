// src/pages/grouppay/parts/atoms.tsx

import { memo } from 'react';
import { CheckCircle, Clock, AlertCircle } from 'lucide-react';
import type { GroupPaymentStatus } from '@/types/grouppay';

/* ── Loading skeleton ── */
export const LoadingSkeleton = memo(function LoadingSkeleton() {
    return (
        <div className="space-y-3 animate-pulse">
            <div className="h-40 rounded-2xl bg-white dark:bg-[#161b22]" />
            <div className="h-32 rounded-2xl bg-white dark:bg-[#161b22]" />
            <div className="h-32 rounded-2xl bg-white dark:bg-[#161b22]" />
        </div>
    );
});

/* ── Tiny summary row used in payment dialog ── */
export const SummaryRow = memo(function SummaryRow({
    label, value, strike,
}: { label: string; value: string; strike?: string }) {
    return (
        <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
            <span className="text-[11px] font-bold text-slate-900 dark:text-white tabular-nums">
                {value}
                {strike && (
                    <span className="ml-1.5 text-[10px] line-through opacity-60 text-slate-400 dark:text-slate-500">
                        {strike}
                    </span>
                )}
            </span>
        </div>
    );
});

/* ── Contact row ── */
export const ContactRow = memo(function ContactRow({
    icon, label, value, actions,
}: { icon: React.ReactNode; label: string; value: string; actions: React.ReactNode }) {
    return (
        <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-[#0d1117]">
            <span className="text-slate-400 dark:text-slate-500 shrink-0">{icon}</span>
            <div className="flex-1 min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none mb-0.5">
                    {label}
                </p>
                <p className="text-[12px] font-mono font-bold tabular-nums text-slate-900 dark:text-white truncate">
                    {value}
                </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">{actions}</div>
        </div>
    );
});

/* ── Small action button ── */
export const MiniBtn = memo(function MiniBtn({
    icon, label, onClick,
}: { icon: React.ReactNode; label: string; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className="h-8 px-2 rounded-lg bg-white dark:bg-white/[0.06] text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1 active:scale-[0.92] transition-transform"
            style={{ touchAction: 'manipulation' }}
        >
            {icon}
            <span>{label}</span>
        </button>
    );
});

/* ── Icon button ── */
export const IconBtn = memo(function IconBtn({
    icon, label, onClick,
}: { icon: React.ReactNode; label: string; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1.5 active:scale-[0.97] transition-transform"
            style={{ touchAction: 'manipulation' }}
        >
            {icon}
            {label}
        </button>
    );
});

/* ── Mini stat cell ── */
export const MiniStat = memo(function MiniStat({
    label, value, sub, tone,
}: { label: string; value: string; sub?: string; tone?: 'emerald' }) {
    const valueColor =
        tone === 'emerald'
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-slate-900 dark:text-white';
    return (
        <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-2.5 text-center">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none mb-1">
                {label}
            </p>
            <p className={`text-[12px] font-bold tabular-nums ${valueColor}`}>{value}</p>
            {sub && (
                <p className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">{sub}</p>
            )}
        </div>
    );
});

/* ── Payment status badge ── */
export const PaymentBadge = memo(function PaymentBadge({ status }: { status: GroupPaymentStatus }) {
    const isSuccess = status.is_successful;
    const isPending = status.status === 'pending';
    const cls = isSuccess
        ? 'bg-emerald-50 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-400'
        : isPending
            ? 'bg-amber-50 dark:bg-amber-400/10 text-amber-700 dark:text-amber-400'
            : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300';
    return (
        <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full ${cls}`}>
            {isSuccess ? <CheckCircle className="h-2.5 w-2.5" /> : isPending ? <Clock className="h-2.5 w-2.5" /> : <AlertCircle className="h-2.5 w-2.5" />}
            {status.status}
        </span>
    );
});

/* ── Info callout (amber / rose / blue / emerald) ── */
type Tone = 'amber' | 'rose' | 'blue' | 'emerald';

const CALLOUT_STYLES: Record<Tone, { bg: string; text: string; body: string }> = {
    amber: { bg: 'bg-amber-50 dark:bg-amber-400/10', text: 'text-amber-700 dark:text-amber-400', body: 'text-amber-700/80 dark:text-amber-300/80' },
    rose: { bg: 'bg-rose-50 dark:bg-rose-400/10', text: 'text-rose-700 dark:text-rose-400', body: 'text-rose-700/80 dark:text-rose-300/80' },
    blue: { bg: 'bg-blue-50 dark:bg-blue-400/10', text: 'text-blue-700 dark:text-blue-400', body: 'text-blue-700/80 dark:text-blue-300/80' },
    emerald: { bg: 'bg-emerald-50 dark:bg-emerald-400/10', text: 'text-emerald-700 dark:text-emerald-400', body: 'text-emerald-700/80 dark:text-emerald-300/80' },
};

export const InfoCallout = memo(function InfoCallout({
    tone, icon, title, body,
}: { tone: Tone; icon: React.ReactNode; title?: string; body: React.ReactNode }) {
    const s = CALLOUT_STYLES[tone];
    return (
        <div className={`rounded-xl p-3 ${s.bg}`}>
            <div className="flex items-start gap-2">
                <span className={`shrink-0 mt-0.5 ${s.text}`}>{icon}</span>
                <div className="min-w-0 flex-1">
                    {title && (
                        <p className={`text-[11px] font-bold uppercase tracking-wider ${s.text} mb-1`}>{title}</p>
                    )}
                    <div className={`text-[11px] leading-relaxed ${s.body}`}>{body}</div>
                </div>
            </div>
        </div>
    );
});