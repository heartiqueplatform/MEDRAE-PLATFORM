import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    useCallback,
    type ReactNode,
} from "react";
import { Capacitor } from "@capacitor/core";
import { Network } from "@capacitor/network";
import { registerNetworkCallbacks } from "@/lib/supabaseClient";

type ConnState = "online" | "offline" | "checking";

interface ConnectivityValue {
    isOnline: boolean;
    state: ConnState;
    justRecovered: boolean;
    recheck: () => Promise<boolean>;
}

const ConnectivityContext = createContext<ConnectivityValue | undefined>(undefined);

// ─── Tuning (tuned for slow networks: 3G / weak LTE) ───
const PING_TIMEOUT_MS = 15_000;       // was 10s — too aggressive on cold start
const FAILURES_BEFORE_OFFLINE = 3;    // 3 failed probes in a window
const FAILURE_WINDOW_MS = 25_000;     // window that resets the counter
const POLL_ONLINE_MS = 90_000;        // was 60s — less churn
const POLL_OFFLINE_MS = 30_000;       // unchanged
const RECOVERY_FLASH_MS = 3000;
const DEBOUNCE_OFFLINE_MS = 600;      // wait after 3rd failure before flipping
const IS_NATIVE = Capacitor.isNativePlatform();

export function ConnectivityProvider({ children }: { children: ReactNode }) {
    // Optimistic start: only start offline if the OS definitely says so on native.
    // On web, navigator.onLine is unreliable — never trust it to start offline.
    const [isOnline, setIsOnline] = useState<boolean>(() => {
        if (typeof navigator === "undefined") return true;
        if (IS_NATIVE) return true; // native will correct via Network.getStatus()
        return navigator.onLine !== false;
    });

    const [state, setState] = useState<ConnState>(() =>
        typeof navigator === "undefined" || navigator.onLine !== false
            ? "online"
            : "checking"
    );

    const [justRecovered, setJustRecovered] = useState(false);

    const pollTimer = useRef<number | null>(null);
    const recoveryTimer = useRef<number | null>(null);
    const debounceTimer = useRef<number | null>(null);
    const mountedRef = useRef(false);
    const onlineRef = useRef(isOnline);
    const failCountRef = useRef(0);
    const firstFailureAtRef = useRef<number | null>(null);
    const pingInFlightRef = useRef<Promise<boolean> | null>(null);

    const clearDebounce = () => {
        if (debounceTimer.current !== null) {
            window.clearTimeout(debounceTimer.current);
            debounceTimer.current = null;
        }
    };

    // ── Probe: ask Supabase itself, not gstatic ──
    const ping = useCallback((): Promise<boolean> => {
        if (pingInFlightRef.current) return pingInFlightRef.current;

        const request = (async (): Promise<boolean> => {
            const controller = new AbortController();
            const timeout = window.setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
            try {
                const url = import.meta.env.VITE_SUPABASE_URL;
                const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
                if (!url || !key) return true; // misconfig → don't claim offline
                // Lightweight HEAD to Supabase REST root with auth — 1 small request
                const res = await fetch(`${url}/rest/v1/`, {
                    method: "HEAD",
                    cache: "no-store",
                    headers: { apikey: key },
                    signal: controller.signal,
                });
                // Any HTTP response (even 401) means the network path works.
                return res.status > 0;
            } catch {
                return false;
            } finally {
                window.clearTimeout(timeout);
            }
        })();

        pingInFlightRef.current = request;
        void request.finally(() => {
            if (pingInFlightRef.current === request) pingInFlightRef.current = null;
        });
        return request;
    }, []);

    const apply = useCallback((next: boolean) => {
        if (!mountedRef.current) return;
        const previous = onlineRef.current;
        onlineRef.current = next;
        setIsOnline(next);
        setState(next ? "online" : "offline");

        if (!previous && next) {
            setJustRecovered(true);
            if (recoveryTimer.current !== null) window.clearTimeout(recoveryTimer.current);
            recoveryTimer.current = window.setTimeout(() => {
                if (mountedRef.current) setJustRecovered(false);
            }, RECOVERY_FLASH_MS);
        }
        if (!next) setJustRecovered(false);
    }, []);

    // Record a failure. Only flips offline after N failures inside the window,
    // and only after a short debounce so a success racing in can cancel it.
    const recordFailure = useCallback(() => {
        const now = Date.now();
        if (
            firstFailureAtRef.current === null ||
            now - firstFailureAtRef.current > FAILURE_WINDOW_MS
        ) {
            firstFailureAtRef.current = now;
            failCountRef.current = 0;
        }
        failCountRef.current += 1;

        if (failCountRef.current >= FAILURES_BEFORE_OFFLINE) {
            clearDebounce();
            debounceTimer.current = window.setTimeout(() => {
                if (!mountedRef.current) return;
                // Re-check: a success may have flipped us back to online.
                if (!onlineRef.current) return;
                apply(false);
            }, DEBOUNCE_OFFLINE_MS);
        }
    }, [apply]);

    const recordSuccess = useCallback(() => {
        clearDebounce();
        failCountRef.current = 0;
        firstFailureAtRef.current = null;
        if (!onlineRef.current) apply(true);
    }, [apply]);

    const applyPingResult = useCallback(
        (ok: boolean) => {
            if (ok) recordSuccess();
            else recordFailure();
        },
        [recordSuccess, recordFailure]
    );

    const recheck = useCallback(async (): Promise<boolean> => {
        if (!mountedRef.current) return false;
        setState("checking");
        const ok = await ping();
        if (!mountedRef.current) return false;
        applyPingResult(ok);
        return ok;
    }, [ping, applyPingResult]);

    // ── supabaseClient callbacks ──
    // onFailure: one failed request is NOT offline. Count it, gate at 3.
    // onSuccess: definitely online.
    useEffect(() => {
        registerNetworkCallbacks({
            onFailure: () => {
                if (!mountedRef.current) return;
                recordFailure();
            },
            onSuccess: () => {
                if (!mountedRef.current) return;
                recordSuccess();
            },
        });
    }, [recordFailure, recordSuccess]);

    useEffect(() => {
        mountedRef.current = true;
        let disposed = false;

        const clearPoll = () => {
            if (pollTimer.current !== null) {
                window.clearTimeout(pollTimer.current);
                pollTimer.current = null;
            }
        };

        const scheduleNext = () => {
            clearPoll();
            if (disposed || !mountedRef.current) return;
            const delay = onlineRef.current ? POLL_ONLINE_MS : POLL_OFFLINE_MS;
            pollTimer.current = window.setTimeout(async () => {
                if (disposed || !mountedRef.current) return;
                if (!onlineRef.current) setState("checking");
                const ok = await ping();
                if (disposed || !mountedRef.current) return;
                applyPingResult(ok);
                scheduleNext();
            }, delay);
        };

        const handleRadioUp = () => {
            // Radio up: reset gate immediately and re-probe.
            failCountRef.current = 0;
            firstFailureAtRef.current = null;
            void (async () => {
                const ok = await ping();
                if (disposed || !mountedRef.current) return;
                applyPingResult(ok);
                scheduleNext();
            })();
        };

        const handleRadioDown = () => {
            if (IS_NATIVE) {
                // On native, Network plugin says radio is down — trust it.
                // Two failures, then flip on the debounce.
                recordFailure();
                recordFailure();
                recordFailure();
                scheduleNext();
            } else {
                // On web, navigator offline event is unreliable. Probe.
                void (async () => {
                    const ok = await ping();
                    if (disposed || !mountedRef.current) return;
                    applyPingResult(ok);
                    scheduleNext();
                })();
            }
        };

        // Native-first path
        let removeNativeListener: (() => void) | null = null;
        if (IS_NATIVE) {
            void Network.addListener("networkStatusChange", (status) => {
                if (disposed || !mountedRef.current) return;
                if (status.connected) handleRadioUp();
                else handleRadioDown();
            }).then((handle) => {
                if (disposed || !mountedRef.current) {
                    void handle.remove();
                    return;
                }
                removeNativeListener = () => void handle.remove();
            });
        }

        const onOnline = () => handleRadioUp();
        const onOffline = () => handleRadioDown();
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);

        // ── Cold start ──
        // Native: Network.getStatus() is authoritative. If it says connected,
        // start online immediately and don't block.
        // Web: don't ping on cold start. Start optimistic online.
        void (async () => {
            if (IS_NATIVE) {
                try {
                    const status = await Network.getStatus();
                    if (disposed || !mountedRef.current) return;
                    if (status.connected) {
                        // Trust it. Confirm in background, no state flip.
                        recordSuccess();
                        scheduleNext();
                        return;
                    }
                } catch { /* fall through to web path */ }
            }
            // Web / fallback: just schedule the next poll. Stay optimistic online.
            scheduleNext();
        })();

        return () => {
            disposed = true;
            mountedRef.current = false;
            window.removeEventListener("online", onOnline);
            window.removeEventListener("offline", onOffline);
            if (removeNativeListener) {
                removeNativeListener();
                removeNativeListener = null;
            }
            clearPoll();
            clearDebounce();
            if (recoveryTimer.current !== null) {
                window.clearTimeout(recoveryTimer.current);
                recoveryTimer.current = null;
            }
        };
    }, [ping, apply, applyPingResult, recordFailure, recordSuccess]);

    return (
        <ConnectivityContext.Provider
            value={{ isOnline, state, justRecovered, recheck }}
        >
            {children}
        </ConnectivityContext.Provider>
    );
}

export function useConnectivity(): ConnectivityValue {
    const ctx = useContext(ConnectivityContext);
    if (!ctx) {
        return {
            isOnline: true,
            state: "online",
            justRecovered: false,
            recheck: async () => true,
        };
    }
    return ctx;
}