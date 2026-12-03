// src/workbench/notifications/scheduler.ts
// ─────────────────────────────────────────────────────────────
// The scheduling engine.
//
// Every record with a time is scheduled as one or more OS
// notifications. Each notification has a deterministic numeric
// ID (hash of record type + record id + offset) so we can cancel
// and replace them precisely without bookkeeping.
//
// Full-screen intent: only used on SHIFT and CRITICAL channels.
// The OS wakes the screen and presents a call-like activity.
// ─────────────────────────────────────────────────────────────
import { LocalNotifications } from "@capacitor/local-notifications";
import type { ChannelId } from "./channels";
import { CHANNEL, SOUND, ensureChannels } from "./channels";

// ── deterministic id generator ─────────────────────────────
// Same input → same id forever. This is how we cancel reliably
// without persisting notification ids anywhere.
function notifId(
    kind: "task" | "shift" | "event" | "placement" | "document" | "reminder",
    recordId: string,
    offset: number,
): number {
    let h = 0x811c9dc5;
    const s = `${kind}:${recordId}:${offset}`;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (Math.abs(h) % 2_000_000_000) + 1;
}

// ── permission handling ────────────────────────────────────
export async function ensureNotificationPermission(): Promise<boolean> {
    try {
        const check = await LocalNotifications.checkPermissions();
        if (check.display === "granted") return true;
        const req = await LocalNotifications.requestPermissions();
        return req.display === "granted";
    } catch {
        return false;
    }
}

// ── public scheduling primitive ────────────────────────────
type ScheduleInput = {
    kind: "task" | "shift" | "event" | "placement" | "document" | "reminder";
    recordId: string;
    title: string;
    body: string;
    whenMs: number;
    channelId: ChannelId;
    /** 0, 1, 2, ... — allows multiple alarms per record (e.g. 30m + 10m + on-time) */
    offset: number;
    /** Full-screen activity — only for SHIFT / CRITICAL */
    fullScreen?: boolean;
    /** Extra data to route the user when they tap */
    extra?: Record<string, string>;
};

async function scheduleOne(input: ScheduleInput): Promise<void> {
    const id = notifId(input.kind, input.recordId, input.offset);

    // Always cancel first — idempotent
    try {
        await LocalNotifications.cancel({ notifications: [{ id }] });
    } catch { /* not present */ }

    if (input.whenMs <= Date.now()) return;

    const granted = await ensureNotificationPermission();
    if (!granted) return;

    const sound =
        input.channelId === CHANNEL.SHIFT
            ? SOUND.RING
            : input.channelId === CHANNEL.CRITICAL
                ? SOUND.ALARM
                : input.channelId === CHANNEL.DIGEST
                    ? SOUND.SILENT
                    : SOUND.PING;

    try {
        await LocalNotifications.schedule({
            notifications: [
                {
                    id,
                    title: input.title,
                    body: input.body,
                    channelId: input.channelId,
                    sound,
                    // autoCancel false means the notification persists
                    // on the lock screen until the user interacts.
                    autoCancel: !input.fullScreen,
                    ongoing: !!input.fullScreen,
                    // Android-only: presents an incoming-call-style
                    // full-screen activity when supported.
                    fullScreenIntent: !!input.fullScreen,
                    smallIcon: "ic_stat_icon_config_sample",
                    iconColor: "#FF1F1F",
                    schedule: {
                        at: new Date(input.whenMs),
                        allowWhileIdle: true, // fire during Doze (throttled to 9min)
                    },
                    extra: input.extra,
                    actionTypeId: input.fullScreen
                        ? "WORKBENCH_FULLSCREEN"
                        : undefined,
                },
            ],
        });
    } catch {
        // Exact-alarm permission may be denied; silently skip.
        // Resync on next boot will retry.
    }
}

// ── cancel all alarms for one record ───────────────────────
export async function cancelRecord(
    kind: ScheduleInput["kind"],
    recordId: string,
    offsets = [0, 1, 2, 3],
): Promise<void> {
    const ids = offsets.map((o) => notifId(kind, recordId, o));
    try {
        await LocalNotifications.cancel({
            notifications: ids.map((id) => ({ id })),
        });
    } catch { /* ignore */ }
}

// ── per-module schedulers ──────────────────────────────────
// Every module has its own rule set. This is where you tune
// "how many reminders before a shift" etc.

export async function scheduleTask(rec: {
    id: string;
    title: string;
    due_at: number | null;
    reminder_at: number | null;
    status: string;
}): Promise<void> {
    await cancelRecord("task", rec.id);

    if (rec.status === "completed" || rec.status === "cancelled") return;

    const when = rec.reminder_at ?? rec.due_at;
    if (!when) return;

    await scheduleOne({
        kind: "task",
        recordId: rec.id,
        offset: 0,
        title: "Task reminder",
        body: rec.title,
        whenMs: when,
        channelId: CHANNEL.TASK,
        extra: { route: `/workbench/tasks?id=${rec.id}` },
    });
}

export async function scheduleShift(rec: {
    id: string;
    shift_type: string;
    department: string;
    facility: string;
    start_at: number;
    status: string;
}): Promise<void> {
    await cancelRecord("shift", rec.id);

    if (rec.status === "cancelled") return;

    const place = [rec.department, rec.facility].filter(Boolean).join(" · ");
    const base = `Shift${place ? ` — ${place}` : ""}`;

    // Three alarms: 30 min, 10 min, at start time.
    const offsets = [
        { ms: 30 * 60_000, offset: 0, label: "in 30 minutes" },
        { ms: 10 * 60_000, offset: 1, label: "in 10 minutes" },
        { ms: 0, offset: 2, label: "starts now" },
    ];

    for (const o of offsets) {
        const when = rec.start_at - o.ms;
        if (when <= Date.now()) continue;

        await scheduleOne({
            kind: "shift",
            recordId: rec.id,
            offset: o.offset,
            title: `Shift ${o.label}`,
            body: base,
            whenMs: when,
            channelId: CHANNEL.SHIFT,
            fullScreen: true,
            extra: { route: `/workbench/shifts?id=${rec.id}` },
        });
    }
}

export async function scheduleEvent(rec: {
    id: string;
    title: string;
    start_at: number;
}): Promise<void> {
    await cancelRecord("event", rec.id);

    const when = rec.start_at - 15 * 60_000;
    if (when <= Date.now()) return;

    await scheduleOne({
        kind: "event",
        recordId: rec.id,
        offset: 0,
        title: "Event in 15 minutes",
        body: rec.title,
        whenMs: when,
        channelId: CHANNEL.TASK,
        extra: { route: `/workbench/calendar?id=${rec.id}` },
    });
}

export async function schedulePlacement(rec: {
    id: string;
    department: string;
    facility: string;
    start_date: number;
    end_date: number;
    status: string;
}): Promise<void> {
    await cancelRecord("placement", rec.id);

    if (rec.status === "cancelled" || rec.status === "completed") return;

    const place = [rec.department, rec.facility].filter(Boolean).join(" · ");

    // 1 day before start
    const startReminder = rec.start_date - 24 * 60 * 60_000;
    if (startReminder > Date.now()) {
        await scheduleOne({
            kind: "placement",
            recordId: rec.id,
            offset: 0,
            title: "Placement starts tomorrow",
            body: place,
            whenMs: startReminder,
            channelId: CHANNEL.CRITICAL,
            fullScreen: true,
            extra: { route: `/workbench/placements?id=${rec.id}` },
        });
    }

    // 1 day before end
    const endReminder = rec.end_date - 24 * 60 * 60_000;
    if (endReminder > Date.now()) {
        await scheduleOne({
            kind: "placement",
            recordId: rec.id,
            offset: 1,
            title: "Placement ends tomorrow",
            body: place,
            whenMs: endReminder,
            channelId: CHANNEL.CRITICAL,
            fullScreen: true,
            extra: { route: `/workbench/placements?id=${rec.id}` },
        });
    }
}

export async function scheduleDocument(rec: {
    id: string;
    title: string;
    category: string;
    expiry_date: number | null;
}): Promise<void> {
    await cancelRecord("document", rec.id);

    if (!rec.expiry_date) return;

    // 30 days, 7 days, 1 day before expiry
    const offsets = [
        { days: 30, offset: 0, label: "expires in 30 days" },
        { days: 7, offset: 1, label: "expires in 7 days" },
        { days: 1, offset: 2, label: "expires tomorrow" },
    ];

    for (const o of offsets) {
        const when = rec.expiry_date - o.days * 24 * 60 * 60_000;
        if (when <= Date.now()) continue;

        await scheduleOne({
            kind: "document",
            recordId: rec.id,
            offset: o.offset,
            title: rec.title,
            body: `${rec.category} — ${o.label}`,
            whenMs: when,
            channelId: CHANNEL.EXPIRY,
            extra: { route: `/workbench/documents?id=${rec.id}` },
        });
    }
}

export async function scheduleReminder(rec: {
    id: string;
    title: string;
    remind_at: number;
    dismissed: boolean;
    completed: boolean;
}): Promise<void> {
    await cancelRecord("reminder", rec.id);

    if (rec.dismissed || rec.completed) return;

    await scheduleOne({
        kind: "reminder",
        recordId: rec.id,
        offset: 0,
        title: "Reminder",
        body: rec.title,
        whenMs: rec.remind_at,
        channelId: CHANNEL.TASK,
        extra: { route: `/workbench/reminders?id=${rec.id}` },
    });
}

// ── full re-sync ───────────────────────────────────────────
// Call on boot and whenever the app becomes visible.
// Cancels everything, re-schedules the next 30 days only —
// Android caps at 500 scheduled; re-syncing keeps us far below.
export async function resyncAll(userId: string): Promise<void> {
    if (!userId) return;

    await ensureChannels();
    const granted = await ensureNotificationPermission();
    if (!granted) return;

    // Wipe everything this app scheduled so far
    try {
        const pending = await LocalNotifications.getPending();
        if (pending.notifications.length > 0) {
            await LocalNotifications.cancel({
                notifications: pending.notifications.map((n) => ({ id: n.id })),
            });
        }
    } catch { /* ignore */ }

    const horizon = Date.now() + 30 * 24 * 60 * 60_000;
    const now = Date.now();

    const { db } = await import("../db/schema");
    const [tasks, shifts, events, placements, docs, reminders] = await Promise.all([
        db.tasks.where("user_id").equals(userId).filter((t) =>
            !t.deleted_at && t.status !== "completed" && t.status !== "cancelled"
            && (t.reminder_at ?? t.due_at ?? 0) > now
            && (t.reminder_at ?? t.due_at ?? 0) < horizon,
        ).toArray(),
        db.shifts.where("user_id").equals(userId).filter((s) =>
            !s.deleted_at && s.status !== "cancelled"
            && s.start_at > now && s.start_at < horizon,
        ).toArray(),
        db.events.where("user_id").equals(userId).filter((e) =>
            !e.deleted_at && e.start_at > now && e.start_at < horizon,
        ).toArray(),
        db.placements.where("user_id").equals(userId).filter((p) =>
            !p.deleted_at && p.status !== "cancelled" && p.status !== "completed"
            && p.end_date > now && p.start_date < horizon,
        ).toArray(),
        db.documents.where("user_id").equals(userId).filter((d) =>
            !d.deleted_at && d.expiry_date !== null
            && d.expiry_date > now && d.expiry_date < horizon,
        ).toArray(),
        db.reminders.where("user_id").equals(userId).filter((r) =>
            !r.deleted_at && !r.dismissed && !r.completed
            && r.remind_at > now && r.remind_at < horizon,
        ).toArray(),
    ]);

    for (const t of tasks) await scheduleTask(t);
    for (const s of shifts) await scheduleShift(s);
    for (const e of events) await scheduleEvent(e);
    for (const p of placements) await schedulePlacement(p);
    for (const d of docs) await scheduleDocument(d);
    for (const r of reminders) await scheduleReminder(r);
}