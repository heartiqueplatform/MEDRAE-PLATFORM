// src/lib/notifications/nativePush.ts
import { LocalNotifications } from "@capacitor/local-notifications";
import { Capacitor } from "@capacitor/core";
import type { NotificationRow } from "./api";

/** Only run on Android/iOS native — skip on web. */
export function isNative(): boolean {
    return Capacitor.isNativePlatform();
}

/** Ask Android 13+ for permission once. */
export async function ensureNativePermission(): Promise<boolean> {
    if (!isNative()) return false;
    try {
        const cur = await LocalNotifications.checkPermissions();
        if (cur.display === "granted") return true;
        const req = await LocalNotifications.requestPermissions();
        return req.display === "granted";
    } catch {
        return false;
    }
}

/** Stable numeric id from a Supabase uuid (Android ids must be 32-bit ints). */
function numericId(uuid: string): number {
    let h = 0;
    for (let i = 0; i < uuid.length; i++) {
        h = (h * 31 + uuid.charCodeAt(i)) | 0;
    }
    return Math.abs(h) % 2147483647;
}

/** HIGH-importance channel → heads-up banner popup. */
let channelReady = false;
async function ensureChannel(): Promise<void> {
    if (channelReady || !isNative()) return;
    try {
        await LocalNotifications.createChannel({
            id: "default_high",
            name: "Notifications",
            description: "App notifications",
            importance: 5, // 5 = HIGH → banner slides from top
            visibility: 1,
            vibration: true,
            lights: true,
        });
        channelReady = true;
    } catch {
        /* ignore */
    }
}

/** Show ONE Android notification for a Supabase row. */
export async function showNativeNotification(row: NotificationRow): Promise<void> {
    if (!isNative()) return;
    const ok = await ensureNativePermission();
    if (!ok) return;
    await ensureChannel();

    try {
        await LocalNotifications.schedule({
            notifications: [
                {
                    id: numericId(row.id),
                    title: row.title ?? "New notification",
                    body: row.message ?? "",
                    channelId: "default_high", // makes it pop up as a banner
                    extra: {
                        notificationId: row.id,
                        type: row.type,
                        link_url: row.link_url,
                    },
                    smallIcon: "ic_stat_icon_config_sample",
                    autoCancel: true,
                },
            ],
        });
    } catch {
        /* never crash the app over a notification */
    }
}