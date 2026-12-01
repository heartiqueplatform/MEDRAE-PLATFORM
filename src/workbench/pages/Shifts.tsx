// src/workbench/pages/Shifts.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Shift } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    ChevronLeft, ChevronRight, Plus, Clock, Moon, Trash2,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SheetPanel, SheetField, SheetGrid, SheetFooter } from "../components/SheetPanel";
import {
    CARD, CARD_HERO, BTN_PRIMARY, BTN_SOFT, BTN_GHOST, BTN_DANGER,
    LABEL, H1, INPUT, TEXTAREA,
} from "../ui/tokens";

const SHIFT_TYPES = [
    { key: "day", label: "Day" },
    { key: "morning", label: "Morning" },
    { key: "evening", label: "Evening" },
    { key: "night", label: "Night" },
    { key: "double", label: "Double" },
    { key: "on_call", label: "On-call" },
    { key: "custom", label: "Custom" },
];

function computeHours(startAt: number, endAt: number, breakMinutes: number): number {
    let ms = endAt - startAt;
    if (ms < 0) ms += 24 * 60 * 60 * 1000;
    const grossHours = ms / (1000 * 60 * 60);
    return Math.max(0, grossHours - breakMinutes / 60);
}

function startOfDay(d: Date): number {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
}

function timeToMs(baseMs: number, hhmm: string): number {
    const [h, m] = hhmm.split(":").map(Number);
    const d = new Date(baseMs);
    d.setHours(h || 0, m || 0, 0, 0);
    return d.getTime();
}

function msToTime(ms: number): string {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type FormState = {
    facility: string;
    department: string;
    shift_date: string;
    shift_type: string;
    start_time: string;
    end_time: string;
    break_minutes: string;
    is_night: boolean;
    overtime_hours: string;
    allowance: string;
    notes: string;
    status: "scheduled" | "completed" | "cancelled";
};

const todayInput = () => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const emptyForm = (): FormState => ({
    facility: "",
    department: "",
    shift_date: todayInput(),
    shift_type: "day",
    start_time: "08:00",
    end_time: "20:00",
    break_minutes: "60",
    is_night: false,
    overtime_hours: "0",
    allowance: "0",
    notes: "",
    status: "scheduled",
});

export default function ShiftsPage() {
    const { user } = useAuth();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [cursor, setCursor] = useState(() => {
        const d = new Date();
        return { year: d.getFullYear(), month: d.getMonth() };
    });
    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<Shift | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<Shift | null>(null);

    const monthStart = new Date(cursor.year, cursor.month, 1).getTime();
    const monthEnd = new Date(cursor.year, cursor.month + 1, 1).getTime();

    const shifts = useLiveQuery(
        () =>
            uid
                ? db.shifts
                    .where("user_id")
                    .equals(uid)
                    .filter(
                        (s) =>
                            !s.deleted_at &&
                            s.shift_date >= monthStart &&
                            s.shift_date < monthEnd,
                    )
                    .toArray()
                    .then((rows) => rows.sort((a, b) => a.start_at - b.start_at))
                : Promise.resolve([]),
        [uid, monthStart, monthEnd],
    ) ?? [];

    const totals = useMemo(() => {
        let hours = 0, nights = 0, overtime = 0, allowance = 0;
        for (const s of shifts) {
            hours += s.total_hours;
            if (s.is_night) nights += 1;
            overtime += s.overtime_hours;
            allowance += s.allowance;
        }
        return { hours, nights, overtime, allowance };
    }, [shifts]);

    function openNew() {
        setEditing(null);
        setForm(emptyForm());
        setEditorOpen(true);
    }

    function openEdit(s: Shift) {
        setEditing(s);
        setForm({
            facility: s.facility,
            department: s.department,
            shift_date: new Date(s.shift_date).toISOString().slice(0, 10),
            shift_type: s.shift_type,
            start_time: msToTime(s.start_at),
            end_time: msToTime(s.end_at),
            break_minutes: String(s.break_minutes),
            is_night: s.is_night,
            overtime_hours: String(s.overtime_hours),
            allowance: String(s.allowance),
            notes: s.notes,
            status: s.status,
        });
        setEditorOpen(true);
    }

    async function handleSave() {
        if (!uid) return;
        if (!form.shift_date || !form.start_time || !form.end_time) return;
        const dayMs = new Date(`${form.shift_date}T00:00:00`).getTime();
        const startAt = timeToMs(dayMs, form.start_time);
        let endAt = timeToMs(dayMs, form.end_time);
        if (endAt <= startAt) endAt += 24 * 60 * 60 * 1000;
        const breakMin = Math.max(0, parseInt(form.break_minutes || "0", 10) || 0);
        const totalHours = computeHours(startAt, endAt, breakMin);
        const overtime = Math.max(0, parseFloat(form.overtime_hours || "0") || 0);
        const allowance = Math.max(0, parseFloat(form.allowance || "0") || 0);

        setBusy(true);
        try {
            const payload = {
                facility: form.facility.trim(),
                department: form.department.trim(),
                shift_date: startOfDay(new Date(dayMs)),
                shift_type: form.shift_type,
                start_at: startAt,
                end_at: endAt,
                break_minutes: breakMin,
                total_hours: totalHours,
                is_night: form.is_night,
                overtime_hours: overtime,
                allowance,
                notes: form.notes,
                status: form.status,
            };
            if (editing) {
                await updateRecord("shift", editing.id, payload);
            } else {
                await createRecord("shift", uid, payload);
            }
            setEditorOpen(false);
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete() {
        if (!confirmDelete) return;
        setBusy(true);
        try {
            await softDeleteRecord("shift", confirmDelete.id);
            setConfirmDelete(null);
        } finally {
            setBusy(false);
        }
    }

    const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(
        undefined, { month: "long", year: "numeric" },
    );

    const previewHours = (() => {
        if (!form.shift_date || !form.start_time || !form.end_time) return 0;
        const dayMs = new Date(`${form.shift_date}T00:00:00`).getTime();
        const start = timeToMs(dayMs, form.start_time);
        let end = timeToMs(dayMs, form.end_time);
        if (end <= start) end += 24 * 60 * 60 * 1000;
        const bm = parseInt(form.break_minutes || "0", 10) || 0;
        return computeHours(start, end, bm);
    })();

    return (
        <div className="space-y-5 px-4 md:px-6 pb-24">
            {/* header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-0.5">
                    <button
                        onClick={() =>
                            setCursor((c) => {
                                const m = c.month - 1;
                                return m < 0
                                    ? { year: c.year - 1, month: 11 }
                                    : { year: c.year, month: m };
                            })
                        }
                        className={BTN_GHOST}
                        aria-label="Previous month"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-semibold tracking-tight min-w-[140px] text-center">
                        {monthLabel}
                    </span>
                    <button
                        onClick={() =>
                            setCursor((c) => {
                                const m = c.month + 1;
                                return m > 11
                                    ? { year: c.year + 1, month: 0 }
                                    : { year: c.year, month: m };
                            })
                        }
                        className={BTN_GHOST}
                        aria-label="Next month"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>
                </div>
                <button
                    onClick={openNew}
                    className={`${BTN_PRIMARY} px-3.5 inline-flex items-center gap-1.5 text-sm`}
                >
                    <Plus className="h-4 w-4" /> New
                </button>
            </div>

            {/* summary hero */}
            <div className={`${CARD_HERO} p-5`}>
                <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                        ["Hours", totals.hours.toFixed(1), ""],
                        ["Nights", String(totals.nights), ""],
                        ["Overtime", totals.overtime.toFixed(1), "h"],
                        ["Allowance", totals.allowance.toFixed(0), ""],
                    ].map(([label, value, suffix]) => (
                        <div key={label}>
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/70 mb-1.5">
                                {label}
                            </p>
                            <p className="text-xl font-semibold tracking-tight tabular-nums leading-none">
                                {value}
                                {suffix && (
                                    <span className="text-sm text-muted-foreground ml-0.5">{suffix}</span>
                                )}
                            </p>
                        </div>
                    ))}
                </div>
            </div>

            {/* shifts list */}
            {shifts.length === 0 ? (
                <EmptyState
                    icon={Clock}
                    title="No shifts this month"
                    description="Tap New to record your first shift."
                    actionLabel="Record shift"
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-2.5">
                    {shifts.map((s) => {
                        const d = new Date(s.shift_date);
                        return (
                            <div
                                key={s.id}
                                className={`${CARD} group overflow-hidden transition-all active:scale-[0.995]`}
                            >
                                <div className="flex items-start gap-3 p-3.5">
                                    {/* date block */}
                                    <div className="flex flex-col items-center justify-center shrink-0 w-10 pt-0.5">
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground/70">
                                            {d.toLocaleDateString(undefined, { month: "short" })}
                                        </span>
                                        <span className="text-lg font-semibold leading-none tabular-nums mt-0.5">
                                            {d.getDate()}
                                        </span>
                                    </div>

                                    {/* body */}
                                    <button
                                        onClick={() => openEdit(s)}
                                        className="flex-1 min-w-0 text-left"
                                    >
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <p className="text-sm font-medium truncate capitalize">
                                                {s.shift_type.replace("_", " ")}
                                                {s.department && <> · {s.department}</>}
                                            </p>
                                            {s.is_night && (
                                                <Moon className="h-3 w-3 text-indigo-500 dark:text-indigo-400 shrink-0" />
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums truncate">
                                            {msToTime(s.start_at)} – {msToTime(s.end_at)}
                                            {" · "}
                                            {s.total_hours.toFixed(1)}h
                                            {s.facility && <> · {s.facility}</>}
                                        </p>
                                    </button>

                                    {/* delete */}
                                    <button
                                        onClick={() => setConfirmDelete(s)}
                                        aria-label="Delete shift"
                                        className={`${BTN_DANGER} mt-0.5 opacity-60 md:opacity-0 md:group-hover:opacity-100 transition-opacity`}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* editor sheet */}
            <SheetPanel
                open={editorOpen}
                onOpenChange={setEditorOpen}
                title={editing ? "Edit shift" : "Record shift"}
                description={editing ? "Update the details below." : "Log a shift and its hours."}
                footer={
                    <SheetFooter>
                        <button
                            onClick={() => setEditorOpen(false)}
                            className={`${BTN_SOFT} flex-1 text-sm`}
                            disabled={busy}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            className={`${BTN_PRIMARY} flex-[1.5] text-sm disabled:opacity-50`}
                            disabled={busy}
                        >
                            {busy ? "Saving…" : editing ? "Save changes" : "Record shift"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pt-1">
                    <SheetGrid>
                        <SheetField label="Facility">
                            <Input
                                value={form.facility}
                                onChange={(e) => setForm((f) => ({ ...f, facility: e.target.value }))}
                                placeholder="Hospital"
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Department">
                            <Input
                                value={form.department}
                                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                                placeholder="Ward"
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetField label="Date">
                        <Input
                            type="date"
                            value={form.shift_date}
                            onChange={(e) => setForm((f) => ({ ...f, shift_date: e.target.value }))}
                            className={INPUT}
                        />
                    </SheetField>

                    <SheetField label="Shift type">
                        <Select
                            value={form.shift_type}
                            onValueChange={(v) => setForm((f) => ({
                                ...f,
                                shift_type: v,
                                is_night: v === "night" ? true : f.is_night,
                            }))}
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {SHIFT_TYPES.map((t) => (
                                    <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Start">
                            <Input
                                type="time"
                                value={form.start_time}
                                onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="End">
                            <Input
                                type="time"
                                value={form.end_time}
                                onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    {/* computed hours preview */}
                    <div className="rounded-2xl bg-muted/40 px-4 py-3 flex items-center justify-between">
                        <span className="text-[11px] font-medium text-muted-foreground">
                            Computed hours
                        </span>
                        <span className="text-base font-semibold tabular-nums tracking-tight">
                            {previewHours.toFixed(1)}
                            <span className="text-xs text-muted-foreground ml-0.5">h</span>
                        </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                        <SheetField label="Break (min)">
                            <Input
                                type="number"
                                inputMode="numeric"
                                value={form.break_minutes}
                                onChange={(e) => setForm((f) => ({ ...f, break_minutes: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Overtime">
                            <Input
                                type="number"
                                inputMode="decimal"
                                step="0.25"
                                value={form.overtime_hours}
                                onChange={(e) => setForm((f) => ({ ...f, overtime_hours: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Allowance">
                            <Input
                                type="number"
                                inputMode="decimal"
                                value={form.allowance}
                                onChange={(e) => setForm((f) => ({ ...f, allowance: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                    </div>

                    {/* night toggle */}
                    <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, is_night: !f.is_night }))}
                        className="w-full flex items-center justify-between rounded-2xl bg-muted/40 px-4 py-3 transition-colors active:bg-muted/60"
                    >
                        <span className="flex items-center gap-2 text-sm font-medium">
                            <Moon className={`h-4 w-4 ${form.is_night ? "text-indigo-500 dark:text-indigo-400" : "text-muted-foreground"}`} />
                            Night shift
                        </span>
                        <span
                            className={`relative h-6 w-10 rounded-full transition-colors ${form.is_night ? "bg-primary" : "bg-muted-foreground/30"
                                }`}
                        >
                            <span
                                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${form.is_night ? "translate-x-[18px]" : "translate-x-0.5"
                                    }`}
                            />
                        </span>
                    </button>

                    <SheetField label="Status">
                        <Select
                            value={form.status}
                            onValueChange={(v) => setForm((f) => ({
                                ...f, status: v as FormState["status"],
                            }))}
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="scheduled">Scheduled</SelectItem>
                                <SelectItem value="completed">Completed</SelectItem>
                                <SelectItem value="cancelled">Cancelled</SelectItem>
                            </SelectContent>
                        </Select>
                    </SheetField>

                    <SheetField label="Notes" hint="Optional">
                        <Textarea
                            value={form.notes}
                            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                            placeholder="Anything worth remembering…"
                            rows={2}
                            className={TEXTAREA}
                        />
                    </SheetField>
                </div>
            </SheetPanel>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this shift?"
                description="Removes it from this month's records."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}