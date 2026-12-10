// src/components/MedraeQuizzes/FloatingContributeButton.tsx

"use client";

import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";

interface Props {
    /**
     * Optional offset override. Default sits the green FAB ABOVE the blue
     * FloatingCategoryButton (which is at calc(6rem + safe-area)).
     * Accepts a number (px) or a CSS string like "calc(...)".
     */
    bottomOffset?: number | string;
}

export function FloatingContributeButton({
    bottomOffset = "calc(10.5rem + env(safe-area-inset-bottom, 0px))",
}: Props) {
    const navigate = useNavigate();

    const handleTap = () => {
        playSound("tap");
        haptic(15);
        navigate("/contribute");
    };

    return (
        <motion.button
            /* entrance */
            initial={{ scale: 0, opacity: 0 }}
            animate={{
                scale: 1,
                opacity: 1,
                /* idle breathing — very subtle, water-balloon alive */
                transition: {
                    scale: {
                        type: "spring",
                        stiffness: 260,
                        damping: 20,
                    },
                    opacity: { duration: 0.2 },
                },
            }}
            /* press = squish, release = bounce back past 1 */
            whileTap={{
                scale: 0.85,
                y: 2,
                transition: {
                    type: "spring",
                    stiffness: 500,
                    damping: 18,
                    mass: 0.6,
                },
            }}
            onPointerDown={(e) => {
                if (e.pointerType !== "mouse") haptic(20);
            }}
            onClick={handleTap}
            aria-label="Contribute a quiz"
            className="fixed right-4 z-40
                       h-14 w-14 rounded-full
                       bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800
                       text-white shadow-lg shadow-emerald-600/30
                       flex items-center justify-center
                       touch-manipulation
                       select-none"
            style={{
                bottom: bottomOffset,
                touchAction: "manipulation",
                WebkitTapHighlightColor: "transparent",
            }}
        >
            {/* Halo — pulses out on press like a squeezed balloon */}
            <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full bg-emerald-400/50 pointer-events-none"
                initial={{ scale: 0.6, opacity: 0 }}
                whileTap={{ scale: 1.6, opacity: 0.45 }}
                transition={{
                    type: "spring",
                    stiffness: 300,
                    damping: 22,
                }}
            />

            {/* Icon */}
            <Plus className="relative w-6 h-6" strokeWidth={2.8} />
        </motion.button>
    );
}