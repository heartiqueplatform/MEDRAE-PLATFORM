// src/components/MedraeQuizzes/FloatingContributeButton.tsx

import { memo, useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import {
    getCategoryMenuOpen,
    subscribeCategoryMenu,
} from "@/lib/medraeQuizzes/fabMenuStore";

interface Props {
    bottomOffset?: number | string;
}

export const FloatingContributeButton = memo(function FloatingContributeButton({
    bottomOffset = "calc(10.5rem + env(safe-area-inset-bottom, 0px))",
}: Props) {
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState<boolean>(getCategoryMenuOpen);

    useEffect(() => {
        const unsub = subscribeCategoryMenu(() => {
            setMenuOpen(getCategoryMenuOpen());
        });
        setMenuOpen(getCategoryMenuOpen());
        return unsub;
    }, []);

    const handleTap = useCallback(() => {
        try {
            playSound("tap");
        } catch {
            /* audio blocked — ignore */
        }
        navigate("/contribute");
    }, [navigate]);

    return (
        <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={
                menuOpen
                    ? { scale: 0, opacity: 0 }
                    : {
                        scale: 1,
                        opacity: 1,
                        transition: {
                            scale: { type: "spring", stiffness: 260, damping: 20 },
                            opacity: { duration: 0.2 },
                        },
                    }
            }
            whileTap={
                menuOpen
                    ? undefined
                    : {
                        scale: 0.85,
                        y: 2,
                        transition: {
                            type: "spring",
                            stiffness: 500,
                            damping: 18,
                            mass: 0.6,
                        },
                    }
            }
            onPointerDown={(e) => {
                if (menuOpen) return;
                if (e.pointerType !== "mouse") {
                    try { haptic(20); } catch { /* ignore */ }
                }
            }}
            onClick={handleTap}
            aria-label="Contribute a quiz"
            aria-hidden={menuOpen}
            tabIndex={menuOpen ? -1 : 0}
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
                pointerEvents: menuOpen ? "none" : "auto",
            }}
        >
            <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full bg-emerald-400/50 pointer-events-none"
                initial={{ scale: 0.6, opacity: 0 }}
                whileTap={{ scale: 1.6, opacity: 0.45 }}
                transition={{ type: "spring", stiffness: 300, damping: 22 }}
            />

            <Plus className="relative w-6 h-6" strokeWidth={2.8} />
        </motion.button>
    );
});