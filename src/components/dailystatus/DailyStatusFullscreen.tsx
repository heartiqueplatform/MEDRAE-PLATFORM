// src/components/dailystatus/DailyStatusFullscreen.tsx
"use client";

import { AnimatePresence, motion } from "framer-motion";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function DailyStatusFullscreen({
    fullscreenImage,
    onClose,
}: {
    fullscreenImage: string | null;
    onClose: () => void;
}) {
    if (typeof document === "undefined") return null;

    return createPortal(
        <AnimatePresence>
            {fullscreenImage && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[2147483647] bg-black flex items-center justify-center"
                    onClick={onClose}
                >
                    <img
                        src={fullscreenImage}
                        className="max-w-full max-h-full object-contain"
                        alt="fullscreen"
                        onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                    />
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onClose();
                        }}
                        className="absolute top-6 right-6 z-[2147483647] text-white p-2 hover:bg-white/10 rounded-full"
                        aria-label="Close fullscreen image"
                    >
                        <X className="w-8 h-8" />
                    </button>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
}