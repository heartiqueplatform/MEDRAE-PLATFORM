// src/workbench/exports/csv.ts
// Pure-CSV serialiser. No dependencies.
import type { Task, Shift, FinanceEntry, ClinicalLog, CalendarEvent } from "../db/schema";

function cell(v: unknown): string {
    if (v === null || v === undefined) return "";
    const s = String(v);
    if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
}

function toCsv(rows: Record<string, unknown>[], headers?: string[]): string {
    if (rows.length === 0) return "";
    const cols = headers ?? Object.keys(rows[0]);
    const lines = [cols.join(",")];
    for (const r of rows) {
        lines.push(cols.map((c) => cell(r[c])).join(","));
    }
    return lines.join("\n");
}

export function downloadTextFile(content: string, filename: string, mime = "text/csv") {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

export function tasksToCsv(tasks: Task[]): string {
    return toCsv(
        tasks.map((t) => ({
            title: t.title,
            description: t.description,
            status: t.status,
            priority: t.priority,
            category: t.category,
            tags: t.tags.join("; "),
            due_at: t.due_at ? new Date(t.due_at).toISOString() : "",
            created_at: new Date(t.created_at).toISOString(),
            completed_at: t.completed_at ? new Date(t.completed_at).toISOString() : "",
        })),
        ["title", "description", "status", "priority", "category", "tags", "due_at", "created_at", "completed_at"],
    );
}

export function shiftsToCsv(shifts: Shift[]): string {
    return toCsv(
        shifts.map((s) => ({
            date: new Date(s.shift_date).toISOString().slice(0, 10),
            facility: s.facility,
            department: s.department,
            type: s.shift_type,
            start: new Date(s.start_at).toISOString(),
            end: new Date(s.end_at).toISOString(),
            break_minutes: s.break_minutes,
            total_hours: s.total_hours.toFixed(2),
            night: s.is_night ? "yes" : "no",
            overtime_hours: s.overtime_hours,
            allowance: s.allowance,
            status: s.status,
            notes: s.notes,
        })),
        ["date", "facility", "department", "type", "start", "end", "break_minutes", "total_hours", "night", "overtime_hours", "allowance", "status", "notes"],
    );
}

export function financeToCsv(entries: FinanceEntry[]): string {
    return toCsv(
        entries.map((e) => ({
            date: new Date(e.entry_date).toISOString().slice(0, 10),
            kind: e.kind,
            category: e.category,
            amount: e.amount,
            currency: e.currency,
            notes: e.notes,
        })),
        ["date", "kind", "category", "amount", "currency", "notes"],
    );
}

export function clinicalLogToCsv(logs: ClinicalLog[]): string {
    return toCsv(
        logs.map((l) => ({
            date: new Date(l.activity_date).toISOString().slice(0, 10),
            title: l.title,
            category: l.category,
            competency: l.competency,
            level: l.experience_level,
            facility: l.facility,
            department: l.department,
            description: l.description,
            reflection: l.reflection,
            learning_outcome: l.learning_outcome,
            verification: l.verification,
        })),
        ["date", "title", "category", "competency", "level", "facility", "department", "description", "reflection", "learning_outcome", "verification"],
    );
}

export function eventsToCsv(events: CalendarEvent[]): string {
    return toCsv(
        events.map((e) => ({
            title: e.title,
            category: e.category,
            start: new Date(e.start_at).toISOString(),
            end: new Date(e.end_at).toISOString(),
            location: e.location,
            all_day: e.all_day ? "yes" : "no",
            description: e.description,
        })),
        ["title", "category", "start", "end", "location", "all_day", "description"],
    );
}