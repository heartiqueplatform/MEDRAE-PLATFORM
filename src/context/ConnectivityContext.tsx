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
// 🆕 NEW IMPORT
import { registerNetworkCallbacks } from "@/lib/supabaseClient";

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

const PING_URL = "https://connectivitycheck.gstatic.com/generate_204";
const PING_TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 1_500;
const FAILURES_BEFORE_OFFLINE = 3;
const POLL_ONLINE_MS = 60_000;
const POLL_OFFLINE_MS = 30_000;
const RECOVERY_FLASH_MS = 3000;
const IS_NATIVE = Capacitor.isNativePlatform();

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

    const ping = useCallback((): Promise<boolean> => {
        if (pingInFlightRef.current) return pingInFlightRef.current;

        const request = (async (): Promise<boolean> => {
            const controller = new AbortController();
            const timeout = window.setTimeout(
                () => controller.abort(),
                PING_TIMEOUT_MS
            );

            try {
                await fetch(`${PING_URL}?connectivity=${Date.now()}`, {
                    method: "GET",
                    mode: "no-cors",
                    cache: "no-store",
                    credentials: "omit",
                    signal: controller.signal,
                });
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
                if (mountedRef.current) setJustRecovered(false);
            }, RECOVERY_FLASH_MS);
        }

        if (!next) setJustRecovered(false);
    }, []);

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

    const recheck = useCallback(async (): Promise<boolean> => {
        if (!mountedRef.current) return false;
        setState("checking");
        const ok = await ping();
        if (!mountedRef.current) return false;
        applyPingResult(ok);
        return ok;
    }, [ping, applyPingResult]);

    // 🆕 NEW EFFECT — tell supabaseClient how to flip our state
    useEffect(() => {
        registerNetworkCallbacks({
            onFailure: () => {
                // Immediate offline when a request actually fails.
                // (ping-based logic stays as the recovery path.)
                if (!mountedRef.current) return;
                failCountRef.current = FAILURES_BEFORE_OFFLINE;
                apply(false);
            },
            onSuccess: () => {
                // A request succeeded → definitely online.
                if (!mountedRef.current) return;
                failCountRef.current = 0;
                if (!onlineRef.current) apply(true);
            },
        });
    }, [apply]);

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
            failCountRef.current = 0;
            void (async () => {
                const ok = await ping();
                if (disposed || !mountedRef.current) return;
                if (ok) {
                    failCountRef.current = 0;
                    apply(true);
                } else {
                    failCountRef.current += 1;
                    if (failCountRef.current >= FAILURES_BEFORE_OFFLINE) apply(false);
                }
                scheduleNext();
            })();
        };

        const handleRadioDown = () => {
            if (IS_NATIVE) {
                applyPingResult(false);
                applyPingResult(false);
                applyPingResult(false);
                scheduleNext();
            } else {
                void (async () => {
                    const ok = await ping();
                    if (disposed || !mountedRef.current) return;
                    applyPingResult(ok);
                    scheduleNext();
                })();
            }
        };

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
                removeNativeListener = () => {
                    void handle.remove();
                };
            });
        }

        const onOnline = () => handleRadioUp();
        const onOffline = () => handleRadioDown();
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);

        void (async () => {
            if (IS_NATIVE) {
                try {
                    const status = await Network.getStatus();
                    if (disposed || !mountedRef.current) return;
                    if (!status.connected) {
                        failCountRef.current = FAILURES_BEFORE_OFFLINE;
                        apply(false);
                        scheduleNext();
                        return;
                    }
                } catch { /* fall through */ }
            }

            let ok = await ping();
            if (!ok) {
                await new Promise((resolve) => window.setTimeout(resolve, RETRY_DELAY_MS));
                if (disposed || !mountedRef.current) return;
                ok = await ping();
            }
            if (disposed || !mountedRef.current) return;
            if (ok) {
                failCountRef.current = 0;
                apply(true);
            } else {
                failCountRef.current += 1;
                if (failCountRef.current >= FAILURES_BEFORE_OFFLINE) apply(false);
                else setState("checking");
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