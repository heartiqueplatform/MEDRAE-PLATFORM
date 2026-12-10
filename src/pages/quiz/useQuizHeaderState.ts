// src/pages/quiz/useQuizHeaderState.ts

"use client";

import { useEffect, useState } from "react";

export interface HeaderState {
    isMuted: boolean;
    toggleMute: () => void;
    isDarkMode: boolean;
    showScrollTop: boolean;
}

/**
 * Encapsulates the tiny header-related state that would otherwise
 * clutter QuizPage.tsx:
 *   • audio mute preference (persisted to localStorage)
 *   • dark-mode detection (via document class mutation observer)
 *   • "scroll-to-top" button visibility (based on <main> scroll position)
 */
export function useQuizHeaderState(): HeaderState {
    const [isMuted, setIsMuted] = useState(
        typeof window !== "undefined"
            ? localStorage.getItem("quizMuted") === "true"
            : false
    );
    const [isDarkMode, setIsDarkMode] = useState(false);
    const [showScrollTop, setShowScrollTop] = useState(false);

    const toggleMute = () => {
        setIsMuted((prev) => {
            const next = !prev;
            try { localStorage.setItem("quizMuted", String(next)); } catch { /* ignore */ }
            return next;
        });
    };

    // Dark-mode observer
    useEffect(() => {
        const update = () =>
            setIsDarkMode(document.documentElement.classList.contains("dark"));
        update();
        const obs = new MutationObserver(update);
        obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        return () => obs.disconnect();
    }, []);

    // Scroll-position observer
    useEffect(() => {
        const main = document.querySelector("main");
        if (!main) return;
        const onScroll = () => setShowScrollTop(main.scrollTop > 300);
        main.addEventListener("scroll", onScroll, { passive: true });
        return () => main.removeEventListener("scroll", onScroll);
    }, []);

    return { isMuted, toggleMute, isDarkMode, showScrollTop };
}