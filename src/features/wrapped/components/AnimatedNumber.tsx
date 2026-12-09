import { useEffect, useRef, useState } from 'react';

interface Props {
    end: number;
    durationMs?: number;
}

export function AnimatedNumber({ end, durationMs = 1400 }: Props) {
    const [value, setValue] = useState(0);
    const rafRef = useRef<number>(0);
    const startRef = useRef<number | null>(null);
    const lastTickRef = useRef<number>(0);

    const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    useEffect(() => {
        if (prefersReducedMotion) {
            setValue(end);
            return;
        }
        startRef.current = null;
        lastTickRef.current = 0;

        const animate = (ts: number) => {
            if (startRef.current === null) startRef.current = ts;
            const elapsed = ts - startRef.current;
            const progress = Math.min(elapsed / durationMs, 1);
            const eased = 1 - Math.pow(1 - progress, 3);

            // Throttle to ~30fps
            if (ts - lastTickRef.current >= 33) {
                setValue(Math.round(end * eased));
                lastTickRef.current = ts;
            }

            if (progress < 1) {
                rafRef.current = requestAnimationFrame(animate);
            } else {
                setValue(end);
            }
        };

        rafRef.current = requestAnimationFrame(animate);
        return () => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
    }, [end, durationMs, prefersReducedMotion]);

    return <>{value.toLocaleString()}</>;
}