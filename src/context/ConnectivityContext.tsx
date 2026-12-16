
import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    useCallback,
    type ReactNode,
} from "react";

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

const PING_URL = "/favicon.ico";

const PING_TIMEOUT_MS = 5000;
const RETRY_DELAY_MS = 1000;
const FAILURES_BEFORE_OFFLINE = 2;

const POLL_ONLINE_MS = 60_000;
const POLL_OFFLINE_MS = 30_000;
const RECOVERY_FLASH_MS = 3000;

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
        if (
            typeof navigator !== "undefined" &&
            navigator.onLine === false
        ) {
            return Promise.resolve(false);
        }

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
                const response = await fetch(
                    `${PING_URL}?connectivity=${Date.now()}`,
                    {
                        method: "HEAD",
                        cache: "no-store",
                        credentials: "same-origin",
                        signal: controller.signal,
                    }
                );

                return response.ok;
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
    // POLLING AND BROWSER EVENTS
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

                const ok = await ping();

                if (disposed || !mountedRef.current) return;

                applyPingResult(ok);
                scheduleNext();
            }, delay);
        };

        const onOnline = () => {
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

        const onOffline = () => {
            failCountRef.current = FAILURES_BEFORE_OFFLINE;
            apply(false);
            scheduleNext();
        };

        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);

        // Initial verification.
        void (async () => {
            let ok = await ping();

            // One short retry, not multiple URL fallbacks.
            if (!ok && navigator.onLine) {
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
                failCountRef.current = FAILURES_BEFORE_OFFLINE;
                apply(false);
            }

            scheduleNext();
        })();

        return () => {
            disposed = true;
            mountedRef.current = false;

            window.removeEventListener("online", onOnline);
            window.removeEventListener("offline", onOffline);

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
