// src/components/DeferredMount.tsx
import { useEffect, useRef, useState } from "react";

export function DeferredMount({
    children,
    fallback = null,
    rootMargin = "400px",
    priority = false,
}: {
    children: React.ReactNode;
    fallback?: React.ReactNode;
    rootMargin?: string;
    priority?: boolean;
}) {
    const ref = useRef<HTMLDivElement>(null);
    // Single state — visible implies mounted, no unmount path.
    const [shown, setShown] = useState(priority);

    useEffect(() => {
        if (shown) return;
        const el = ref.current;
        if (!el) return;
        // IntersectionObserver may not exist in very old WebViews
        if (typeof IntersectionObserver === "undefined") {
            setShown(true);
            return;
        }
        const io = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setShown(true);
                    io.disconnect();
                }
            },
            { rootMargin }
        );
        io.observe(el);
        return () => io.disconnect();
    }, [rootMargin, shown]);

    return <div ref={ref}>{shown ? children : fallback}</div>;
}