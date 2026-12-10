import { Suspense, memo, useEffect, useState } from "react";
import { Lottie } from "lottie-react";
import successAnimation from "@/assets/lottie/Success.json";

const SuccessLottie = memo(function SuccessLottie({
    className,
    loop = false,
}: SuccessLottieProps) {
    const [reducedMotion, setReducedMotion] = useState(false);
    const [visible, setVisible] = useState(true);

    useEffect(() => {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        setReducedMotion(mq.matches);
        const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
        mq.addEventListener?.("change", onChange);
        return () => mq.removeEventListener?.("change", onChange);
    }, []);

    useEffect(() => {
        const onVis = () => setVisible(!document.hidden);
        document.addEventListener("visibilitychange", onVis);
        return () => document.removeEventListener("visibilitychange", onVis);
    }, []);

    return (
        <div className={`pointer-events-none w-full h-full ${className ?? ""}`}>
            <Suspense fallback={null}>
                <Lottie
                    src={successAnimation}
                    loop={loop && !reducedMotion && visible}
                    autoplay={!reducedMotion}
                    style={{ width: "100%", height: "100%" }}
                    rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
                />
            </Suspense>
        </div>
    );
});

export default SuccessLottie;