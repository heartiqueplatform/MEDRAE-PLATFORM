import { useEffect, useState } from "react";
import { safeGetItem, safeSetItem, todayStr } from "../storage";
import { getWelcomeWindow } from "../utils/medrae";
import type { WelcomeWindow } from "../types";

const keyFor = (d: string, w: WelcomeWindow) => `streak_welcome_shown_${d}_${w}`;

export function useWelcomeCadence(enabled: boolean, testMode: boolean) {
    const [eligible, setEligible] = useState(false);

    useEffect(() => {
        if (!enabled) return;

        const check = () => {
            const now = new Date();
            const win = getWelcomeWindow(now.getHours());
            const key = keyFor(todayStr(), win);
            if (!testMode && safeGetItem(key) === "1") {
                setEligible(false);
                return;
            }
            setEligible(true);
        };

        check();
        const t = setInterval(check, 60_000);
        return () => clearInterval(t);
    }, [enabled, testMode]);

    const markShown = () => {
        const now = new Date();
        const win = getWelcomeWindow(now.getHours());
        safeSetItem(keyFor(todayStr(), win), "1");
        setEligible(false);
    };

    return { eligible, markShown };
}