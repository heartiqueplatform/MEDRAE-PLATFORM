

// src/workbench/db/schema.ts
// ─────────────────────────────────────────────────────────────
// Medrae Workbench — Dexie schema
// Local-first. Every entity is a table. Versioned for migrations.
// ─────────────────────────────────────────────────────────────
import Dexie, { type Table } from "dexie";

/** Every Workbench entity carries these sync fields. */
export interface BaseRecord {
    id: string;               // uuid, stable across devices
    user_id: string;          // owner (from auth)
    created_at: number;       // epoch ms
    updated_at: number;       // epoch ms — last local edit
    deleted_at: number | null;// tombstone (never hard-delete syncable rows)
    version: number;          // monotonic per-record, bumped on each local edit
    device_id: string;        // which device wrote last
    synced_at: number | null; // last successful cloud write, null = dirty
}

// ── Module 1: Tasks ─────────────────────────────────────────
export type TaskStatus = "not_started" | "in_progress" | "completed" | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "urgent";

export interface Task extends BaseRecord {
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    category: string;         // user-customisable
    tags: string[];
    due_at: number | null;
    reminder_at: number | null;
    recurrence: string | null; // RFC-5545-ish; null = none
    parent_id: string | null;  // subtask link
    completed_at: number | null;
}

// ── Module 2: Calendar ──────────────────────────────────────
export interface CalendarEvent extends BaseRecord {
    title: string;
    description: string;
    category: string;
    color: string;
    start_at: number;
    end_at: number;
    all_day: boolean;
    location: string;
    recurrence: string | null;
    reminder_at: number | null;
}

// ── Module 3: Shifts ────────────────────────────────────────
export interface Shift extends BaseRecord {
    facility: string;
    department: string;
    shift_date: number;        // start of day epoch ms
    shift_type: string;        // "day" | "night" | custom
    start_at: number;
    end_at: number;
    break_minutes: number;
    total_hours: number;       // computed & stored (handles midnight crossing)
    is_night: boolean;
    overtime_hours: number;
    allowance: number;
    notes: string;
    status: "scheduled" | "completed" | "cancelled";
}

// ── Module 4: Placements ────────────────────────────────────
export interface Placement extends BaseRecord {
    institution: string;
    facility: string;
    department: string;
    ward: string;
    supervisor: string;
    start_date: number;
    end_date: number;
    required_hours: number;
    completed_hours: number;
    objectives: string;
    notes: string;
    status: "upcoming" | "active" | "completed" | "cancelled";
}

// ── Module 5: Clinical logbook ──────────────────────────────
export type ExperienceLevel =
    | "observed" | "assisted" | "supervised" | "independent";

export interface ClinicalLog extends BaseRecord {
    title: string;
    category: string;          // competency category
    competency: string;        // specific skill
    activity_date: number;
    facility: string;
    department: string;
    experience_level: ExperienceLevel;
    description: string;       // MUST be de-identified
    reflection: string;
    learning_outcome: string;
    supervisor_name: string | null;
    verification: "self" | "supervisor_confirmed" | "institution_verified";
    reference: string | null;
}

// ── Module 6: Notes ─────────────────────────────────────────
export interface Note extends BaseRecord {
    title: string;
    body: string;              // markdown
    folder: string;
    tags: string[];
    pinned: boolean;
    favourite: boolean;
    archived: boolean;
}

// ── Module 7: Goals ─────────────────────────────────────────
export interface Goal extends BaseRecord {
    title: string;
    description: string;
    category: string;
    start_date: number;
    target_date: number | null;
    progress: number;          // 0..100
    milestones: { id: string; label: string; done: boolean }[];
    status: "active" | "completed" | "overdue" | "cancelled";
    completed_at: number | null;
}

// ── Module 8: Leave ─────────────────────────────────────────
export interface LeaveRecord extends BaseRecord {
    category: string;          // annual | sick | study | maternity | custom
    start_date: number;
    end_date: number;
    days: number;
    balance_before: number | null;
    balance_after: number | null;
    notes: string;
}

// ── Module 9: Documents ─────────────────────────────────────
export interface WorkbenchDocument extends BaseRecord {
    title: string;
    category: string;
    issue_date: number | null;
    expiry_date: number | null;
    issuer: string;
    notes: string;
    attachment_blob_id: string | null; // key into `attachments` table
    attachment_mime: string | null;
    attachment_size: number | null;
}

export interface Attachment extends BaseRecord {
    // NEVER synced to cloud. Local-only by design.
    blob: Blob;
    mime: string;
    size: number;
    filename: string;
}

// ── Module 10: Finance ──────────────────────────────────────
export interface FinanceEntry extends BaseRecord {
    kind: "income" | "expense";
    category: string;
    amount: number;
    currency: string;          // "KES" default
    entry_date: number;
    notes: string;
    source_shift_id: string | null; // link to a Shift for overtime earnings
}

// ── Module 11: Reminders ────────────────────────────────────
export interface Reminder extends BaseRecord {
    title: string;
    remind_at: number;
    repeat: string | null;     // "daily" | "weekly" | ... | null
    snoozed_until: number | null;
    dismissed: boolean;
    completed: boolean;
    source_entity: string | null;
    source_id: string | null;
}

// ── Settings (singleton per user) ───────────────────────────
export interface WorkbenchSettings extends BaseRecord {
    profile: "student" | "nurse" | "new_grad" | "custom";
    enabled_modules: string[];        // module ids
    dashboard_widgets: { id: string; order: number; hidden: boolean }[];
    task_categories: string[];
    event_categories: string[];
    shift_types: string[];
    placement_departments: string[];
    competency_categories: string[];
    first_day_of_week: 0 | 1;
    currency: string;                 // "KES"
    date_format: string;
    reminder_prefs: {
        in_app: boolean;
        browser: boolean;
        native: boolean;
    };
}

// ── Sync queue ──────────────────────────────────────────────
export type SyncOp = "create" | "update" | "delete";
export type SyncStatus = "pending" | "syncing" | "synced" | "failed";

export interface SyncQueueItem {
    op_id: string;             // uuid for this queued op
    entity_type: string;
    entity_id: string;
    operation: SyncOp;
    local_version: number;
    payload_hash: string;      // sha-256 of JSON payload at enqueue time
    created_at: number;
    last_attempt_at: number | null;
    status: SyncStatus;
    retry_count: number;
    error: string | null;
}

// ── Meta (schema version, device id, etc.) ──────────────────
export interface MetaRecord {
    key: string;
    value: unknown;
}

// ─────────────────────────────────────────────────────────────
// Dexie instance
// ─────────────────────────────────────────────────────────────
export class WorkbenchDB extends Dexie {
    tasks!: Table<Task, string>;
    events!: Table<CalendarEvent, string>;
    shifts!: Table<Shift, string>;
    placements!: Table<Placement, string>;
    clinical_logs!: Table<ClinicalLog, string>;
    notes!: Table<Note, string>;
    goals!: Table<Goal, string>;
    leaves!: Table<LeaveRecord, string>;
    documents!: Table<WorkbenchDocument, string>;
    attachments!: Table<Attachment, string>;
    finance!: Table<FinanceEntry, string>;
    reminders!: Table<Reminder, string>;
    settings!: Table<WorkbenchSettings, string>;
    sync_queue!: Table<SyncQueueItem, string>;
    meta!: Table<MetaRecord, string>;

    constructor() {
        super("medrae_workbench");

        // ── v1 ────────────────────────────────────────────────────
        this.version(1).stores({
            tasks: "id, user_id, status, priority, category, due_at, updated_at, [user_id+status], [user_id+due_at]",
            events: "id, user_id, start_at, end_at, category, [user_id+start_at]",
            shifts: "id, user_id, shift_date, status, [user_id+shift_date]",
            placements: "id, user_id, start_date, end_date, status, [user_id+start_date]",
            clinical_logs: "id, user_id, activity_date, category, competency, [user_id+activity_date]",
            notes: "id, user_id, folder, pinned, favourite, archived, updated_at, [user_id+folder], *tags",
            goals: "id, user_id, status, target_date, [user_id+status]",
            leaves: "id, user_id, category, start_date, [user_id+start_date]",
            documents: "id, user_id, category, expiry_date, [user_id+expiry_date]",
            attachments: "id, user_id",                // local-only
            finance: "id, user_id, kind, category, entry_date, [user_id+entry_date]",
            reminders: "id, user_id, remind_at, dismissed, completed, [user_id+remind_at]",
            settings: "id, user_id",
            sync_queue: "op_id, entity_type, entity_id, status, created_at, [status+created_at]",
            meta: "key",
        });

        // Future versions: this.version(2).stores({...}).upgrade(...)
    }
}

export const db = new WorkbenchDB();