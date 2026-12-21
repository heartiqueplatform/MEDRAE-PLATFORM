// Thin adapter over existing connectivity — keeps the modal's current behavior
// until the connectivity pass replaces this with useConnectivity().
import { useEffect, useState } from "react";

let _onlineCache: { value: boolean; ts: number } | null = null;
const ONLINE_CACHE_MS = 3000;

export const quickOnlineCheck = (): boolean => {
    if (typeof navigator === "undefined") return true;
    return navigator.onLine !== false;
};

export const realReachabilityCheck = async (timeoutMs = 1500): Promise<boolean> => {
    if (!quickOnlineCheck()) return false;
    if (_onlineCache && Date.now() - _onlineCache.ts < ONLINE_CACHE_MS) {
        return _onlineCache.value;
    }
    if (typeof fetch !== "function") return true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        await fetch("https://www.gstatic.com/generate_204", {
            method: "GET",
            cache: "no-store",
            mode: "no-cors",
            signal: controller.signal,
        });
        clearTimeout(timer);
        _onlineCache = { value: true, ts: Date.now() };
        return true;
    } catch {
        clearTimeout(timer);
        _onlineCache = { value: false, ts: Date.now() };
        return false;
    }
};

export const invalidateOnlineCache = () => { _onlineCache = null; };

export const useOnlineStatus = () => {
    const [isOnline, setIsOnline] = useState<boolean>(() => quickOnlineCheck());
    useEffect(() => {
        let cancelled = false;
        const handleOnline = async () => {
            invalidateOnlineCache();
            const real = await realReachabilityCheck(1500);
            if (!cancelled) setIsOnline(real);
        };
        const handleOffline = () => {
            invalidateOnlineCache();
            if (!cancelled) setIsOnline(false);
        };
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        realReachabilityCheck(1500).then((real) => {
            if (!cancelled) setIsOnline(real);
        });
        return () => {
            cancelled = true;
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, []);
    return isOnline;
};