// src/components/challenge/LossOverlay.tsx

import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Flame } from "lucide-react";
import { Button } from "@/components/ui/button";

interface LossOverlayProps {
    show: boolean;
    onClose: () => void;
}

export function LossOverlay({ show, onClose }: LossOverlayProps) {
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
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-rose-500/20 rounded-full blur-[100px] animate-pulse" />
                    <div className="absolute bottom-1/4 right-1/4 w-32 h-32 bg-red-500/10 rounded-full blur-[80px]" />
                    <motion.div
                        initial={{ scale: 0.8, y: 40, opacity: 0 }}
                        animate={{ scale: 1, y: 0, opacity: 1 }}
                        exit={{ scale: 0.8, y: 40, opacity: 0 }}
                        transition={{ type: "spring", damping: 15 }}
                        className="relative bg-white dark:bg-slate-900 rounded-[2.5rem] p-8 md:p-12 flex flex-col items-center justify-center shadow-[0_32px_128px_-12px_rgba(0,0,0,0.5)] w-full max-w-lg text-center overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-rose-400 to-transparent" />
                        <div className="relative mb-6">
                            <div className="absolute inset-0 bg-rose-400/30 blur-2xl rounded-full" />
                            <motion.div
                                animate={{ y: [0, -10, 0, -5, 0] }}
                                transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                            >
                                <Flame
                                    size={64}
                                    className="relative text-rose-500 drop-shadow-[0_0_15px_rgba(244,63,94,0.5)]"
                                />
                            </motion.div>
                        </div>
                        <div className="space-y-3 mb-8">
                            <div>
                                <p className="text-rose-500 text-[10px] uppercase tracking-[0.4em] mb-2">Outcome</p>
                                <h1 className="text-4xl md:text-5xl text-slate-900 dark:text-white tracking-tighter italic uppercase">
                                    Defeat
                                </h1>
                            </div>
                            <div className="h-px w-12 bg-slate-200 dark:bg-slate-700 mx-auto" />
                            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium leading-relaxed max-w-xs mx-auto">
                                Every loss is a lesson. Knowledge is power, and power grows with persistence.
                            </p>
                        </div>
                        <div className="flex flex-col gap-3 w-full">
                            <Button
                                size="lg"
                                onClick={() => {
                                    if (navigator.vibrate) navigator.vibrate(50);
                                    onClose();
                                }}
                                className="h-12 px-10 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 text-white uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-xl shadow-rose-500/30 border-0 text-sm"
                            >
                                Try Another Battle
                            </Button>
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.3em] mt-1">
                                Rise Again • Stronger Than Before
                            </p>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
}