// src/workbench/notifications/useNotificationPermission.ts
import { useEffect, useState } from "react";
import { LocalNotifications } from "@capacitor/local-notifications";

export type PermissionState = "granted" | "denied" | "prompt" | "unsupported";

export function useNotificationPermission(): PermissionState {
    const [state, setState] = useState<PermissionState>("prompt");

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const check = await LocalNotifications.checkPermissions();
                if (!cancelled) setState(check.display as PermissionState);
            } catch {
                if (!cancelled) setState("unsupported");
            }
        })();

        return () => { cancelled = true; };
    }, []);

    return state;
}