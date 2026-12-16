// src/components/simulation/hooks/useExamTimer.ts
import { useEffect, useRef, useState } from "react";
import { timerKey } from "../constants";

export function useExamTimer(
    paperId: string | null,
    totalDuration: number,
    onExpire: () => void
) {
    const [timeLeft, setTimeLeft] = useState(totalDuration);
    const onExpireRef = useRef(onExpire);

    useEffect(() => {
        onExpireRef.current = onExpire;
    }, [onExpire]);

    useEffect(() => {
        if (!paperId || totalDuration === 0) return;

        let saved = totalDuration;
        try {
            const raw = localStorage.getItem(timerKey(paperId));
            if (raw) {
                const parsed = parseInt(raw, 10);
                if (Number.isFinite(parsed) && parsed >= 0) saved = parsed;
            }
        } catch {
            /* ignore */
        }
        setTimeLeft(saved);

        const interval = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(interval);
                    onExpireRef.current();
                    return 0;
                }
                const next = prev - 1;
                try {
                    localStorage.setItem(timerKey(paperId), String(next));
                } catch {
                    /* ignore */
                }
                return next;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [paperId, totalDuration]);

    return timeLeft;
}

export function formatTime(s: number): string {
    const h = Math.floor(s / 3600).toString().padStart(2, "0");
    const m = Math.floor((s % 3600) / 60).toString().padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return `${h}:${m}:${sec}`;
}