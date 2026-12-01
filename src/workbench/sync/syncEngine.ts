// src/workbench/sync/syncEngine.ts
// ─────────────────────────────────────────────────────────────
// Drains the local sync_queue to Supabase. Runs only when:
//   • access is premium (canBackup)
//   • navigator.onLine === true
//   • isReallyOnline() probe succeeds
// Processes in FIFO order, batches uploads, handles conflicts.
// ─────────────────────────────────────────────────────────────
import { supabase, isReallyOnline } from "@/lib/supabaseClient";
import { db, type SyncQueueItem } from "../db/schema";
import { getDeviceId } from "../db/device";
import { schemasByType, type EntityType } from "../db/validators";

const BATCH = 20;
const MAX_RETRIES = 5;

let draining = false;

function isEntityType(s: string): s is EntityType {
    return s in schemasByType;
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

export type SyncResult = {
    uploaded: number;
    failed: number;
    remaining: number;
    skipped: boolean;
};

export async function drainSyncQueue(userId: string): Promise<SyncResult> {
    if (draining) return { uploaded: 0, failed: 0, remaining: 0, skipped: true };
    if (!userId) return { uploaded: 0, failed: 0, remaining: 0, skipped: true };

    const online = await isReallyOnline();
    if (!online) {
        const remaining = await db.sync_queue.where("status").equals("pending").count();
        return { uploaded: 0, failed: 0, remaining, skipped: true };
    }

    draining = true;
    let uploaded = 0;
    let failed = 0;

    try {
        // Start a lightweight log row (Phase 5 addition, pruned automatically).
        const { data: logRow } = await supabase
            .from("workbench_sync_logs")
            .insert({
                user_id: userId,
                device_id: getDeviceId(),
                status: "running",
            })
            .select("id")
            .maybeSingle();

        const logId = logRow?.id ?? null;

        while (true) {
            const batch = await db.sync_queue
                .where("status")
                .equals("pending")
                .limit(BATCH)
                .sortBy("created_at");

            if (batch.length === 0) break;

            // Mark as syncing so a second tab doesn't double-process
            await db.sync_queue.bulkPut(
                batch.map((b) => ({ ...b, status: "syncing" as const })),
            );

            for (const item of batch) {
                try {
                    await syncOne(userId, item);
                    await db.sync_queue.delete(item.op_id);
                    uploaded++;
                } catch (err: any) {
                    failed++;
                    const retry = item.retry_count + 1;
                    await db.sync_queue.put({
                        ...item,
                        status: retry >= MAX_RETRIES ? "failed" : "pending",
                        retry_count: retry,
                        last_attempt_at: Date.now(),
                        error: String(err?.message ?? err).slice(0, 500),
                    });
                }
            }
        }

        // Update metadata
        await supabase.from("workbench_backups").upsert(
            {
                user_id: userId,
                last_sync_at: new Date().toISOString(),
                last_backup_at: new Date().toISOString(),
                device_id: getDeviceId(),
            },
            { onConflict: "user_id" },
        );

        if (logId) {
            await supabase
                .from("workbench_sync_logs")
                .update({
                    sync_completed_at: new Date().toISOString(),
                    status: failed === 0 ? "success" : uploaded > 0 ? "partial" : "failed",
                    records_uploaded: uploaded,
                })
                .eq("id", logId);
        }

        const remaining = await db.sync_queue.where("status").equals("pending").count();
        return { uploaded, failed, remaining, skipped: false };
    } finally {
        draining = false;
    }
}

async function syncOne(userId: string, item: SyncQueueItem): Promise<void> {
    const entity = item.entity_type;
    if (!isEntityType(entity)) {
        throw new Error(`Unknown entity type: ${entity}`);
    }

    const table = tableFor(entity) as any;
    const record = await table.get(item.entity_id);
    if (!record) {
        // Record no longer exists locally. Push a tombstone.
        await supabase.from("workbench_records").upsert(
            {
                user_id: userId,
                entity_type: entity,
                record_id: item.entity_id,
                record_data: {},
                record_version: item.local_version,
                device_id: getDeviceId(),
                deleted_at: new Date().toISOString(),
            },
            { onConflict: "user_id,entity_type,record_id" },
        );
        return;
    }

    // Validate before upload — never push junk to the cloud
    const parsed = schemasByType[entity].parse(record);

    // Conflict check: read existing version from cloud
    const { data: existing } = await supabase
        .from("workbench_records")
        .select("record_version, updated_at")
        .eq("user_id", userId)
        .eq("entity_type", entity)
        .eq("record_id", item.entity_id)
        .maybeSingle();

    if (existing && existing.record_version > parsed.version) {
        // Cloud is newer. Don't overwrite; mark local as needing conflict UI.
        // Phase 5 scope: skip and let the next pull reconcile.
        throw new Error(`Conflict: cloud v${existing.record_version} > local v${parsed.version}`);
    }

    await supabase.from("workbench_records").upsert(
        {
            user_id: userId,
            entity_type: entity,
            record_id: parsed.id,
            record_data: parsed,
            record_version: parsed.version,
            device_id: getDeviceId(),
            deleted_at: parsed.deleted_at ? new Date(parsed.deleted_at).toISOString() : null,
        },
        { onConflict: "user_id,entity_type,record_id" },
    );

    // Mark local record as synced
    await table.update(parsed.id, { synced_at: Date.now() });
}

/**
 * Pull remote changes since last pull. Used on first load and
 * when a user explicitly taps "Restore from cloud".
 */
export async function pullFromCloud(
    userId: string,
    opts: { since?: number; full?: boolean } = {},
): Promise<{ downloaded: number; conflicts: number }> {
    const online = await isReallyOnline();
    if (!online) return { downloaded: 0, conflicts: 0 };

    let query = supabase
        .from("workbench_records")
        .select("entity_type, record_id, record_data, record_version, updated_at, deleted_at")
        .eq("user_id", userId)
        .order("updated_at", { ascending: true });

    if (!opts.full && opts.since) {
        query = query.gt("updated_at", new Date(opts.since).toISOString());
    }

    const { data, error } = await query.limit(2000);
    if (error || !data) return { downloaded: 0, conflicts: 0 };

    let downloaded = 0;
    let conflicts = 0;

    for (const row of data) {
        const entity = row.entity_type;
        if (!isEntityType(entity)) continue;
        const record = row.record_data as any;
        if (!record || !record.id) continue;

        const table = tableFor(entity) as any;
        const local = await table.get(row.record_id);

        // No local row → safe to insert
        if (!local) {
            try {
                const parsed = schemasByType[entity].parse(record);
                await table.put(parsed);
                downloaded++;
            } catch {
                // invalid cloud record — skip rather than crash
            }
            continue;
        }

        // Local exists. Compare versions.
        if (local.version < record.version) {
            try {
                const parsed = schemasByType[entity].parse(record);
                await table.put(parsed);
                downloaded++;
            } catch {
                // skip invalid
            }
        } else if (local.version > record.version) {
            // local is newer — enqueue it so it uploads
            await db.sync_queue.add({
                op_id: crypto.randomUUID(),
                entity_type: entity,
                entity_id: local.id,
                operation: "update",
                local_version: local.version,
                payload_hash: "",
                created_at: Date.now(),
                last_attempt_at: null,
                status: "pending",
                retry_count: 0,
                error: null,
            });
        } else if (local.version === record.version && local.updated_at !== record.updated_at) {
            // Same version but different timestamps — genuine conflict.
            conflicts++;
        }
    }

    return { downloaded, conflicts };
}