// src/features/medtube/useEdgeSwipe.ts
// Tiny, dependency-free edge-swipe detector for mobile.
//
// Behaviour:
//   • Put finger within EDGE px of the left edge → drag right → OPEN
//   • If drawer is open and you swipe left anywhere → CLOSE
//   • Fast flicks work even if distance is short
//   • Ignores vertical scrolls (so it never fights the page scroll)
//
import { useEffect, useRef } from "react";

const EDGE = 28;              // px from left edge to start a swipe
const MIN_DISTANCE = 60;      // px finger must travel to count as a swipe
const MAX_DURATION = 500;     // ms — a flick, not a drag
const MIN_VELOCITY = 0.35;    // px/ms — fast flick threshold

export function useEdgeSwipe({
    enabled,
    isOpen,
    onOpen,
    onClose,
}: {
    enabled: boolean;
    isOpen: boolean;
    onOpen: () => void;
    onClose: () => void;
}) {
    const startX = useRef<number | null>(null);
    const startY = useRef<number | null>(null);
    const startT = useRef<number>(0);
    const startedFromEdge = useRef(false);

    useEffect(() => {
        if (!enabled) return;

        const onTouchStart = (e: TouchEvent) => {
            const t = e.touches[0];
            if (!t) return;

            startX.current = t.clientX;
            startY.current = t.clientY;
            startT.current = performance.now();
            // Only allow swipe-open to start from near the left edge.
            startedFromEdge.current = t.clientX <= EDGE;
        };

        const onTouchEnd = (e: TouchEvent) => {
            if (startX.current === null || startY.current === null) return;

            const t = e.changedTouches[0];
            if (!t) return;

            const dx = t.clientX - startX.current;
            const dy = t.clientY - startY.current;
            const dt = performance.now() - startT.current;

            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);

            // Not a horizontal swipe if vertical movement dominates.
            const horizontal = absDx > absDy * 1.4;

            const distanceOk = absDx >= MIN_DISTANCE;
            const velocity = dt > 0 ? absDx / dt : 0;
            const flickOk = velocity >= MIN_VELOCITY && absDx >= 20;
            const fastEnough = dt <= MAX_DURATION || flickOk;

            if (horizontal && (distanceOk || flickOk) && fastEnough) {
                if (!isOpen && dx > 0 && startedFromEdge.current) {
                    if (typeof navigator !== "undefined" && navigator.vibrate) {
                        navigator.vibrate(15);
                    }
                    onOpen();
                } else if (isOpen && dx < 0) {
                    onClose();
                }
            }

            // reset
            startX.current = null;
            startY.current = null;
            startedFromEdge.current = false;
        };

        window.addEventListener("touchstart", onTouchStart, { passive: true });
        window.addEventListener("touchend", onTouchEnd, { passive: true });

        return () => {
            window.removeEventListener("touchstart", onTouchStart);
            window.removeEventListener("touchend", onTouchEnd);
        };
    }, [enabled, isOpen, onOpen, onClose]);
}