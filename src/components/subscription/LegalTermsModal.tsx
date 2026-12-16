import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { X, Gavel, AlertCircle, Shield, FileText } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";

interface LegalTermsModalProps {
    onClose: () => void;
    onAgree?: () => void;
}

export function LegalTermsModal({ onClose, onAgree }: LegalTermsModalProps) {
    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", handleEscape);
        return () => document.removeEventListener("keydown", handleEscape);
    }, [onClose]);

    const handleAgree = () => {
        if (onAgree) onAgree();
        onClose();
    };

    return (
        <CenteredModal
            open
            onClose={onClose}
            hideHeader
            noScrollBody
            maxWidthClass="max-w-2xl"
            maxHeight="92vh"
            bodyClassName="relative"
        >
            <div className="relative flex flex-col flex-1 min-h-0">
                {/* ── HEADER ROW ────────────────────────────────── */}
                <div className="shrink-0 flex items-center gap-2 px-3 h-12 border-0">
                    <div className="h-8 w-8 rounded-full flex items-center justify-center shrink-0 bg-slate-100 dark:bg-white/[0.06]">
                        <Gavel className="h-4 w-4 text-slate-600 dark:text-slate-300" strokeWidth={2.2} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h2 className="text-sm font-bold leading-tight truncate text-slate-900 dark:text-white">
                            Terms and Conditions
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                            Please read before you pay
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Close"
                        className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5 transition-colors"
                        style={{ touchAction: "manipulation" }}
                    >
                        <X className="h-4 w-4" strokeWidth={2.5} />
                    </button>
                </div>

                {/* ── BODY ──────────────────────────────────────── */}
                <div
                    className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain px-4 pt-3 pb-4 space-y-4 text-slate-700 dark:text-slate-300"
                    style={{ WebkitOverflowScrolling: "touch" }}
                >
                    {/* Refund & Billing Policy */}
                    <div className="rounded-2xl bg-slate-100 dark:bg-white/[0.04] p-4">
                        <h3 className="font-bold text-base text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                            <AlertCircle className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            Refund & billing policy
                        </h3>
                        <div className="space-y-2 text-[13px] leading-relaxed">
                            <p className="font-semibold text-slate-900 dark:text-white">
                                We keep billing simple and fair. By paying, you agree to the following.
                            </p>
                            <p className="font-semibold text-slate-900 dark:text-white pt-1">
                                When we will refund or credit you
                            </p>
                            <ul className="list-disc list-inside space-y-1">
                                <li>
                                    <strong>You paid but never got access.</strong> We investigate, then either restore access or refund you in full.
                                </li>
                                <li>
                                    <strong>You were charged twice.</strong> The duplicate amount is refunded in full.
                                </li>
                                <li>
                                    <strong>A technical fault on our side stopped you from using the service.</strong> Contact support within 7 days of payment — we will either extend your access to cover the lost time, or refund the affected portion. Your choice.
                                </li>
                                <li>
                                    <strong>M-Pesa reversed the payment.</strong> Safaricom returns the amount automatically within 24–48 hours.
                                </li>
                            </ul>
                            <p className="font-semibold text-slate-900 dark:text-white pt-1">
                                When a refund is not automatic
                            </p>
                            <ul className="list-disc list-inside space-y-1">
                                <li>
                                    <strong>Change of mind after access has been granted and used.</strong>
                                </li>
                                <li>
                                    <strong>Unused time after you stop using the service early.</strong> We are happy to review your case, but a refund is not automatic.
                                </li>
                                <li>
                                    <strong>Accidental purchases after the subscription has been activated and used.</strong>
                                </li>
                            </ul>
                            <p className="text-[12px] text-slate-600 dark:text-slate-400 pt-1">
                                If you believe a payment was charged unfairly, please email{" "}
                                <a
                                    href="mailto:medraenursing@gmail.com"
                                    className="font-semibold text-indigo-600 dark:text-indigo-400 underline underline-offset-2"
                                >
                                    medraenursing@gmail.com
                                </a>{" "}
                                before raising a dispute with your bank or M-Pesa. We will always try to resolve billing issues fairly and quickly first.
                            </p>
                        </div>
                    </div>

                    {/* Limitation of Liability */}
                    <div className="rounded-2xl bg-blue-50 dark:bg-blue-500/[0.08] p-4">
                        <h3 className="font-bold text-base text-blue-900 dark:text-blue-300 mb-2 flex items-center gap-2">
                            <Shield className="h-5 w-5 shrink-0" />
                            Limitation of liability
                        </h3>
                        <div className="space-y-2 text-[13px] leading-relaxed">
                            <p>
                                To the maximum extent permitted by law, Medrae and its affiliates are not liable for:
                            </p>
                            <ul className="list-disc list-inside space-y-1">
                                <li>Indirect, incidental, special, consequential or punitive damages</li>
                                <li>Loss of profits, data, use, goodwill or other intangible losses</li>
                                <li>Damages related to your inability to use the service</li>
                                <li>Unauthorised access to or use of our servers and personal information</li>
                            </ul>
                            <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                Our total liability for any claim is limited to the amount you paid for the current subscription period. Nothing in this section limits any rights you have under the Kenyan Consumer Protection Act 2012 or any other applicable law that cannot be excluded by agreement.
                            </p>
                        </div>
                    </div>

                    {/* Subscription conduct & termination */}
                    <div className="rounded-2xl bg-slate-100 dark:bg-white/[0.04] p-4">
                        <h3 className="font-bold text-base text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                            <FileText className="h-5 w-5 shrink-0" />
                            Using the service fairly
                        </h3>
                        <div className="space-y-2 text-[13px] leading-relaxed">
                            <p>
                                Your subscription gives you personal access to Medrae premium content for the period you paid for. We ask that you use it fairly:
                            </p>
                            <ul className="list-disc list-inside space-y-1">
                                <li>Do not share your account or resell access.</li>
                                <li>Do not copy, scrape or redistribute premium content.</li>
                                <li>Do not attempt to bypass, overload or interfere with the service.</li>
                            </ul>
                            <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                If we detect clear abuse of these rules, we may suspend or terminate the account. Where the abuse is confirmed, any remaining unused period is not refundable. This is the only case where we suspend access without a billing error on our side.
                            </p>
                        </div>
                    </div>

                    {/* Acknowledgment */}
                    <div className="rounded-2xl bg-slate-100 dark:bg-white/[0.04] p-4">
                        <p className="text-[13px] font-bold text-slate-900 dark:text-white">
                            By clicking Pay and completing this transaction, you acknowledge that:
                        </p>
                        <ul className="list-disc list-inside space-y-1 text-[12px] mt-2 text-slate-700 dark:text-slate-300">
                            <li>You have read and understood these terms.</li>
                            <li>Your purchase is for a fixed period (1 or 2 months) and does not auto-renew.</li>
                            <li>Billing errors on our side will be corrected as described above.</li>
                            <li>You will use the service fairly and not share or resell access.</li>
                            <li>You are at least 18 years old, or you have your parent or guardian's consent to make this purchase.</li>
                        </ul>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-2">
                            We record the date and time you accept these terms, so we can refer to it if a billing question ever arises.
                        </p>
                    </div>
                </div>

                {/* ── FOOTER ────────────────────────────────────── */}
                <div className="shrink-0 px-4 py-3 border-t border-slate-100 dark:border-white/[0.06]">
                    <Button
                        onClick={handleAgree}
                        className="w-full h-12 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white active:scale-[0.98] transition-transform"
                        style={{ touchAction: "manipulation" }}
                    >
                        I understand and agree to all terms
                    </Button>
                </div>
            </div>
        </CenteredModal>
    );
}