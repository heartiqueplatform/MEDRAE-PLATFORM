import { memo, useCallback, useEffect, useState } from "react";
import { X, Send, Flame, Gift, Share2, Copy, Check, Clock, BookOpen, Users } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { buildShareMessage, loadShareImageFile } from "../utils/share";
import type { ReferralStats } from "@/lib/referrals";
import { buildReferralLink } from "@/lib/referrals";
export const ReferralShareModal = memo(({
    isOpen, onClose, referralCode, referralStats,
}: {
    isOpen: boolean;
    onClose: () => void;
    referralCode: string | null;
    referralStats?: ReferralStats | null;
}) => {
    const [copied, setCopied] = useState(false);

    useEffect(() => { if (isOpen) setCopied(false); }, [isOpen]);

    const shareUrl = referralCode ? buildReferralLink(referralCode) : "";
    const shareMessage = referralCode ? buildShareMessage(referralCode) : "";

    const handleShareWhatsApp = useCallback(() => {
        if (!referralCode) return;
        window.open(`https://wa.me/?text=${encodeURIComponent(shareMessage)}`, "_blank");
    }, [referralCode, shareMessage]);

    const handleShareTelegram = useCallback(() => {
        if (!referralCode) return;
        window.open(
            `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(
                "🎓 Study smarter with Medrae Nursing. Join through my link and we both unlock FREE Premium access!"
            )}`,
            "_blank"
        );
    }, [referralCode, shareUrl]);

    const handleCopy = useCallback(async () => {
        if (!referralCode) return;
        try {
            await navigator.clipboard.writeText(shareMessage);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch { /* ignore */ }
    }, [referralCode, shareMessage]);

    const handleShareNative = useCallback(async () => {
        if (!referralCode) return;
        const text = "🎓 Use my link and we BOTH get FREE Premium:";
        if (navigator.canShare) {
            const file = await loadShareImageFile();
            if (file && navigator.canShare({ files: [file] })) {
                try {
                    await navigator.share({
                        files: [file],
                        title: "Medrae Nursing · Your smarter companion for nursing education.",
                        text: `${text}\n${shareUrl}`,
                    });
                    return;
                } catch { /* cancelled */ }
            }
        }
        if (navigator.share) {
            try {
                await navigator.share({
                    title: "Medrae Nursing · Your smarter companion for nursing education.",
                    text, url: shareUrl,
                });
                return;
            } catch { /* cancelled */ }
        }
        handleCopy();
    }, [referralCode, shareUrl, handleCopy]);

    return (
        <CenteredModal open={isOpen} onClose={onClose} hideHeader maxWidthClass="max-w-md" maxHeight="90vh" fullBleedTop>
            <div className="bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 px-5 py-5 relative overflow-hidden">
                <div className="absolute -top-12 -right-12 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                <button
                    onClick={onClose}
                    aria-label="Close"
                    className="absolute top-3 right-3 p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
                >
                    <X size={16} />
                </button>
                <div className="relative">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider bg-white/20 backdrop-blur px-2 py-0.5 rounded-full text-white mb-2">
                        <Flame size={10} /> Limited reward
                    </span>
                    <h3 className="text-lg font-semibold text-white leading-tight">
                        Get <span className="text-yellow-300">FREE Premium</span>{" "}for every friend
                    </h3>
                </div>
            </div>

            <div className="px-5 py-4 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-center">
                        <p className="text-2xl font-bold text-violet-600 dark:text-violet-400 leading-none">+2</p>
                        <p className="text-[9.5px] font-semibold uppercase tracking-wide mt-1 text-slate-500 dark:text-slate-400">Days for you</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-center">
                        <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 leading-none">+1</p>
                        <p className="text-[9.5px] font-semibold uppercase tracking-wide mt-1 text-slate-500 dark:text-slate-400">Day for them</p>
                    </div>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2.5 space-y-1.5">
                    <div className="flex items-start gap-2">
                        <Clock className="w-3.5 h-3.5 text-violet-500 flex-shrink-0 mt-0.5" />
                        <p className="text-[11.5px] font-medium text-slate-900 dark:text-white leading-snug">
                            Premium <strong>stacks</strong>. Five friends means ten days free.
                        </p>
                    </div>
                    <div className="flex items-start gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-violet-500 flex-shrink-0 mt-0.5" />
                        <p className="text-[11.5px] font-medium text-slate-900 dark:text-white leading-snug">
                            More days means more practice questions and analytics.
                        </p>
                    </div>
                </div>

                {referralStats && referralStats.invites > 0 && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2 flex items-center justify-center gap-3 text-[10.5px] font-semibold text-slate-900 dark:text-white">
                        <span className="flex items-center gap-1">
                            <Users className="w-3 h-3 text-emerald-600" />
                            {referralStats.invites} joined
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="flex items-center gap-1">
                            <Gift className="w-3 h-3 text-violet-600" />
                            {referralStats.daysEarned} days earned
                        </span>
                    </div>
                )}
            </div>

            <div className="px-5 pt-2 pb-4 space-y-2">
                <button
                    onClick={handleShareWhatsApp}
                    disabled={!referralCode}
                    className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[13px] flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-40"
                >
                    <Share2 size={15} /> Share on WhatsApp
                </button>

                <div className="grid grid-cols-3 gap-1.5">
                    <button
                        onClick={handleShareTelegram}
                        disabled={!referralCode}
                        className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40"
                    >
                        <Send size={13} /> Telegram
                    </button>
                    <button
                        onClick={handleShareNative}
                        disabled={!referralCode}
                        className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40"
                    >
                        <Flame size={13} /> More
                    </button>
                    <button
                        onClick={handleCopy}
                        disabled={!referralCode}
                        className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] transition-transform disabled:opacity-40"
                    >
                        {copied ? <Check size={13} /> : <Copy size={13} />}
                        {copied ? "Copied" : "Copy"}
                    </button>
                </div>

                <button
                    onClick={onClose}
                    className="w-full text-center text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 py-1 transition-colors"
                >
                    Maybe later
                </button>
            </div>
        </CenteredModal>
    );
});
ReferralShareModal.displayName = "ReferralShareModal";