// src/components/musicplayer/VlcVolumeSlider.tsx

import React, { useCallback, useEffect, useRef, useState } from "react";

export const VlcVolumeSlider = React.memo(function VlcVolumeSlider({
    value,
    onChange,
    onInteract,
}: {
    value: number;
    onChange: (v: number) => void;
    onInteract?: () => void;
}) {
    const trackRef = useRef<HTMLDivElement>(null);
    const draggingRef = useRef(false);
    const [dragging, setDragging] = useState(false);

    const clamp = (n: number) => Math.max(0, Math.min(1, n));

    const setFromClientY = useCallback(
        (clientY: number) => {
            const el = trackRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const ratio = 1 - (clientY - rect.top) / rect.height;
            onChange(clamp(ratio));
        },
        [onChange]
    );

    const onPointerDown = useCallback(
        (e: React.PointerEvent) => {
            e.preventDefault();
            draggingRef.current = true;
            setDragging(true);
            onInteract?.();
            setFromClientY(e.clientY);
        },
        [onInteract, setFromClientY]
    );

    // Attach window listeners while dragging so the gesture keeps working
    // even if the finger leaves the slider or the browser doesn't support
    // pointer capture reliably.
    useEffect(() => {
        if (!dragging) return;

        const onMove = (e: PointerEvent) => {
            if (!draggingRef.current) return;
            setFromClientY(e.clientY);
        };
        const onUp = () => {
            draggingRef.current = false;
            setDragging(false);
        };
        const onCancel = () => {
            draggingRef.current = false;
            setDragging(false);
        };

        window.addEventListener("pointermove", onMove, { passive: false });
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);

        return () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onCancel);
        };
    }, [dragging, setFromClientY]);

    const onKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === "ArrowUp" || e.key === "ArrowRight") {
                e.preventDefault();
                onChange(clamp(value + 0.05));
                onInteract?.();
            } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
                e.preventDefault();
                onChange(clamp(value - 0.05));
                onInteract?.();
            }
        },
        [value, onChange, onInteract]
    );

    const pct = Math.round(value * 100);

    return (
        <div
            ref={trackRef}
            role="slider"
            aria-label="Volume"
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            tabIndex={0}
            onPointerDown={onPointerDown}
            onKeyDown={onKeyDown}
            className="relative w-2.5 h-32 rounded-full cursor-pointer select-none bg-gradient-to-b from-slate-300 to-slate-200 dark:from-gh-border dark:to-gh-hover touch-none outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
            <div
                className="absolute bottom-0 left-0 right-0 rounded-full bg-gradient-to-t from-blue-600 via-blue-500 to-blue-400"
                style={{ height: `${value * 100}%` }}
            />
            {[25, 50, 75].map((t) => (
                <span
                    key={t}
                    className="absolute left-1/2 -translate-x-1/2 h-px w-1.5 bg-black/20 dark:bg-white/20"
                    style={{ bottom: `${t}%` }}
                />
            ))}
            <div
                className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white ring-2 ring-blue-600 transition-transform"
                style={{ bottom: `${value * 100}%`, transform: "translate(-50%, 50%)" }}
            />
        </div>
    );
});