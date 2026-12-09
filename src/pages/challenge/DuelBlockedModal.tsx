// src/components/challenge/DuelBlockedModal.tsx

import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, X, Swords } from "lucide-react";
import { playSound } from "@/lib/soundManager";

interface DuelBlockedModalProps {
    open: boolean;
    opponentName?: string;
    direction: "outgoing" | "incoming";
    onClose: () => void;
    /** Optional: cancel the blocking challenge and retry. */
    onCancelExisting?: () => void | Promise<void>;
}

export function DuelBlockedModal({
    open,
    opponentName,
    direction,
    onClose,
    onCancelExisting,
}: DuelBlockedModalProps) {
    const who = opponentName?.trim() || "this player";

    const title =
        direction === "outgoing"
            ? "Challenge already in flight"
            : "Finish their challenge first";

    const body =
        direction === "outgoing"
            ? `You and ${who} already have an unresolved challenge. Wrap that one up before starting a new duel.`
            : `${who} already challenged you. Accept and complete their challenge before sending one back.`;

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center
                               bg-black/50 backdrop-blur-sm px-3 pb-3 sm:p-6"
                    onClick={onClose}
                >
                    <motion.div
                        initial={{ y: 40, opacity: 0, scale: 0.97 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: 20, opacity: 0, scale: 0.97 }}
                        transition={{ type: "spring", stiffness: 320, damping: 30 }}
                        onClick={(e) => e.stopPropagation()}
                        className="relative w-full max-w-sm rounded-2xl overflow-hidden
                                   bg-white dark:bg-[#161b22]
                                   border border-slate-200 dark:border-white/[0.08]
                                   shadow-2xl"
                    >
                        {/* Amber accent bar */}
                        <div className="h-1 w-full bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500" />

                        {/* Close */}
                        <button
                            onClick={onClose}
                            aria-label="Close"
                            className="absolute top-3 right-3 h-8 w-8 rounded-full
                                       flex items-center justify-center
                                       text-slate-400 hover:text-slate-600
                                       hover:bg-slate-100 dark:hover:bg-white/[0.06]
                                       active:scale-95 transition-all"
                        >
                            <X size={16} />
                        </button>

                        <div className="p-5 pt-4">
                            <div className="flex items-start gap-3">
                                <div className="h-11 w-11 shrink-0 rounded-2xl
                                                bg-amber-50 dark:bg-amber-400/10
                                                flex items-center justify-center">
                                    <Swords className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-white leading-snug">
                                        {title}
                                    </h3>
                                    <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                                        {body}
                                    </p>
                                </div>
                            </div>

                            <div className="mt-4 flex items-center gap-2">
                                <button
                                    onClick={() => { playSound("ui-tap"); onClose(); }}
                                    className="flex-1 h-10 rounded-xl
                                               bg-slate-100 dark:bg-white/[0.06]
                                               text-slate-700 dark:text-slate-200
                                               text-[13px] font-bold
                                               active:scale-[0.98] transition-transform"
                                >
                                    Got it
                                </button>

                                {onCancelExisting && (
                                    <button
                                        onClick={async () => {
                                            playSound("ui-tap");
                                            await onCancelExisting();
                                        }}
                                        className="flex-1 h-10 rounded-xl
                                                   bg-amber-500 hover:bg-amber-600 text-white
                                                   text-[13px] font-bold
                                                   flex items-center justify-center gap-1.5
                                                   active:scale-[0.98] transition-transform"
                                    >
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        Cancel & retry
                                    </button>
                                )}
                            </div>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}