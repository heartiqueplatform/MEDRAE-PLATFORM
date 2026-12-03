// src/workbench/notifications/NotificationBridge.tsx
// Mounted once in WorkbenchLayout. Handles:
//   • One-time channel registration
//   • Permission request
//   • Boot resync
//   • Tap-to-navigate (when user taps a full-screen notification
//     or a normal notification, we route them to the right page)
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { LocalNotifications } from "@capacitor/local-notifications";
import { useAuth } from "@/context/AuthProvider";
import { ensureChannels } from "./channels";
import { ensureNotificationPermission, resyncAll } from "./scheduler";

export function NotificationBridge() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const bootstrapped = useRef(false);

    // ── One-time boot: channels + permission + resync ──────
    useEffect(() => {
        const uid = user?.id;
        if (!uid || bootstrapped.current) return;
        bootstrapped.current = true;

        let cancelled = false;
        (async () => {
            await ensureChannels();
            const ok = await ensureNotificationPermission();
            if (cancelled || !ok) return;
            await resyncAll(uid);
        })();

        return () => { cancelled = true; };
    }, [user?.id]);

    // ── Re-sync when the tab becomes visible ───────────────
    // ── Re-sync when the tab becomes visible ───────────────
    useEffect(() => {
        const uid = user?.id;
        if (!uid) return;

        const onVis = () => {
            if (!document.hidden) {
                resyncAll(uid).catch(() => { });
            }
        };
        document.addEventListener("visibilitychange", onVis);
        return () => document.removeEventListener("visibilitychange", onVis);
    }, [user?.id]);

    // ── Listen for local mutations and re-sync ─────────────
    // Every time the scheduler dispatches the `workbench:schedule`
    // event (from repo.ts), we know a record changed. Rather
    // than re-scheduling just one item, we resync (cheap, and
    // guarantees no orphaned alarms).
    useEffect(() => {
        const uid = user?.id;
        if (!uid) return;

        const onSchedule = () => {
            resyncAll(uid).catch(() => { });
        };
        window.addEventListener("workbench:schedule", onSchedule);
        return () => window.removeEventListener("workbench:schedule", onSchedule);
    }, [user?.id]);

    // ── Tap routing ────────────────────────────────────────
    useEffect(() => {
        let remove: (() => void) | undefined;

        (async () => {
            try {
                const handle = await LocalNotifications.addListener(
                    "localNotificationActionPerformed",
                    (action) => {
                        const route = (action.notification.extra as any)?.route;
                        if (typeof route === "string") {
                            navigate(route);
                        } else {
                            navigate("/workbench");
                        }
                    },
                );
                remove = () => handle.remove();
            } catch {
                // Plugin unavailable (web) — no-op
            }
        })();

        return () => remove?.();
    }, [navigate]);

    return null;
}