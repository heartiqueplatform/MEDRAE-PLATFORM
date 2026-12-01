// src/workbench/pages/Shifts.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Shift } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    ChevronLeft, ChevronRight, Plus, Clock, Moon, Trash2, Banknote,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

const SHIFT_TYPES = [
    { key: "day", label: "Day" },
    { key: "morning", label: "Morning" },
    { key: "evening", label: "Evening" },
    { key: "night", label: "Night" },
    { key: "double", label: "Double" },
    { key: "on_call", label: "On-call" },
    { key: "custom", label: "Custom" },
];

// Compute total paid hours; handles midnight crossing and unpaid breaks.
function computeHours(startAt: number, endAt: number, breakMinutes: number): number {
    let ms = endAt - startAt;
    if (ms < 0) ms += 24 * 60 * 60 * 1000; // crossed midnight
    const grossHours = ms / (1000 * 60 * 60);
    return Math.max(0, grossHours - breakMinutes / 60);
}

function startOfDay(d: Date): number {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
}

// "HH:MM" strings ↔ epoch ms for a given base day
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
    shift_date: string; // yyyy-mm-dd
    shift_type: string;
    start_time: string; // HH:MM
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
    const { toast } = useToast();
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

    // ── summary numbers ─────────────────────────────────────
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
        if (!form.shift_date || !form.start_time || !form.end_time) {
            toast({ title: "Fill in date and times", variant: "destructive" });
            return;
        }
        const dayMs = new Date(`${form.shift_date}T00:00:00`).getTime();
        const startAt = timeToMs(dayMs, form.start_time);
        let endAt = timeToMs(dayMs, form.end_time);
        if (endAt <= startAt) endAt += 24 * 60 * 60 * 1000; // crossed midnight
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
            toast({ title: editing ? "Shift updated" : "Shift recorded" });
        } catch (err: any) {
            toast({
                title: "Could not save",
                description: err?.message ?? "Try again.",
                variant: "destructive",
            });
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
            toast({ title: "Shift deleted" });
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
        <div className="space-y-4">
            {/* header */}
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                    <Button
                        variant="ghost" size="icon" className="h-8 w-8 rounded-lg"
                        onClick={() =>
                            setCursor((c) => {
                                const m = c.month - 1;
                                return m < 0
                                    ? { year: c.year - 1, month: 11 }
                                    : { year: c.year, month: m };
                            })
                        }
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm font-semibold min-w-[140px] text-center">
                        {monthLabel}
                    </span>
                    <Button
                        variant="ghost" size="icon" className="h-8 w-8 rounded-lg"
                        onClick={() =>
                            setCursor((c) => {
                                const m = c.month + 1;
                                return m > 11
                                    ? { year: c.year + 1, month: 0 }
                                    : { year: c.year, month: m };
                            })
                        }
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
                <Button onClick={openNew} size="sm" className="rounded-xl h-9">
                    <Plus className="h-4 w-4 mr-1" /> New
                </Button>
            </div>

            {/* summary */}
            <Card className="rounded-2xl">
                <CardContent className="p-4">
                    <div className="grid grid-cols-4 gap-2 text-center">
                        <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Hours</p>
                            <p className="text-lg font-semibold tabular-nums">
                                {totals.hours.toFixed(1)}
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Nights</p>
                            <p className="text-lg font-semibold tabular-nums">{totals.nights}</p>
                        </div>
                        <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Overtime</p>
                            <p className="text-lg font-semibold tabular-nums">
                                {totals.overtime.toFixed(1)}h
                            </p>
                        </div>
                        <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Allowance</p>
                            <p className="text-lg font-semibold tabular-nums">
                                {totals.allowance.toFixed(0)}
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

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
                <div className="space-y-2">
                    {shifts.map((s) => {
                        const d = new Date(s.shift_date);
                        return (
                            <Card key={s.id} className="rounded-xl">
                                <div className="flex items-start gap-3 p-3">
                                    <div className="flex flex-col items-center justify-center shrink-0 w-10">
                                        <span className="text-[10px] uppercase text-muted-foreground">
                                            {d.toLocaleDateString(undefined, { month: "short" })}
                                        </span>
                                        <span className="text-lg font-semibold leading-none">
                                            {d.getDate()}
                                        </span>
                                    </div>
                                    <button onClick={() => openEdit(s)} className="flex-1 min-w-0 text-left">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="text-sm font-medium truncate capitalize">
                                                {s.shift_type.replace("_", " ")}
                                                {s.department && <> · {s.department}</>}
                                            </p>
                                            {s.is_night && (
                                                <Moon className="h-3 w-3 text-indigo-500 shrink-0" />
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-0.5">
                                            {msToTime(s.start_at)} – {msToTime(s.end_at)} ·{" "}
                                            {s.total_hours.toFixed(1)}h
                                            {s.facility && <> · {s.facility}</>}
                                        </p>
                                    </button>
                                    <button
                                        onClick={() => setConfirmDelete(s)}
                                        aria-label="Delete shift"
                                        className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* editor */}
            <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
                <DialogContent className="rounded-2xl max-w-md max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {editing ? "Edit shift" : "Record shift"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label htmlFor="s-fac" className="text-xs">Facility</Label>
                                <Input
                                    id="s-fac" value={form.facility}
                                    onChange={(e) => setForm((f) => ({ ...f, facility: e.target.value }))}
                                    placeholder="Hospital"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label htmlFor="s-dept" className="text-xs">Department</Label>
                                <Input
                                    id="s-dept" value={form.department}
                                    onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                                    placeholder="Ward"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div>
                            <Label htmlFor="s-date" className="text-xs">Date</Label>
                            <Input
                                id="s-date" type="date" value={form.shift_date}
                                onChange={(e) => setForm((f) => ({ ...f, shift_date: e.target.value }))}
                                className="mt-1 h-10 rounded-xl"
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Shift type</Label>
                            <Select
                                value={form.shift_type}
                                onValueChange={(v) => setForm((f) => ({
                                    ...f,
                                    shift_type: v,
                                    is_night: v === "night" ? true : f.is_night,
                                }))}
                            >
                                <SelectTrigger className="mt-1 h-10 rounded-xl">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {SHIFT_TYPES.map((t) => (
                                        <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label htmlFor="s-start" className="text-xs">Start</Label>
                                <Input
                                    id="s-start" type="time" value={form.start_time}
                                    onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label htmlFor="s-end" className="text-xs">End</Label>
                                <Input
                                    id="s-end" type="time" value={form.end_time}
                                    onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div className="rounded-xl bg-muted/60 px-3 py-2 text-xs flex items-center justify-between">
                            <span className="text-muted-foreground">Computed hours</span>
                            <span className="font-semibold tabular-nums">{previewHours.toFixed(1)}h</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <Label htmlFor="s-break" className="text-xs">Break (min)</Label>
                                <Input
                                    id="s-break" type="number" inputMode="numeric" value={form.break_minutes}
                                    onChange={(e) => setForm((f) => ({ ...f, break_minutes: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label htmlFor="s-ot" className="text-xs">Overtime (h)</Label>
                                <Input
                                    id="s-ot" type="number" inputMode="decimal" step="0.25" value={form.overtime_hours}
                                    onChange={(e) => setForm((f) => ({ ...f, overtime_hours: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label htmlFor="s-allow" className="text-xs">Allowance</Label>
                                <Input
                                    id="s-allow" type="number" inputMode="decimal" value={form.allowance}
                                    onChange={(e) => setForm((f) => ({ ...f, allowance: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <input
                                id="s-night" type="checkbox" checked={form.is_night}
                                onChange={(e) => setForm((f) => ({ ...f, is_night: e.target.checked }))}
                                className="h-4 w-4 rounded accent-primary"
                            />
                            <Label htmlFor="s-night" className="text-xs cursor-pointer">
                                Night shift
                            </Label>
                        </div>
                        <div>
                            <Label className="text-xs">Status</Label>
                            <Select
                                value={form.status}
                                onValueChange={(v) => setForm((f) => ({
                                    ...f, status: v as FormState["status"],
                                }))}
                            >
                                <SelectTrigger className="mt-1 h-10 rounded-xl">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="scheduled">Scheduled</SelectItem>
                                    <SelectItem value="completed">Completed</SelectItem>
                                    <SelectItem value="cancelled">Cancelled</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <Label htmlFor="s-notes" className="text-xs">Notes</Label>
                            <Textarea
                                id="s-notes" value={form.notes}
                                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                                placeholder="Optional"
                                rows={2}
                                className="mt-1 rounded-xl resize-none"
                            />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline" onClick={() => setEditorOpen(false)}
                            className="rounded-xl h-10" disabled={busy}
                        >
                            Cancel
                        </Button>
                        <Button onClick={handleSave} className="rounded-xl h-10" disabled={busy}>
                            {busy ? "Saving…" : editing ? "Save" : "Record shift"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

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