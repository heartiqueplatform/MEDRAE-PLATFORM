// src/components/simulation/lottie/LaptopRequiredLottie.tsx
"use client";

import { Lottie } from "lottie-react"; // ✅ named import (v3)
import { useEffect, useRef, useState } from "react";
import animationData from "./laptop-required.json";

interface Props {
    loop?: boolean;
    className?: string;
}

export default function LaptopRequiredLottie({
    loop = true,
    className,
}: Props) {
    const [reducedMotion, setReducedMotion] = useState(false);
    const [visible, setVisible] = useState(true);
    const lottieRef = useRef<any>(null);

    // Respect prefers-reduced-motion
    useEffect(() => {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        setReducedMotion(mq.matches);
        const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        mq.addEventListener?.("change", onChange);
        return () => mq.removeEventListener?.("change", onChange);
    }, []);

    // Pause when tab is hidden
    useEffect(() => {
        const onVis = () => setVisible(!document.hidden);
        document.addEventListener("visibilitychange", onVis);
        return () => document.removeEventListener("visibilitychange", onVis);
    }, []);

    // v3: autoplay defaults to false — explicitly drive it, and freeze on frame 0
    // when reducedMotion is on, so a static first frame is still visible.
    useEffect(() => {
        const inst = lottieRef.current;
        if (!inst) return;

        if (reducedMotion) {
            inst.pause?.();
            inst.goToAndStop?.(0, true);
        } else if (visible) {
            inst.play?.();
        } else {
            inst.pause?.();
        }
    }, [reducedMotion, visible]);

    return (
        <div className={`pointer-events-none w-full h-full ${className ?? ""}`}>
            <Lottie
                lottieRef={lottieRef}
                src={animationData}          // ✅ v3 prop (was animationData)
                loop={loop && !reducedMotion}
                autoplay={!reducedMotion}    // ✅ explicitly set — v3 defaults to false
                style={{ width: "100%", height: "100%" }}
            />
        </div>
    );
}