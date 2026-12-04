// src/components/challenge/SubmitModal.tsx

import { motion, AnimatePresence } from "framer-motion";

interface SubmitModalProps {
    show: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}

export function SubmitModal({ show, onCancel, onConfirm }: SubmitModalProps) {
    return (
        <AnimatePresence>
            {show && (
                <motion.div
                    className="fixed inset-0 bg-black/40 flex items-center justify-center z-[10000]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onCancel}
                >
                    <motion.div
                        className="bg-white dark:bg-slate-900 rounded-2xl p-6 w-11/12 max-w-md shadow-2xl flex flex-col gap-4"
                        initial={{ scale: 0.8 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0.8 }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className="text-lg font-bold text-center">Submit Challenge?</h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 text-center">
                            Once submitted, you won't be able to change your answers.
                        </p>
                        <div className="flex justify-center gap-4 mt-4">
                            <button
                                onClick={onCancel}
                                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 active:scale-95 transition-all font-medium text-sm"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={() => {
                                    if (navigator.vibrate) navigator.vibrate(50);
                                    onConfirm();
                                }}
                                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 text-white active:scale-95 transition-all font-medium text-sm shadow-lg shadow-emerald-500/20"
                            >
                                Submit
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}