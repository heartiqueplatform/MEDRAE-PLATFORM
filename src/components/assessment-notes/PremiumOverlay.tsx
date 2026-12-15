// src/components/assessment-notes/PremiumOverlay.tsx
import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, GraduationCap, Lock, Sparkles, X } from "lucide-react";
import { TUTOR_SUBSCRIPTION, STUDENT_SUBSCRIPTION } from "./types";

export type PremiumOverlayProps = {
    open: boolean;
    onClose: () => void;
    isTutor: boolean;
    noteTitle?: string;
};

export function PremiumOverlay({
    open,
    onClose,
    isTutor,
    noteTitle,
}: PremiumOverlayProps) {
    const navigate = useNavigate();
    const sub = isTutor ? TUTOR_SUBSCRIPTION : STUDENT_SUBSCRIPTION;

    return (
        <AnimatePresence>
            {open && (
                <div className="fixed inset-0 z-[999] flex items-center justify-center p-4">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-black/70 backdrop-blur-md"
                    />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="relative max-w-md w-full bg-white dark:bg-gray-900 rounded-3xl shadow-2xl overflow-hidden"
                    >
                        <div
                            className={`relative p-8 text-center ${isTutor
                                ? "bg-gradient-to-br from-purple-500 via-indigo-500 to-blue-500"
                                : "bg-gradient-to-br from-amber-500 via-orange-500 to-red-500"
                                }`}
                        >
                            <button
                                onClick={onClose}
                                className="absolute top-4 right-4 text-white/80 hover:text-white"
                            >
                                <X className="w-5 h-5" />
                            </button>
                            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                                {isTutor ? (
                                    <GraduationCap className="w-10 h-10 text-white" />
                                ) : (
                                    <Lock className="w-10 h-10 text-white" />
                                )}
                            </div>
                            <h3 className="text-xl font-bold text-white mb-1">
                                {isTutor ? "Tutor Pro Access Required" : "Premium Resource"}
                            </h3>
                            <p className="text-white/80 text-sm">{noteTitle}</p>
                        </div>
                        <div className="p-6">
                            <div className="space-y-3 mb-6">
                                {sub.features.map((feature, idx) => (
                                    <div key={idx} className="flex items-center gap-3 text-sm">
                                        <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                                        <span>{feature}</span>
                                    </div>
                                ))}
                            </div>

                            <div className="text-center mb-4">
                                <span className="text-3xl font-bold">
                                    {sub.currency} {sub.price}
                                </span>
                                <span className="text-sm text-gray-500 dark:text-gray-400">
                                    {" "}
                                    / {sub.duration}
                                </span>
                            </div>

                            <button
                                onClick={() => {
                                    onClose();
                                    navigate("/subscription", {
                                        state: { role: isTutor ? "tutor" : "student" },
                                    });
                                }}
                                className={`w-full font-bold py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-2 mb-3 ${isTutor
                                    ? "bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white"
                                    : "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white"
                                    }`}
                            >
                                <Sparkles className="w-4 h-4" />
                                <span>
                                    {isTutor
                                        ? `Upgrade to Tutor Pro — ${sub.currency} ${sub.price}`
                                        : `Unlock All — ${sub.currency} ${sub.price} for ${sub.duration}`}
                                </span>
                            </button>
                            <button
                                onClick={onClose}
                                className="w-full text-gray-500 hover:text-gray-700 dark:text-gray-400 text-sm font-medium"
                            >
                                Maybe later
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}