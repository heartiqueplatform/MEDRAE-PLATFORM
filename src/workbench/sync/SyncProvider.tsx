// src/workbench/sync/SyncProvider.tsx
// Mounts at the Workbench route level. Auto-drains when:
//   • connectivity returns
//   • tab becomes visible
//   • user taps "Back up now" in Settings
// Rate-limited so we never hammer Supabase.
import {
    createContext, useCallback, useContext, useEffect, useRef, useState,
    type ReactNode,
} from "react";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import { useWorkbenchAccess } from "../access/WorkbenchAccessProvider";
import { db } from "../db/schema";
import { drainSyncQueue, pullFromCloud } from "./syncEngine";

const MIN_INTERVAL_MS = 60_000;

type SyncState = {
    pending: number;
    failed: number;
    lastSyncAt: number | null;
    syncing: boolean;
    error: string | null;
};

type Ctx = SyncState & {
    syncNow: () => Promise<void>;
    pullNow: (full?: boolean) => Promise<void>;
    refreshPending: () => Promise<void>;
};

const SyncContext = createContext<Ctx>({
    pending: 0, failed: 0, lastSyncAt: null, syncing: false, error: null,
    syncNow: async () => { }, pullNow: async () => { }, refreshPending: async () => { },
});

const LAST_SYNC_KEY = (uid: string) => `medrae_wb_last_sync_${uid}`;

export function SyncProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const { online } = useConnectivity();
    const { canBackup } = useWorkbenchAccess();
    const uid = user?.id ?? "";

    const [state, setState] = useState<SyncState>({
        pending: 0,
        failed: 0,
        lastSyncAt: uid ? Number(localStorage.getItem(LAST_SYNC_KEY(uid)) || 0) || null : null,
        syncing: false,
        error: null,
    });

    const lastRunRef = useRef(0);

    const refreshPending = useCallback(async () => {
        const [pending, failed] = await Promise.all([
            db.sync_queue.where("status").equals("pending").count(),
            db.sync_queue.where("status").equals("failed").count(),
        ]);
        setState((s) => ({ ...s, pending, failed }));
    }, []);

    const syncNow = useCallback(async () => {
        if (!uid || !canBackup) return;
        const now = Date.now();
        if (now - lastRunRef.current < MIN_INTERVAL_MS) {
            await refreshPending();
            return;
        }
        lastRunRef.current = now;
        setState((s) => ({ ...s, syncing: true, error: null }));
        try {
            const result = await drainSyncQueue(uid);
            const stamp = Date.now();
            localStorage.setItem(LAST_SYNC_KEY(uid), String(stamp));
            setState({
                pending: result.remaining,
                failed: result.failed,
                lastSyncAt: stamp,
                syncing: false,
                error: null,
            });
        } catch (err: any) {
            setState((s) => ({
                ...s,
                syncing: false,
                error: err?.message ?? "Sync failed",
            }));
            await refreshPending();
        }
    }, [uid, canBackup, refreshPending]);

    const pullNow = useCallback(async (full = false) => {
        if (!uid || !canBackup) return;
        setState((s) => ({ ...s, syncing: true, error: null }));
        try {
            const last = Number(localStorage.getItem(LAST_SYNC_KEY(uid)) || 0);
            await pullFromCloud(uid, { full, since: full ? undefined : last || undefined });
            await refreshPending();
        } catch (err: any) {
            setState((s) => ({ ...s, error: err?.message ?? "Pull failed" }));
        } finally {
            setState((s) => ({ ...s, syncing: false }));
        }
    }, [uid, canBackup, refreshPending]);

    // Initial refresh + auto-sync on connect / focus
    useEffect(() => {
        if (!uid) return;
        refreshPending();
    }, [uid, refreshPending]);

    useEffect(() => {
        if (!uid || !canBackup || !online) return;
        // Auto-drain on first mount if online + premium
        syncNow();
    }, [uid, canBackup, online, syncNow]);

    useEffect(() => {
        if (!uid || !canBackup) return;
        const onOnline = () => syncNow();
        const onVis = () => { if (!document.hidden) syncNow(); };
        window.addEventListener("online", onOnline);
        document.addEventListener("visibilitychange", onVis);
        return () => {
            window.removeEventListener("online", onOnline);
            document.removeEventListener("visibilitychange", onVis);
        };
    }, [uid, canBackup, syncNow]);

    return (
        <SyncContext.Provider value={{ ...state, syncNow, pullNow, refreshPending }}>
            {children}
        </SyncContext.Provider>
    );
}

export function useSync() {
    return useContext(SyncContext);
}