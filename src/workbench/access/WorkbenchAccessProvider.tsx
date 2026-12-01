// src/workbench/access/WorkbenchAccessProvider.tsx
// ─────────────────────────────────────────────────────────────
// THE ONLY premium integration point.
//
// IMPORTANT — the Workbench is usable by EVERYONE. This provider
// does NOT gate entry. It only answers one question:
//
//     "Is CLOUD BACKUP / CROSS-DEVICE SYNC allowed for this user?"
//
// Free users get { kind: "free" } and can do everything locally
// (tasks, shifts, exports, PDFs). The only thing they cannot do is
// push to Supabase and pull on another device. That is the upsell.
//
// Wiring (Phase 6): only the two calls below need to be adapted
// if your existing helpers change shape. Do not add new tables.
// ─────────────────────────────────────────────────────────────
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import { getCachedPremium, resolveSubscription } from "@/lib/subscription";

const LAST_VERIFIED_KEY = (uid: string) => `medrae_wb_last_verified_${uid}`;

type BackupAccessState =
    | { kind: "loading" }
    | { kind: "premium"; source: "online" | "cached" }
    | { kind: "free" }
    | { kind: "signed_out" };

type Ctx = {
    state: BackupAccessState;
    /** true only when cloud backup should be offered */
    canBackup: boolean;
    refresh: () => Promise<void>;
};

const WorkbenchAccessContext = createContext<Ctx>({
    state: { kind: "loading" },
    canBackup: false,
    refresh: async () => { },
});

export function WorkbenchAccessProvider({ children }: { children: ReactNode }) {
    const { user, loading: authLoading } = useAuth();
    const { online } = useConnectivity();
    const [state, setState] = useState<BackupAccessState>({ kind: "loading" });
    const busyRef = useRef(false);

    const decide = useCallback(async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        try {
            if (authLoading) {
                setState({ kind: "loading" });
                return;
            }
            if (!user?.id) {
                setState({ kind: "signed_out" });
                return;
            }

            // INTEGRATION POINT #1 (offline / instant)
            const cached = getCachedPremium(user.id);

            if (!online) {
                // Offline: trust the last cached premium flag.
                // Local usage is never blocked. This only decides whether
                // we *offer* the "Back up now" button as active or upsell.
                if (cached === true) setState({ kind: "premium", source: "cached" });
                else setState({ kind: "free" });
                return;
            }

            try {
                // INTEGRATION POINT #2 (online refresh)
                const snap = await resolveSubscription(user.id);
                if (snap.isPremium) {
                    localStorage.setItem(LAST_VERIFIED_KEY(user.id), String(Date.now()));
                    setState({ kind: "premium", source: "online" });
                } else {
                    setState({ kind: "free" });
                }
            } catch {
                // Network hiccup while online → fall back to cache.
                if (cached === true) setState({ kind: "premium", source: "cached" });
                else setState({ kind: "free" });
            }
        } finally {
            busyRef.current = false;
        }
    }, [user?.id, authLoading, online]);

    useEffect(() => {
        decide();
    }, [decide]);

    useEffect(() => {
        const onVis = () => {
            if (!document.hidden) decide();
        };
        const onOnline = () => decide();
        document.addEventListener("visibilitychange", onVis);
        window.addEventListener("online", onOnline);
        return () => {
            document.removeEventListener("visibilitychange", onVis);
            window.removeEventListener("online", onOnline);
        };
    }, [decide]);

    const canBackup = state.kind === "premium";

    const value = useMemo<Ctx>(
        () => ({ state, canBackup, refresh: decide }),
        [state, canBackup, decide],
    );

    return (
        <WorkbenchAccessContext.Provider value={value}>
            {children}
        </WorkbenchAccessContext.Provider>
    );
}

export function useWorkbenchAccess() {
    return useContext(WorkbenchAccessContext);
}