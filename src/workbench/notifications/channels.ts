// src/workbench/notifications/channels.ts
// ─────────────────────────────────────────────────────────────
// Notification channel definitions.
//
// Five channels, each with its own importance + sound. This is
// the whole point: a task ping should not feel like a shift
// alarm. Users stay opted in when they have granular control.
//
// Android maps each `id` to a user-visible entry in Settings.
// iOS ignores channel IDs — the payload's `sound` drives behaviour.
// ─────────────────────────────────────────────────────────────
import { LocalNotifications } from "@capacitor/local-notifications";

// ── channel ids ────────────────────────────────────────────
export const CHANNEL = {
    /** Shift alarms. Rings loud, wakes screen, bypasses DND. */
    SHIFT: "workbench_shift",
    /** Critical reminders (placement end, licence expiry). Alarm. */
    CRITICAL: "workbench_critical",
    /** Task reminders. High importance, normal sound. */
    TASK: "workbench_task",
    /** Document/expiry reminders. Default importance. */
    EXPIRY: "workbench_expiry",
    /** Daily digest. Low importance, silent. */
    DIGEST: "workbench_digest",
} as const;

export type ChannelId = (typeof CHANNEL)[keyof typeof CHANNEL];

// ── ringtone assets ────────────────────────────────────────
// Placed in android/app/src/main/res/raw/ as lowercase, no ext
// (Android strips the extension in the resource name).
// The public/ copy is for the web dev fallback.
export const SOUND = {
    /** Your custom ringtone — add to res/raw/workbench_ring.mp3 */
    RING: "workbench_ring",
    /** System default alarm tone — always available. */
    ALARM: "alarm",
    /** System default notification ping. */
    PING: "notification",
    /** Silent — used by the digest channel. */
    SILENT: "silent",
} as const;

// ── one-time channel registration ──────────────────────────
// Must be called once per app session before the first
// notification is scheduled. Safe to call repeatedly — Android
// ignores re-creates for channels that already exist with the
// same id.
export async function ensureChannels(): Promise<void> {
    try {
        // SHIFT — wake up calls
        await LocalNotifications.createChannel({
            id: CHANNEL.SHIFT,
            name: "Shift alarms",
            description: "Reminders before a shift starts",
            importance: 5, // MAX
            visibility: 1, // public — shows on lock screen
            sound: SOUND.RING,
            vibration: true,
            lights: true,
            lightColor: "#FF1F1F",
            bypassDnd: true, // rings even in Silent — deliberate for shifts
        });

        // CRITICAL — placement end, licence expiry
        await LocalNotifications.createChannel({
            id: CHANNEL.CRITICAL,
            name: "Critical deadlines",
            description: "Placement end, licence expiry, placement start",
            importance: 5,
            visibility: 1,
            sound: SOUND.ALARM,
            vibration: true,
            lights: true,
            lightColor: "#FF1F1F",
            bypassDnd: true,
        });

        // TASK — normal reminders, respect DND
        await LocalNotifications.createChannel({
            id: CHANNEL.TASK,
            name: "Task reminders",
            description: "Tasks due soon",
            importance: 4, // HIGH
            visibility: 1,
            sound: SOUND.PING,
            vibration: true,
            lights: false,
            bypassDnd: false,
        });

        // EXPIRY — soft, informational
        await LocalNotifications.createChannel({
            id: CHANNEL.EXPIRY,
            name: "Expiry reminders",
            description: "Documents and certificates expiring",
            importance: 3, // DEFAULT
            visibility: 1,
            sound: SOUND.PING,
            vibration: false,
            lights: false,
            bypassDnd: false,
        });

        // DIGEST — silent, weekly
        await LocalNotifications.createChannel({
            id: CHANNEL.DIGEST,
            name: "Weekly digest",
            description: "Your week at a glance",
            importance: 2, // LOW
            visibility: 0,
            sound: SOUND.SILENT,
            vibration: false,
            lights: false,
            bypassDnd: false,
        });
    } catch {
        // Plugin unavailable (web / dev outside Capacitor) — silent
    }
}