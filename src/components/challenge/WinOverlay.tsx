// src/components/challenge/WinOverlay.tsx

import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";

interface WinOverlayProps {
    show: boolean;
    onClose: () => void;
}

export function WinOverlay({ show, onClose }: WinOverlayProps) {
    if (typeof document === "undefined") return null;

    return createPortal(
        <AnimatePresence>
            {show && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-xl flex items-center justify-center p-6 overflow-hidden"
                    onClick={onClose}
                >
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-amber-500/20 rounded-full blur-[100px] animate-pulse" />
                    <div className="absolute top-1/4 left-1/4 w-32 h-32 bg-blue-500/10 rounded-full blur-[80px]" />
                    <motion.div
                        initial={{ scale: 0.8, y: 40, opacity: 0 }}
                        animate={{ scale: 1, y: 0, opacity: 1 }}
                        exit={{ scale: 0.8, y: 40, opacity: 0 }}
                        transition={{ type: "spring", damping: 15 }}
                        className="relative bg-white dark:bg-slate-900 rounded-[2.5rem] p-8 md:p-12 flex flex-col items-center justify-center shadow-[0_32px_128px_-12px_rgba(0,0,0,0.5)] w-full max-w-lg text-center overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
                        <div className="relative mb-6">
                            <div className="absolute inset-0 bg-amber-400/30 blur-2xl rounded-full" />
                            <motion.div
                                animate={{ y: [0, -15, 0] }}
                                transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                            >
                                <Trophy
                                    size={64}
                                    className="relative text-amber-500 drop-shadow-[0_0_15px_rgba(245,158,11,0.5)]"
                                />
                            </motion.div>
                        </div>
                        <div className="space-y-3 mb-8">
                            <div>
                                <p className="text-amber-500 text-[10px] uppercase tracking-[0.4em] mb-2">Champion</p>
                                <h1 className="text-4xl md:text-5xl text-slate-900 dark:text-white tracking-tighter italic uppercase">
                                    Victory!
                                </h1>
                            </div>
                            <div className="h-px w-12 bg-slate-200 dark:bg-slate-700 mx-auto" />
                            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed max-w-xs mx-auto">
                                Clinical dominance established. You've out-performed your peer.
                            </p>
                        </div>
                        <Button
                            size="lg"
                            onClick={() => {
                                if (navigator.vibrate) navigator.vibrate(50);
                                onClose();
                            }}
                            className="h-12 px-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-xl border-0 text-sm"
                        >
                            Continue
                        </Button>
                        <p className="mt-2 text-[9px] font-bold text-slate-400 uppercase tracking-[0.3em]">
                            Clinical Challenge
                        </p>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
}