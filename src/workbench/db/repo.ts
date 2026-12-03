// src/workbench/db/repo.ts
// ─────────────────────────────────────────────────────────────
// Typed CRUD + automatic sync_queue enqueue. Every mutation:
//   1. Validates with Zod
//   2. Writes to Dexie in a transaction
//   3. Enqueues a sync operation (unless offline-only entity)
//   4. Returns the persisted record immediately
// ─────────────────────────────────────────────────────────────
import { db, type SyncQueueItem, type BaseRecord } from "./schema";
import { getDeviceId } from "./device";
import { schemasByType, type EntityType } from "./validators";
import {
    scheduleTask,
    scheduleShift,
    scheduleEvent,
    schedulePlacement,
    scheduleDocument,
    scheduleReminder,
    cancelRecord,
} from "../notifications/scheduler";
function uuid(): string {
    return crypto.randomUUID();
}

async function enqueue(
    entity_type: EntityType,
    entity_id: string,
    operation: "create" | "update" | "delete",
    local_version: number,
): Promise<void> {
    const item: SyncQueueItem = {
        op_id: uuid(),
        entity_type,
        entity_id,
        operation,
        local_version,
        payload_hash: "", // filled lazily by sync worker (hash of current record)
        created_at: Date.now(),
        last_attempt_at: null,
        status: "pending",
        retry_count: 0,
        error: null,
    };
    // Collapse: if a pending op already exists for the same entity,
    // replace its operation (create→update becomes create, update→delete becomes delete, etc.)
    const existing = await db.sync_queue
        .where("[status+created_at]")
        .between(["pending", 0], ["pending", Number.MAX_SAFE_INTEGER])
        .filter((q) => q.entity_type === entity_type && q.entity_id === entity_id)
        .first();

    if (existing) {
        const merged: SyncQueueItem = {
            ...existing,
            operation:
                existing.operation === "create" && operation === "delete"
                    ? "delete"
                    : existing.operation === "create"
                        ? "create"
                        : operation,
            local_version,
            created_at: Date.now(),
            status: "pending",
            error: null,
        };
        await db.sync_queue.put(merged);
        return;
    }
    await db.sync_queue.add(item);
}

function tableFor(entity: EntityType) {
    switch (entity) {
        case "task": return db.tasks;
        case "event": return db.events;
        case "shift": return db.shifts;
        case "placement": return db.placements;
        case "clinical_log": return db.clinical_logs;
        case "note": return db.notes;
        case "goal": return db.goals;
        case "leave": return db.leaves;
        case "document": return db.documents;
        case "finance": return db.finance;
        case "reminder": return db.reminders;
    }
}
// ── notification dispatcher ────────────────────────────────
// Called from every mutation. Routes to the right scheduler
// based on entity type. Fires a window event so the bridge
// can resync if needed.
async function dispatchSchedule(
    entity: EntityType,
    record: any,
): Promise<void> {
    try {
        switch (entity) {
            case "task":
                await scheduleTask(record);
                break;
            case "shift":
                await scheduleShift(record);
                break;
            case "event":
                await scheduleEvent(record);
                break;
            case "placement":
                await schedulePlacement(record);
                break;
            case "document":
                await scheduleDocument(record);
                break;
            case "reminder":
                await scheduleReminder(record);
                break;
            // clinical_log, note, goal, leave, finance have no times
            // that trigger notifications — skip.
        }
        window.dispatchEvent(new Event("workbench:schedule"));
    } catch {
        // Never let scheduling failure break a save.
    }
}

async function dispatchCancel(entity: EntityType, id: string): Promise<void> {
    try {
        switch (entity) {
            case "task": await cancelRecord("task", id); break;
            case "shift": await cancelRecord("shift", id); break;
            case "event": await cancelRecord("event", id); break;
            case "placement": await cancelRecord("placement", id); break;
            case "document": await cancelRecord("document", id); break;
            case "reminder": await cancelRecord("reminder", id); break;
        }
        window.dispatchEvent(new Event("workbench:schedule"));
    } catch {
        // ignore
    }
}
export async function createRecord<T extends EntityType>(
    entity: T,
    userId: string,
    data: Record<string, unknown>,
): Promise<BaseRecord & Record<string, unknown>> {
    const now = Date.now();
    const record = {
        id: uuid(),
        user_id: userId,
        created_at: now,
        updated_at: now,
        deleted_at: null,
        version: 1,
        device_id: getDeviceId(),
        synced_at: null,
        ...data,
    };

    const parsed = schemasByType[entity].parse(record);
    await db.transaction("rw", [tableFor(entity) as any, db.sync_queue], async () => {
        await (tableFor(entity) as any).put(parsed);
        await enqueue(entity, parsed.id, "create", parsed.version);
    });

    // Fire notification scheduling after successful save.
    // Non-blocking — never awaits blocking the caller.
    dispatchSchedule(entity, parsed).catch(() => { });

    return parsed as any;
}

export async function updateRecord<T extends EntityType>(
    entity: T,
    id: string,
    patch: Record<string, unknown>,
): Promise<BaseRecord & Record<string, unknown>> {
    const table = tableFor(entity) as any;
    const existing = await table.get(id);
    if (!existing) throw new Error(`${entity} ${id} not found`);

    const updated = {
        ...existing,
        ...patch,
        id: existing.id,
        user_id: existing.user_id,
        created_at: existing.created_at,
        updated_at: Date.now(),
        version: existing.version + 1,
        device_id: getDeviceId(),
        synced_at: null,
    };

    const parsed = schemasByType[entity].parse(updated);
    await db.transaction("rw", [table, db.sync_queue], async () => {
        await table.put(parsed);
        await enqueue(entity, id, "update", parsed.version);
    });

    dispatchSchedule(entity, parsed).catch(() => { });

    return parsed as any;
}
export async function softDeleteRecord<T extends EntityType>(
    entity: T,
    id: string,
): Promise<void> {
    const table = tableFor(entity) as any;
    const existing = await table.get(id);
    if (!existing) return;

    const tombstone = {
        ...existing,
        deleted_at: Date.now(),
        updated_at: Date.now(),
        version: existing.version + 1,
        device_id: getDeviceId(),
        synced_at: null,
    };

    await db.transaction("rw", [table, db.sync_queue], async () => {
        await table.put(tombstone);
        await enqueue(entity, id, "delete", tombstone.version);
    });

    dispatchCancel(entity, id).catch(() => { });
}

/** Hard-delete a local-only record (attachments). Never syncs. */
export async function hardDeleteLocalOnly(
    table: "attachments",
    id: string,
): Promise<void> {
    await db.attachments.delete(id);
}

export async function getRecord<T extends EntityType>(
    entity: T,
    id: string,
): Promise<any | undefined> {
    const row = await (tableFor(entity) as any).get(id);
    if (!row || row.deleted_at) return undefined;
    return row;
}

export async function listRecords<T extends EntityType>(
    entity: T,
    userId: string,
): Promise<any[]> {
    return (tableFor(entity) as any)
        .where("user_id")
        .equals(userId)
        .filter((r: any) => !r.deleted_at)
        .toArray();
}