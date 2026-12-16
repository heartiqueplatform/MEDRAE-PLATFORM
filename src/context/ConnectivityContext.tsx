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

// ============================================================
// TYPES
// ============================================================

type ConnState = "online" | "offline" | "checking";

interface ConnectivityValue {
    isOnline: boolean;
    state: ConnState;
    justRecovered: boolean;
    recheck: () => Promise<boolean>;
}

const ConnectivityContext = createContext<ConnectivityValue | undefined>(
    undefined
);

// ============================================================
// CONFIGURATION
// ============================================================

const PING_URL = "https://connectivitycheck.gstatic.com/generate_204";

const PING_TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 1_500;
const FAILURES_BEFORE_OFFLINE = 3;

const POLL_ONLINE_MS = 60_000;
const POLL_OFFLINE_MS = 30_000;
const RECOVERY_FLASH_MS = 3000;

// On native (APK), the native Network plugin tells us the radio state
// instantly. On web, we fall back to browser events + polling.
const IS_NATIVE = Capacitor.isNativePlatform();

// ============================================================
// PROVIDER
// ============================================================

export function ConnectivityProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [isOnline, setIsOnline] = useState<boolean>(() =>
        typeof navigator === "undefined" ? true : navigator.onLine
    );

    const [state, setState] = useState<ConnState>(() =>
        typeof navigator === "undefined" || navigator.onLine
            ? "online"
            : "checking"
    );

    const [justRecovered, setJustRecovered] = useState(false);

    const pollTimer = useRef<number | null>(null);
    const recoveryTimer = useRef<number | null>(null);

    const mountedRef = useRef(false);
    const onlineRef = useRef(isOnline);
    const failCountRef = useRef(0);

    const pingInFlightRef = useRef<Promise<boolean> | null>(null);

    // ========================================================
    // SINGLE SMALL SAME-ORIGIN CHECK
    // ========================================================

    const ping = useCallback((): Promise<boolean> => {
        // Reuse an existing check instead of starting another.
        if (pingInFlightRef.current) {
            return pingInFlightRef.current;
        }

        const request = (async (): Promise<boolean> => {
            const controller = new AbortController();

            const timeout = window.setTimeout(
                () => controller.abort(),
                PING_TIMEOUT_MS
            );

            try {
                await fetch(
                    `${PING_URL}?connectivity=${Date.now()}`,
                    {
                        method: "GET",
                        mode: "no-cors",
                        cache: "no-store",
                        credentials: "omit",
                        signal: controller.signal,
                    }
                );

                // A successful opaque response also confirms network reachability.
                return true;
            } catch {
                return false;
            } finally {
                window.clearTimeout(timeout);
            }
        })();

        pingInFlightRef.current = request;

        void request.finally(() => {
            if (pingInFlightRef.current === request) {
                pingInFlightRef.current = null;
            }
        });

        return request;
    }, []);

    // ========================================================
    // APPLY CONNECTIVITY STATE
    // ========================================================

    const apply = useCallback((next: boolean) => {
        if (!mountedRef.current) return;

        const previous = onlineRef.current;

        onlineRef.current = next;
        setIsOnline(next);
        setState(next ? "online" : "offline");

        if (!previous && next) {
            setJustRecovered(true);

            if (recoveryTimer.current !== null) {
                window.clearTimeout(recoveryTimer.current);
            }

            recoveryTimer.current = window.setTimeout(() => {
                if (mountedRef.current) {
                    setJustRecovered(false);
                }
            }, RECOVERY_FLASH_MS);
        }

        if (!next) {
            setJustRecovered(false);
        }
    }, []);

    // ========================================================
    // HANDLE PING RESULT
    // ========================================================

    const applyPingResult = useCallback(
        (ok: boolean) => {
            if (ok) {
                failCountRef.current = 0;
                apply(true);
                return;
            }

            failCountRef.current += 1;

            if (failCountRef.current >= FAILURES_BEFORE_OFFLINE) {
                apply(false);
            }
        },
        [apply]
    );

    // ========================================================
    // MANUAL RECHECK
    // ========================================================

    const recheck = useCallback(async (): Promise<boolean> => {
        if (!mountedRef.current) return false;

        setState("checking");

        const ok = await ping();

        if (!mountedRef.current) return false;

        applyPingResult(ok);

        return ok;
    }, [ping, applyPingResult]);

    // ========================================================
    // POLLING AND NETWORK EVENTS
    // ========================================================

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

            const delay = onlineRef.current
                ? POLL_ONLINE_MS
                : POLL_OFFLINE_MS;

            pollTimer.current = window.setTimeout(async () => {
                if (disposed || !mountedRef.current) return;

                // Show "checking" while we try to recover.
                if (!onlineRef.current) {
                    setState("checking");
                }

                const ok = await ping();

                if (disposed || !mountedRef.current) return;

                applyPingResult(ok);
                scheduleNext();
            }, delay);
        };

        // Called when a native/browser event says "radio is up".
        // We still ping to confirm real internet reachability.
        const handleRadioUp = () => {
            failCountRef.current = 0;

            void (async () => {
                const ok = await ping();

                if (disposed || !mountedRef.current) return;

                if (ok) {
                    failCountRef.current = 0;
                    apply(true);
                } else {
                    failCountRef.current += 1;

                    if (
                        failCountRef.current >= FAILURES_BEFORE_OFFLINE
                    ) {
                        apply(false);
                    }
                }

                scheduleNext();
            })();
        };

        // Called when a native/browser event says "radio is down".
        // On native, this is trustworthy; on web, we verify with a ping.
        const handleRadioDown = () => {
            if (IS_NATIVE) {
                // Native callback is reliable — go offline immediately.
                applyPingResult(false);
                applyPingResult(false);
                applyPingResult(false);
                scheduleNext();
            } else {
                // Web events can be noisy — verify.
                void (async () => {
                    const ok = await ping();

                    if (disposed || !mountedRef.current) return;

                    applyPingResult(ok);
                    scheduleNext();
                })();
            }
        };

        // ----------------------------------------------------
        // Native listener (APK) — instant radio-state changes
        // ----------------------------------------------------
        let removeNativeListener: (() => void) | null = null;

        if (IS_NATIVE) {
            void Network.addListener(
                "networkStatusChange",
                (status) => {
                    if (disposed || !mountedRef.current) return;

                    if (status.connected) {
                        handleRadioUp();
                    } else {
                        handleRadioDown();
                    }
                }
            ).then((handle) => {
                if (disposed || !mountedRef.current) {
                    // Component unmounted before the listener resolved.
                    void handle.remove();
                    return;
                }
                removeNativeListener = () => {
                    void handle.remove();
                };
            });
        }

        // ----------------------------------------------------
        // Browser events (web + safety net on native)
        // ----------------------------------------------------
        const onOnline = () => handleRadioUp();
        const onOffline = () => handleRadioDown();

        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);

        // ----------------------------------------------------
        // Initial verification
        // ----------------------------------------------------
        void (async () => {
            // On native, get the initial radio state first.
            if (IS_NATIVE) {
                try {
                    const status = await Network.getStatus();
                    if (disposed || !mountedRef.current) return;
                    if (!status.connected) {
                        // Radio is down at boot — go offline without waiting.
                        failCountRef.current = FAILURES_BEFORE_OFFLINE;
                        apply(false);
                        scheduleNext();
                        return;
                    }
                } catch {
                    // Fall through to ping below.
                }
            }

            let ok = await ping();

            // Retry once regardless of navigator.onLine.
            if (!ok) {
                await new Promise((resolve) =>
                    window.setTimeout(resolve, RETRY_DELAY_MS)
                );

                if (disposed || !mountedRef.current) return;

                ok = await ping();
            }

            if (disposed || !mountedRef.current) return;

            if (ok) {
                failCountRef.current = 0;
                apply(true);
            } else {
                // Don't hard-fail on startup. Count it and let the poll decide.
                failCountRef.current += 1;

                if (failCountRef.current >= FAILURES_BEFORE_OFFLINE) {
                    apply(false);
                } else {
                    setState("checking");
                }
            }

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

            if (recoveryTimer.current !== null) {
                window.clearTimeout(recoveryTimer.current);
                recoveryTimer.current = null;
            }
        };
    }, [ping, apply, applyPingResult]);

    return (
        <ConnectivityContext.Provider
            value={{
                isOnline,
                state,
                justRecovered,
                recheck,
            }}
        >
            {children}
        </ConnectivityContext.Provider>
    );
}

// ============================================================
// HOOK
// ============================================================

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