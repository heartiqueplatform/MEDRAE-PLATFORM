// src/workbench/exports/jsonImport.ts
// Import a Workbench JSON backup produced by Settings → Export.
// Every record is validated against its Zod schema before write.
// Nothing is overwritten unless the user explicitly chooses so.
import { db, type BaseRecord } from "../db/schema";
import { getDeviceId } from "../db/device";
import { schemasByType, type EntityType } from "../db/validators";

export type ImportSummary = {
    added: number;
    skipped: number;
    errors: Array<{ entity: string; reason: string; index?: number }>;
};

const TABLES: EntityType[] = [
    "task", "event", "shift", "placement", "clinical_log",
    "note", "goal", "leave", "document", "finance", "reminder",
];

const TABLE_NAME: Record<EntityType, string> = {
    task: "tasks", event: "events", shift: "shifts",
    placement: "placements", clinical_log: "clinical_logs",
    note: "notes", goal: "goals", leave: "leaves",
    document: "documents", finance: "finance", reminder: "reminders",
};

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

export async function importWorkbenchJson(
    file: File,
    userId: string,
    opts: { mode: "skip-dupes" | "overwrite" } = { mode: "skip-dupes" },
): Promise<ImportSummary> {
    const summary: ImportSummary = { added: 0, skipped: 0, errors: [] };

    let parsed: any;
    try {
        const text = await file.text();
        parsed = JSON.parse(text);
    } catch (err: any) {
        summary.errors.push({ entity: "file", reason: "Invalid JSON" });
        return summary;
    }

    // Accept both { data: { tasks: [...], ... } } (our export format)
    // and the raw { tasks: [...], ... } shape.
    const data = parsed?.data && typeof parsed.data === "object"
        ? parsed.data
        : parsed;

    if (!data || typeof data !== "object") {
        summary.errors.push({ entity: "file", reason: "Missing data object" });
        return summary;
    }

    const deviceId = getDeviceId();
    const now = Date.now();

    for (const entity of TABLES) {
        const tableName = TABLE_NAME[entity];
        const rows = (data as any)[tableName];
        if (!Array.isArray(rows)) continue;

        for (let i = 0; i < rows.length; i++) {
            try {
                const raw = rows[i];
                if (!raw || typeof raw !== "object" || !raw.id) {
                    summary.errors.push({ entity, reason: "Missing id", index: i });
                    continue;
                }

                // Reassign ownership + device + freshness to this install
                const normalized = {
                    ...raw,
                    user_id: userId,
                    device_id: deviceId,
                    updated_at: now,
                    synced_at: null,
                    // Preserve original version for conflict detection on next sync
                };

                const valid = schemasByType[entity].parse(normalized);

                const existing = await (tableFor(entity) as any).get(valid.id);

                if (existing) {
                    if (opts.mode === "overwrite") {
                        await (tableFor(entity) as any).put({
                            ...valid,
                            version: (existing.version ?? 0) + 1,
                        });
                        summary.added++;
                    } else {
                        summary.skipped++;
                    }
                } else {
                    await (tableFor(entity) as any).put(valid);
                    summary.added++;

                    // Queue for sync on next drain
                    await db.sync_queue.add({
                        op_id: crypto.randomUUID(),
                        entity_type: entity,
                        entity_id: valid.id,
                        operation: "create",
                        local_version: valid.version ?? 1,
                        payload_hash: "",
                        created_at: Date.now(),
                        last_attempt_at: null,
                        status: "pending",
                        retry_count: 0,
                        error: null,
                    });
                }
            } catch (err: any) {
                summary.errors.push({
                    entity,
                    reason: String(err?.message ?? err).slice(0, 200),
                    index: i,
                });
            }
        }
    }

    return summary;
}

export async function pickJsonFile(): Promise<File | null> {
    return new Promise((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "application/json,.json";
        input.onchange = () => resolve(input.files?.[0] ?? null);
        input.click();
    });
}