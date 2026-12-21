import { MessageCircle, Send, GraduationCap, Award, Trophy, Zap, Gift, Clock } from "lucide-react";
import { motion } from "framer-motion";

export const SuccessSection: React.FC<{
    tokensToday: number;
    tokens: number;
    onWhatsAppShare: () => void;
    onTelegramShare: () => void;
    onClose: () => void;
    reduceMotion: boolean;
}> = ({ tokensToday, tokens, onWhatsAppShare, onTelegramShare, onClose, reduceMotion }) => {
    return (
        <div className="flex flex-col">
            <motion.div
                initial={reduceMotion ? {} : { opacity: 0, y: 8 }}
                animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: 0.06 }}
                className="rounded-2xl bg-slate-50 dark:bg-white/[0.03] overflow-hidden mb-4"
            >
                <div className="flex items-center justify-between px-4 py-3">
                    <span className="flex items-center gap-2 text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                        <Trophy className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                        Tokens earned
                    </span>
                    <span className="text-[15px] font-bold tabular-nums text-slate-900 dark:text-white">
                        +{tokensToday || 0}
                    </span>
                </div>
                <div className="h-px bg-slate-200/70 dark:bg-white/[0.06] mx-4" />
                <div className="flex items-center justify-between px-4 py-3">
                    <span className="flex items-center gap-2 text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                        <Award className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                        Total tokens
                    </span>
                    <span className="text-[15px] font-bold tabular-nums text-slate-900 dark:text-white">
                        {tokens || 0}
                    </span>
                </div>
            </motion.div>

            <motion.div
                initial={reduceMotion ? {} : { opacity: 0, y: 8 }}
                animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: 0.12 }}
                className="rounded-2xl bg-slate-50 dark:bg-white/[0.03] p-4 mb-4"
            >
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-2.5">
                    Rewards
                </p>
                <div className="space-y-2.5">
                    <div className="flex items-start gap-2.5">
                        <Zap className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 mt-0.5 shrink-0" />
                        <div className="flex-1">
                            <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                                Instant tokens
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                +5 for WhatsApp, +10 for Telegram
                            </p>
                        </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                        <Gift className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 mt-0.5 shrink-0" />
                        <div className="flex-1">
                            <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                                +2 days Premium
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                When your friend creates a real account
                            </p>
                        </div>
                    </div>
                </div>
            </motion.div>

            <motion.div
                initial={reduceMotion ? {} : { opacity: 0, y: 8 }}
                animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: 0.18 }}
                className="text-center mb-5"
            >
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-slate-100 dark:bg-white/[0.06] mb-2.5">
                    <GraduationCap className="w-6 h-6 text-slate-500 dark:text-slate-400" />
                </div>
                <h3 className="text-[16px] font-bold text-slate-900 dark:text-white mb-1 tracking-tight">
                    You're on fire
                </h3>
                <p className="text-slate-600 dark:text-slate-400 text-[12px] leading-relaxed max-w-sm mx-auto">
                    Share with a nursing friend. Every real signup earns you 2 days of Premium — the more you share, the longer you stay Premium free.
                </p>
            </motion.div>

            <div className="flex flex-col gap-2">
                <motion.button
                    initial={reduceMotion ? {} : { opacity: 0, y: 6 }}
                    animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: 0.24 }}
                    whileTap={reduceMotion ? {} : { scale: 0.98 }}
                    onClick={onWhatsAppShare}
                    className="w-full flex flex-col items-center justify-center gap-0.5 py-3.5 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white font-bold transition-colors"
                >
                    <span className="flex items-center gap-2 text-sm">
                        <MessageCircle className="w-4 h-4" />
                        Share on WhatsApp
                    </span>
                    <span className="text-[10px] font-medium opacity-90">
                        +5 tokens now, +2 days Premium when they join
                    </span>
                </motion.button>

                <motion.button
                    initial={reduceMotion ? {} : { opacity: 0, y: 6 }}
                    animate={reduceMotion ? {} : { opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: 0.28 }}
                    whileTap={reduceMotion ? {} : { scale: 0.98 }}
                    onClick={onTelegramShare}
                    className="w-full flex flex-col items-center justify-center gap-0.5 py-3.5 rounded-xl bg-[#0088cc] hover:bg-[#0077b5] text-white font-bold transition-colors"
                >
                    <span className="flex items-center gap-2 text-sm">
                        <Send className="w-4 h-4" />
                        Share on Telegram
                    </span>
                    <span className="text-[10px] font-medium opacity-90">
                        +10 tokens now, +2 days Premium when they join
                    </span>
                </motion.button>

                <motion.button
                    initial={reduceMotion ? {} : { opacity: 0 }}
                    animate={reduceMotion ? {} : { opacity: 1 }}
                    transition={{ duration: 0.22, delay: 0.34 }}
                    onClick={onClose}
                    className="mt-1 w-full h-11 rounded-xl text-[12px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.04] active:scale-[0.98] transition-all"
                >
                    Continue Learning
                </motion.button>
            </div>

            <motion.div
                initial={reduceMotion ? {} : { opacity: 0 }}
                animate={reduceMotion ? {} : { opacity: 1 }}
                transition={{ duration: 0.22, delay: 0.38 }}
                className="mt-4 flex items-center justify-center gap-1.5"
            >
                <Clock className="w-3 h-3 text-slate-400" />
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                    Rewards unlock when they actually sign up
                </p>
            </motion.div>
        </div>
    );
};