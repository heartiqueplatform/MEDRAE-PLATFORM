// src/pages/grouppay/parts/PaymentDialog.tsx

import { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronLeft, Phone, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GROUPPAY_CONFIG, type StudyGroup } from '@/types/grouppay';
import { grouppayService } from '@/services/grouppayService';
import { toast } from 'sonner';
import { SummaryRow } from './atoms';
import { tap } from './helpers';

type PaymentStep = 'form' | 'processing' | 'success' | 'failed';

interface PaymentDialogProps {
    open: boolean;
    onClose: () => void;
    group: StudyGroup;
    userId: string;
    durationLabel: string;
    currentMemberCount: number;
    pricePerMember: number;
    individualPrice: number;
    totalAmount: number;
    totalSavings: number;
    hasMinimumMembers: boolean;
    onSuccess: () => void;
    onRefreshStatus: () => void;
}

const POLL_MS = 3000;
const POLL_MAX_MS = 180_000;

export function PaymentDialog({
    open, onClose, group, userId, durationLabel,
    currentMemberCount, pricePerMember, individualPrice, totalAmount, totalSavings,
    hasMinimumMembers, onSuccess, onRefreshStatus,
}: PaymentDialogProps) {
    const [phoneNumber, setPhoneNumber] = useState('');
    const [processing, setProcessing] = useState(false);
    const [step, setStep] = useState<PaymentStep>('form');
    const inFlightRef = useRef(false);
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const pollStartRef = useRef<number | null>(null);
    const mountedRef = useRef(true);

    /* Reset when dialog closes */
    useEffect(() => {
        if (!open) {
            if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
            pollStartRef.current = null;
            setPhoneNumber('');
            setStep('form');
            setProcessing(false);
            inFlightRef.current = false;
        }
    }, [open]);

    /* Cleanup on unmount + visibility pause */
    useEffect(() => {
        mountedRef.current = true;
        const onVis = () => { /* polling checks document.hidden inside */ };
        document.addEventListener('visibilitychange', onVis);
        return () => {
            mountedRef.current = false;
            document.removeEventListener('visibilitychange', onVis);
            if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
        };
    }, []);

    const stopPolling = useCallback(() => {
        if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
        pollStartRef.current = null;
    }, []);

    const startPolling = useCallback(() => {
        stopPolling();
        pollStartRef.current = Date.now();
        let completed = false;

        pollRef.current = setInterval(async () => {
            if (document.hidden) return; // don't burn requests in background
            if (pollStartRef.current && Date.now() - pollStartRef.current > POLL_MAX_MS) {
                stopPolling();
                return;
            }
            try {
                const status = await grouppayService.getGroupPaymentStatus(group.id);
                if (!mountedRef.current) return;
                onRefreshStatus();
                if (status.is_successful && !completed) {
                    completed = true;
                    stopPolling();
                    setStep('success');
                    onSuccess();
                }
            } catch (e) {
                console.warn('[PaymentDialog] poll failed:', e);
            }
        }, POLL_MS);
    }, [group.id, onRefreshStatus, onSuccess, stopPolling]);

    const handleInitiate = useCallback(async () => {
        if (!hasMinimumMembers) {
            toast.error('Group still needs more members to activate');
            return;
        }
        if (!phoneNumber || phoneNumber.length < 10) {
            toast.error('Please enter a valid phone number');
            return;
        }
        if (inFlightRef.current) return;
        inFlightRef.current = true;
        tap('success');
        setProcessing(true);
        setStep('processing');

        try {
            await grouppayService.initiateGroupPayment(group.id, userId, phoneNumber);
            setStep('success');
            toast.success('Payment initiated! Check your phone for M-Pesa prompt.');
            startPolling();
        } catch (error: any) {
            console.error('Payment error:', error);
            setStep('failed');
            toast.error(error.message || 'Failed to initiate payment');
        } finally {
            if (mountedRef.current) setProcessing(false);
            inFlightRef.current = false;
        }
    }, [group.id, userId, phoneNumber, hasMinimumMembers, startPolling]);

    const handleClose = useCallback(() => {
        if (processing) return;
        tap();
        onClose();
    }, [processing, onClose]);

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-6">
            <div className="absolute inset-0 bg-black/60" onClick={handleClose} style={{ touchAction: 'manipulation' }} />
            <div className="relative w-full sm:max-w-md bg-white dark:bg-[#161b22] rounded-t-2xl sm:rounded-2xl flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0">
                <header className="shrink-0 flex items-center gap-2 px-2 h-14 border-0">
                    <button
                        onClick={handleClose}
                        className="h-10 w-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5"
                        style={{ touchAction: 'manipulation' }}
                        aria-label="Close"
                    >
                        <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                    </button>
                    <div className="flex-1 min-w-0">
                        <h1 className="text-base font-bold leading-tight truncate">Group payment</h1>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                            {durationLabel} for {currentMemberCount} members
                        </p>
                    </div>
                </header>

                <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 space-y-3">
                    {step === 'form' && (
                        <>
                            <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-3 space-y-2">
                                <SummaryRow label="Plan" value={durationLabel} />
                                <SummaryRow label="Members" value={String(currentMemberCount)} />
                                <SummaryRow
                                    label="Per member"
                                    value={`${GROUPPAY_CONFIG.CURRENCY} ${pricePerMember}`}
                                    strike={`${GROUPPAY_CONFIG.CURRENCY} ${individualPrice}`}
                                />
                                <div className="h-px bg-slate-200/60 dark:bg-white/[0.06] my-1" />
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-900 dark:text-white">Total</span>
                                    <span className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                        {GROUPPAY_CONFIG.CURRENCY} {totalAmount}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-[11px] text-emerald-600 dark:text-emerald-400">
                                    <span>You save</span>
                                    <span className="font-bold tabular-nums">
                                        {GROUPPAY_CONFIG.CURRENCY} {totalSavings.toLocaleString()}
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="phone" className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                    <Phone className="h-3 w-3" /> M-Pesa phone number
                                </Label>
                                <Input
                                    id="phone"
                                    type="tel"
                                    inputMode="numeric"
                                    placeholder="0712345678"
                                    value={phoneNumber}
                                    onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                                    className="text-base h-11 rounded-xl border-0 bg-slate-50 dark:bg-[#0d1117] focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                                    maxLength={12}
                                />
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                    You will receive an STK push on this number.
                                </p>
                            </div>
                        </>
                    )}

                    {step === 'processing' && (
                        <div className="py-8 text-center space-y-3">
                            <Loader2 className="h-10 w-10 animate-spin text-emerald-500 mx-auto" />
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Processing payment</h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                Check your phone for the M-Pesa prompt.
                            </p>
                        </div>
                    )}

                    {step === 'success' && (
                        <div className="py-8 text-center space-y-3">
                            <div className="h-14 w-14 rounded-full bg-emerald-50 dark:bg-emerald-400/10 flex items-center justify-center mx-auto">
                                <CheckCircle className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Payment initiated</h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                All {currentMemberCount} members will be upgraded automatically once M-Pesa confirms.
                            </p>
                        </div>
                    )}

                    {step === 'failed' && (
                        <div className="py-8 text-center space-y-3">
                            <div className="h-14 w-14 rounded-full bg-rose-50 dark:bg-rose-400/10 flex items-center justify-center mx-auto">
                                <AlertCircle className="h-7 w-7 text-rose-600 dark:text-rose-400" />
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Payment failed</h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                Something went wrong. Please try again.
                            </p>
                        </div>
                    )}
                </main>

                <footer className="shrink-0 px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.06]">
                    {step === 'form' && (
                        <button
                            onClick={handleInitiate}
                            disabled={processing || !phoneNumber || !hasMinimumMembers}
                            className={`w-full h-11 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 transition-transform ${processing || !phoneNumber || !hasMinimumMembers ? 'bg-slate-200 dark:bg-white/[0.08] text-slate-400 cursor-not-allowed' : 'bg-emerald-600 active:scale-[0.97]'}`}
                            style={{ touchAction: 'manipulation' }}
                        >
                            <Phone className="h-4 w-4" />
                            Pay {GROUPPAY_CONFIG.CURRENCY} {totalAmount}
                        </button>
                    )}
                    {step === 'processing' && (
                        <button disabled className="w-full h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400 text-sm font-bold">
                            Waiting for M-Pesa…
                        </button>
                    )}
                    {step === 'success' && (
                        <Button
                            onClick={() => { tap(); onClose(); }}
                            className="w-full h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-sm font-bold active:scale-[0.97] transition-transform"
                            style={{ touchAction: 'manipulation' }}
                        >
                            Close
                        </Button>
                    )}
                    {step === 'failed' && (
                        <Button
                            onClick={() => { tap(); setStep('form'); }}
                            className="w-full h-11 rounded-xl bg-emerald-600 text-white text-sm font-bold active:scale-[0.97] transition-transform"
                            style={{ touchAction: 'manipulation' }}
                        >
                            Try again
                        </Button>
                    )}
                </footer>
            </div>
        </div>
    );
}