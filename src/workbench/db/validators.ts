// src/workbench/db/validators.ts
// Zod schemas — validate every write AND every import.
import { z } from "zod";

export const baseFields = {
    id: z.string().uuid(),
    user_id: z.string().min(1),
    created_at: z.number().int().nonnegative(),
    updated_at: z.number().int().nonnegative(),
    deleted_at: z.number().int().nonnegative().nullable(),
    version: z.number().int().nonnegative(),
    device_id: z.string().min(1),
    synced_at: z.number().int().nonnegative().nullable(),
};

export const taskSchema = z.object({
    ...baseFields,
    title: z.string().min(1).max(500),
    description: z.string().max(20_000).default(""),
    status: z.enum(["not_started", "in_progress", "completed", "cancelled"]),
    priority: z.enum(["low", "medium", "high", "urgent"]),
    category: z.string().max(100),
    tags: z.array(z.string().max(50)).max(50),
    due_at: z.number().int().nullable(),
    reminder_at: z.number().int().nullable(),
    recurrence: z.string().max(200).nullable(),
    parent_id: z.string().uuid().nullable(),
    completed_at: z.number().int().nullable(),
});

export const eventSchema = z.object({
    ...baseFields,
    title: z.string().min(1).max(500),
    description: z.string().max(20_000).default(""),
    category: z.string().max(100),
    color: z.string().max(30),
    start_at: z.number().int(),
    end_at: z.number().int(),
    all_day: z.boolean(),
    location: z.string().max(500).default(""),
    recurrence: z.string().max(200).nullable(),
    reminder_at: z.number().int().nullable(),
});

export const shiftSchema = z.object({
    ...baseFields,
    facility: z.string().max(200),
    department: z.string().max(200),
    shift_date: z.number().int(),
    shift_type: z.string().max(100),
    start_at: z.number().int(),
    end_at: z.number().int(),
    break_minutes: z.number().int().nonnegative(),
    total_hours: z.number().nonnegative(),
    is_night: z.boolean(),
    overtime_hours: z.number().nonnegative(),
    allowance: z.number().nonnegative(),
    notes: z.string().max(20_000).default(""),
    status: z.enum(["scheduled", "completed", "cancelled"]),
});

export const placementSchema = z.object({
    ...baseFields,
    institution: z.string().max(200),
    facility: z.string().max(200),
    department: z.string().max(200),
    ward: z.string().max(200),
    supervisor: z.string().max(200),
    start_date: z.number().int(),
    end_date: z.number().int(),
    required_hours: z.number().nonnegative(),
    completed_hours: z.number().nonnegative(),
    objectives: z.string().max(20_000).default(""),
    notes: z.string().max(20_000).default(""),
    status: z.enum(["upcoming", "active", "completed", "cancelled"]),
});

export const clinicalLogSchema = z.object({
    ...baseFields,
    title: z.string().min(1).max(500),
    category: z.string().max(100),
    competency: z.string().max(200),
    activity_date: z.number().int(),
    facility: z.string().max(200),
    department: z.string().max(200),
    experience_level: z.enum(["observed", "assisted", "supervised", "independent"]),
    description: z.string().max(20_000).default(""),
    reflection: z.string().max(20_000).default(""),
    learning_outcome: z.string().max(20_000).default(""),
    supervisor_name: z.string().max(200).nullable(),
    verification: z.enum(["self", "supervisor_confirmed", "institution_verified"]),
    reference: z.string().max(500).nullable(),
});

export const noteSchema = z.object({
    ...baseFields,
    title: z.string().min(1).max(500),
    body: z.string().max(200_000).default(""),
    folder: z.string().max(100),
    tags: z.array(z.string().max(50)).max(50),
    pinned: z.boolean(),
    favourite: z.boolean(),
    archived: z.boolean(),
});

export const goalSchema = z.object({
    ...baseFields,
    title: z.string().min(1).max(500),
    description: z.string().max(20_000).default(""),
    category: z.string().max(100),
    start_date: z.number().int(),
    target_date: z.number().int().nullable(),
    progress: z.number().min(0).max(100),
    milestones: z.array(z.object({
        id: z.string(),
        label: z.string().max(200),
        done: z.boolean(),
    })).max(100),
    status: z.enum(["active", "completed", "overdue", "cancelled"]),
    completed_at: z.number().int().nullable(),
});

export const leaveSchema = z.object({
    ...baseFields,
    category: z.string().max(100),
    start_date: z.number().int(),
    end_date: z.number().int(),
    days: z.number().nonnegative(),
    balance_before: z.number().nullable(),
    balance_after: z.number().nullable(),
    notes: z.string().max(20_000).default(""),
});

export const documentSchema = z.object({
    ...baseFields,
    title: z.string().min(1).max(500),
    category: z.string().max(100),
    issue_date: z.number().int().nullable(),
    expiry_date: z.number().int().nullable(),
    issuer: z.string().max(200),
    notes: z.string().max(20_000).default(""),
    attachment_blob_id: z.string().uuid().nullable(),
    attachment_mime: z.string().max(200).nullable(),
    attachment_size: z.number().int().nonnegative().nullable(),
});

export const financeSchema = z.object({
    ...baseFields,
    kind: z.enum(["income", "expense"]),
    category: z.string().max(100),
    amount: z.number().nonnegative(),
    currency: z.string().length(3),
    entry_date: z.number().int(),
    notes: z.string().max(20_000).default(""),
    source_shift_id: z.string().uuid().nullable(),
});

export const reminderSchema = z.object({
    ...baseFields,
    title: z.string().min(1).max(500),
    remind_at: z.number().int(),
    repeat: z.string().max(100).nullable(),
    snoozed_until: z.number().int().nullable(),
    dismissed: z.boolean(),
    completed: z.boolean(),
    source_entity: z.string().max(100).nullable(),
    source_id: z.string().uuid().nullable(),
});

// ── Export map: entity_type → zod schema ────────────────────
export const schemasByType = {
    task: taskSchema,
    event: eventSchema,
    shift: shiftSchema,
    placement: placementSchema,
    clinical_log: clinicalLogSchema,
    note: noteSchema,
    goal: goalSchema,
    leave: leaveSchema,
    document: documentSchema,
    finance: financeSchema,
    reminder: reminderSchema,
} as const;

export type EntityType = keyof typeof schemasByType;