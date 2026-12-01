// src/workbench/pages/Calendar.tsx
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import {
    db,
    type CalendarEvent,
    type Shift,
    type Task,
    type Goal,
    type WorkbenchDocument,
    type Reminder,
} from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Card } from "@/components/ui/card";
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
    ChevronLeft, ChevronRight, Plus, Calendar as CalendarIcon, Trash2,
    CheckSquare, Target, FileText, Bell, Clock, Check,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

// ── event categories ────────────────────────────────────────
const CATEGORIES = [
    { key: "placement", label: "Clinical placement", color: "#3b82f6" },
    { key: "shift", label: "Hospital duty", color: "#6366f1" },
    { key: "exam", label: "Examination", color: "#ef4444" },
    { key: "assignment", label: "Assignment", color: "#f59e0b" },
    { key: "cpd", label: "CPD session", color: "#10b981" },
    { key: "interview", label: "Interview", color: "#8b5cf6" },
    { key: "appointment", label: "Personal appointment", color: "#ec4899" },
    { key: "training", label: "Training", color: "#14b8a6" },
    { key: "leave", label: "Leave period", color: "#64748b" },
    { key: "other", label: "Other", color: "#94a3b8" },
];

const colorFor = (cat: string) =>
    CATEGORIES.find((c) => c.key === cat)?.color || "#94a3b8";

// Fixed colours for non-event kinds
const KIND_COLOR = {
    task: "#a855f7",      // purple
    goal: "#0ea5e9",      // sky
    document: "#eab308",  // amber (expiry)
    reminder: "#ef4444",  // rose
    shiftDay: "#f59e0b",  // amber
    shiftNight: "#6366f1",// indigo
};

function hexWithAlpha(hex: string, alpha: number): string {
    const cleaned = (hex || "").replace("#", "").trim();
    if (!/^[0-9a-f]{3,6}$/i.test(cleaned)) {
        return `rgba(100,116,139,${alpha})`;
    }
    const full =
        cleaned.length === 3
            ? cleaned.split("").map((c) => c + c).join("")
            : cleaned;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}

const shiftColor = (s: { is_night: boolean }) =>
    s.is_night ? KIND_COLOR.shiftNight : KIND_COLOR.shiftDay;

// ── date helpers ────────────────────────────────────────────
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const endOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 1);
const addDays = (d: Date, n: number) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
};
const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

function toLocalInput(ms: number | null): string {
    if (!ms) return "";
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string): number | null {
    if (!v) return null;
    const ms = new Date(v).getTime();
    return Number.isFinite(ms) ? ms : null;
}

// ── unified day item type ───────────────────────────────────
type DayItem = {
    key: string;
    kind: "event" | "shift" | "task" | "goal" | "document" | "reminder";
    color: string;
    start: number;
    payload: CalendarEvent | Shift | Task | Goal | WorkbenchDocument | Reminder;
};

// ── form state ──────────────────────────────────────────────
type FormState = {
    title: string;
    description: string;
    category: string;
    start_at: string;
    end_at: string;
    all_day: boolean;
    location: string;
};

const emptyForm = (): FormState => {
    const now = new Date();
    now.setMinutes(0, 0, 0);
    now.setHours(now.getHours() + 1);
    const later = new Date(now);
    later.setHours(later.getHours() + 1);
    return {
        title: "",
        description: "",
        category: "other",
        start_at: toLocalInput(now.getTime()),
        end_at: toLocalInput(later.getTime()),
        all_day: false,
        location: "",
    };
};

// ── component ───────────────────────────────────────────────
export default function CalendarPage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const navigate = useNavigate();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
    const [view, setView] = useState<"month" | "agenda">("month");
    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<CalendarEvent | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<CalendarEvent | null>(null);

    const monthStart = cursor.getTime();
    const monthEnd = endOfMonth(cursor).getTime();
    const now = Date.now();

    // ── month-scoped queries ────────────────────────────────
    const monthEvents = useLiveQuery(
        () =>
            uid
                ? db.events
                    .where("user_id").equals(uid)
                    .filter((e) => !e.deleted_at && e.start_at < monthEnd && e.end_at > monthStart)
                    .toArray()
                : Promise.resolve([]),
        [uid, monthStart, monthEnd],
    ) ?? [];

    const monthShifts = useLiveQuery(
        () =>
            uid
                ? db.shifts
                    .where("user_id").equals(uid)
                    .filter((s) => !s.deleted_at && s.start_at < monthEnd && s.end_at > monthStart)
                    .toArray()
                : Promise.resolve([]),
        [uid, monthStart, monthEnd],
    ) ?? [];

    const monthTasks = useLiveQuery(
        () =>
            uid
                ? db.tasks
                    .where("user_id").equals(uid)
                    .filter(
                        (t) =>
                            !t.deleted_at &&
                            t.due_at !== null &&
                            t.due_at >= monthStart &&
                            t.due_at < monthEnd &&
                            t.status !== "cancelled",
                    )
                    .toArray()
                : Promise.resolve([]),
        [uid, monthStart, monthEnd],
    ) ?? [];

    const monthGoals = useLiveQuery(
        () =>
            uid
                ? db.goals
                    .where("user_id").equals(uid)
                    .filter(
                        (g) =>
                            !g.deleted_at &&
                            g.target_date !== null &&
                            g.target_date >= monthStart &&
                            g.target_date < monthEnd &&
                            g.status !== "cancelled",
                    )
                    .toArray()
                : Promise.resolve([]),
        [uid, monthStart, monthEnd],
    ) ?? [];

    const monthDocs = useLiveQuery(
        () =>
            uid
                ? db.documents
                    .where("user_id").equals(uid)
                    .filter(
                        (d) =>
                            !d.deleted_at &&
                            d.expiry_date !== null &&
                            d.expiry_date >= monthStart &&
                            d.expiry_date < monthEnd,
                    )
                    .toArray()
                : Promise.resolve([]),
        [uid, monthStart, monthEnd],
    ) ?? [];

    const monthReminders = useLiveQuery(
        () =>
            uid
                ? db.reminders
                    .where("user_id").equals(uid)
                    .filter(
                        (r) =>
                            !r.deleted_at &&
                            !r.dismissed &&
                            r.remind_at >= monthStart &&
                            r.remind_at < monthEnd,
                    )
                    .toArray()
                : Promise.resolve([]),
        [uid, monthStart, monthEnd],
    ) ?? [];

    // ── agenda: everything upcoming ─────────────────────────
    const upcomingUnified = useLiveQuery(
        async () => {
            if (!uid) return [] as DayItem[];
            const [evs, shs, ts, gs, ds, rs] = await Promise.all([
                db.events.where("user_id").equals(uid).filter((e) => !e.deleted_at && e.end_at >= now).toArray(),
                db.shifts.where("user_id").equals(uid).filter((s) => !s.deleted_at && s.end_at >= now).toArray(),
                db.tasks.where("user_id").equals(uid).filter((t) => !t.deleted_at && t.due_at !== null && t.due_at >= now && t.status !== "completed" && t.status !== "cancelled").toArray(),
                db.goals.where("user_id").equals(uid).filter((g) => !g.deleted_at && g.target_date !== null && g.target_date >= now && g.status !== "completed" && g.status !== "cancelled").toArray(),
                db.documents.where("user_id").equals(uid).filter((d) => !d.deleted_at && d.expiry_date !== null && d.expiry_date >= now).toArray(),
                db.reminders.where("user_id").equals(uid).filter((r) => !r.deleted_at && !r.dismissed && r.remind_at >= now).toArray(),
            ]);
            const rows: DayItem[] = [
                ...evs.map<DayItem>((e) => ({ key: `event-${e.id}`, kind: "event", color: e.color, start: e.start_at, payload: e })),
                ...shs.map<DayItem>((s) => ({ key: `shift-${s.id}`, kind: "shift", color: shiftColor(s), start: s.start_at, payload: s })),
                ...ts.map<DayItem>((t) => ({ key: `task-${t.id}`, kind: "task", color: KIND_COLOR.task, start: t.due_at!, payload: t })),
                ...gs.map<DayItem>((g) => ({ key: `goal-${g.id}`, kind: "goal", color: KIND_COLOR.goal, start: g.target_date!, payload: g })),
                ...ds.map<DayItem>((d) => ({ key: `doc-${d.id}`, kind: "document", color: KIND_COLOR.document, start: d.expiry_date!, payload: d })),
                ...rs.map<DayItem>((r) => ({ key: `rem-${r.id}`, kind: "reminder", color: KIND_COLOR.reminder, start: r.remind_at, payload: r })),
            ];
            return rows.sort((a, b) => a.start - b.start).slice(0, 50);
        },
        [uid, now],
    ) ?? [];

    // ── day items (used by grid + month list) ───────────────
    function dayItemsFor(day: Date): DayItem[] {
        const items: DayItem[] = [
            ...monthEvents
                .filter((e) => sameDay(new Date(e.start_at), day))
                .map<DayItem>((e) => ({ key: `event-${e.id}`, kind: "event", color: e.color, start: e.start_at, payload: e })),
            ...monthShifts
                .filter((s) => sameDay(new Date(s.start_at), day))
                .map<DayItem>((s) => ({ key: `shift-${s.id}`, kind: "shift", color: shiftColor(s), start: s.start_at, payload: s })),
            ...monthTasks
                .filter((t) => t.due_at && sameDay(new Date(t.due_at), day))
                .map<DayItem>((t) => ({ key: `task-${t.id}`, kind: "task", color: KIND_COLOR.task, start: t.due_at!, payload: t })),
            ...monthGoals
                .filter((g) => g.target_date && sameDay(new Date(g.target_date), day))
                .map<DayItem>((g) => ({ key: `goal-${g.id}`, kind: "goal", color: KIND_COLOR.goal, start: g.target_date!, payload: g })),
            ...monthDocs
                .filter((d) => d.expiry_date && sameDay(new Date(d.expiry_date), day))
                .map<DayItem>((d) => ({ key: `doc-${d.id}`, kind: "document", color: KIND_COLOR.document, start: d.expiry_date!, payload: d })),
            ...monthReminders
                .filter((r) => sameDay(new Date(r.remind_at), day))
                .map<DayItem>((r) => ({ key: `rem-${r.id}`, kind: "reminder", color: KIND_COLOR.reminder, start: r.remind_at, payload: r })),
        ];
        return items.sort((a, b) => a.start - b.start);
    }

    // ── grid cells ──────────────────────────────────────────
    const cells = useMemo(() => {
        const first = startOfMonth(cursor);
        const firstDow = (first.getDay() + 6) % 7;
        const gridStart = addDays(first, -firstDow);
        return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
    }, [cursor]);

    // ── open/close ──────────────────────────────────────────
    function openNew(prefill?: { date?: Date }) {
        setEditing(null);
        const base = emptyForm();
        if (prefill?.date) {
            const d = new Date(prefill.date);
            d.setHours(9, 0, 0, 0);
            const e = new Date(d);
            e.setHours(10, 0, 0, 0);
            base.start_at = toLocalInput(d.getTime());
            base.end_at = toLocalInput(e.getTime());
        }
        setForm(base);
        setEditorOpen(true);
    }

    function openEdit(ev: CalendarEvent) {
        setEditing(ev);
        setForm({
            title: ev.title,
            description: ev.description,
            category: ev.category,
            start_at: toLocalInput(ev.start_at),
            end_at: toLocalInput(ev.end_at),
            all_day: ev.all_day,
            location: ev.location,
        });
        setEditorOpen(true);
    }

    // Route taps by kind — cross-navigation for shifts/documents,
    // inline edit for events, quick complete for tasks.
    function handleItemTap(item: DayItem) {
        if (item.kind === "event") openEdit(item.payload as CalendarEvent);
        else if (item.kind === "shift") navigate("/workbench/shifts");
        else if (item.kind === "document") navigate("/workbench/documents");
        else if (item.kind === "goal") navigate("/workbench/goals");
        else if (item.kind === "task") navigate("/workbench/tasks");
        else if (item.kind === "reminder") navigate("/workbench/tasks");
    }

    async function handleQuickCompleteTask(item: DayItem) {
        if (item.kind !== "task") return;
        const t = item.payload as Task;
        await updateRecord("task", t.id, {
            status: t.status === "completed" ? "not_started" : "completed",
            completed_at: t.status === "completed" ? null : Date.now(),
        });
    }

    // ── save/delete for events ──────────────────────────────
    async function handleSave() {
        if (!form.title.trim()) {
            toast({ title: "Title required", variant: "destructive" });
            return;
        }
        const start = fromLocalInput(form.start_at);
        const end = fromLocalInput(form.end_at) ?? start;
        if (start === null || end === null) {
            toast({ title: "Pick start and end times", variant: "destructive" });
            return;
        }
        if (end < start) {
            toast({ title: "End must be after start", variant: "destructive" });
            return;
        }
        if (!uid) return;
        setBusy(true);
        try {
            const payload = {
                title: form.title.trim(),
                description: form.description,
                category: form.category,
                color: colorFor(form.category),
                start_at: start,
                end_at: end,
                all_day: form.all_day,
                location: form.location,
                recurrence: null,
                reminder_at: null,
            };
            if (editing) {
                await updateRecord("event", editing.id, payload);
            } else {
                await createRecord("event", uid, payload);
            }
            setEditorOpen(false);
            toast({ title: editing ? "Event updated" : "Event created" });
        } catch (err: any) {
            toast({ title: "Could not save", description: err?.message ?? "Try again.", variant: "destructive" });
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete() {
        if (!confirmDelete) return;
        setBusy(true);
        try {
            await softDeleteRecord("event", confirmDelete.id);
            setConfirmDelete(null);
            toast({ title: "Event deleted" });
        } finally {
            setBusy(false);
        }
    }

    // ── render ──────────────────────────────────────────────
    const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const today = new Date();
    const nothingInMonth =
        monthEvents.length === 0 && monthShifts.length === 0 &&
        monthTasks.length === 0 && monthGoals.length === 0 &&
        monthDocs.length === 0 && monthReminders.length === 0;

    return (
        <div className="space-y-4">
            {/* header */}
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                    <Button
                        variant="ghost" size="icon" className="h-8 w-8 rounded-lg"
                        onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm font-semibold min-w-[140px] text-center">{monthLabel}</span>
                    <Button
                        variant="ghost" size="icon" className="h-8 w-8 rounded-lg"
                        onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
                <Button onClick={() => openNew()} size="sm" className="rounded-xl h-9">
                    <Plus className="h-4 w-4 mr-1" /> New
                </Button>
            </div>

            {/* view switch */}
            <div className="flex gap-1 p-0.5 rounded-xl bg-muted">
                {(["month", "agenda"] as const).map((v) => (
                    <button
                        key={v}
                        onClick={() => setView(v)}
                        className={`flex-1 text-xs font-medium py-1.5 rounded-lg transition-colors ${view === v ? "bg-background shadow-sm" : "text-muted-foreground"
                            }`}
                    >
                        {v === "month" ? "Month" : "Agenda"}
                    </button>
                ))}
            </div>

            {/* legend */}
            <div className="flex flex-wrap gap-2 text-[10px] text-muted-foreground">
                {[
                    ["Event", "from events"],
                    ["Shift", KIND_COLOR.shiftDay],
                    ["Task", KIND_COLOR.task],
                    ["Goal", KIND_COLOR.goal],
                    ["Expiry", KIND_COLOR.document],
                    ["Reminder", KIND_COLOR.reminder],
                ].map(([label, c], i) => (
                    <span key={i} className="flex items-center gap-1">
                        <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: typeof c === "string" && c.startsWith("#") ? c : "#94a3b8" }}
                        />
                        {label}
                    </span>
                ))}
            </div>

            {/* month grid */}
            {view === "month" && (
                <Card className="rounded-2xl overflow-hidden">
                    <div className="grid grid-cols-7 text-[10px] text-muted-foreground border-b border-border/50">
                        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                            <div key={d} className="py-1.5 text-center font-medium">{d}</div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7">
                        {cells.map((day, i) => {
                            const inMonth = day.getMonth() === cursor.getMonth();
                            const isToday = sameDay(day, today);
                            const dayItems = dayItemsFor(day);
                            const primaryColor = dayItems[0]?.color;
                            const tinted = primaryColor && inMonth;

                            return (
                                <button
                                    key={i}
                                    onClick={() => openNew({ date: day })}
                                    className={`relative aspect-square p-1 text-left border-b border-r border-border/30 last:border-r-0 transition-colors hover:bg-muted/30 ${!inMonth ? "opacity-40" : ""
                                        }`}
                                    style={
                                        tinted
                                            ? {
                                                backgroundColor: hexWithAlpha(primaryColor!, 0.10),
                                                boxShadow: `inset 0 0 0 1px ${hexWithAlpha(primaryColor!, 0.20)}`,
                                            }
                                            : undefined
                                    }
                                >
                                    {dayItems.length >= 3 && inMonth && (
                                        <span
                                            aria-hidden
                                            className="absolute inset-x-0 top-0 h-0.5"
                                            style={{ backgroundColor: primaryColor }}
                                        />
                                    )}
                                    <span
                                        className={`relative text-[11px] tabular-nums ${isToday
                                            ? "inline-flex items-center justify-center h-5 w-5 rounded-full bg-primary text-primary-foreground font-semibold"
                                            : "font-medium"
                                            }`}
                                    >
                                        {day.getDate()}
                                    </span>
                                    <div className="absolute bottom-1 left-1 right-1 flex gap-0.5 flex-wrap">
                                        {dayItems.slice(0, 3).map((it) => (
                                            <span
                                                key={it.key}
                                                className="h-1 w-1 rounded-full"
                                                style={{ backgroundColor: it.color }}
                                            />
                                        ))}
                                        {dayItems.length > 3 && (
                                            <span className="text-[8px] text-muted-foreground font-medium">
                                                +{dayItems.length - 3}
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </Card>
            )}

            {/* month list */}
            {view === "month" && !nothingInMonth && (
                <Card className="rounded-2xl">
                    <div className="p-3 space-y-2">
                        {(() => {
                            const all: DayItem[] = [
                                ...monthEvents.map<DayItem>((e) => ({ key: `event-${e.id}`, kind: "event", color: e.color, start: e.start_at, payload: e })),
                                ...monthShifts.map<DayItem>((s) => ({ key: `shift-${s.id}`, kind: "shift", color: shiftColor(s), start: s.start_at, payload: s })),
                                ...monthTasks.map<DayItem>((t) => ({ key: `task-${t.id}`, kind: "task", color: KIND_COLOR.task, start: t.due_at!, payload: t })),
                                ...monthGoals.map<DayItem>((g) => ({ key: `goal-${g.id}`, kind: "goal", color: KIND_COLOR.goal, start: g.target_date!, payload: g })),
                                ...monthDocs.map<DayItem>((d) => ({ key: `doc-${d.id}`, kind: "document", color: KIND_COLOR.document, start: d.expiry_date!, payload: d })),
                                ...monthReminders.map<DayItem>((r) => ({ key: `rem-${r.id}`, kind: "reminder", color: KIND_COLOR.reminder, start: r.remind_at, payload: r })),
                            ].sort((a, b) => a.start - b.start);
                            return all.map((item) => (
                                <TimelineRow
                                    key={item.key}
                                    item={item}
                                    onOpen={() => handleItemTap(item)}
                                    onDelete={
                                        item.kind === "event"
                                            ? () => setConfirmDelete(item.payload as CalendarEvent)
                                            : undefined
                                    }
                                    onToggleComplete={
                                        item.kind === "task"
                                            ? () => handleQuickCompleteTask(item)
                                            : undefined
                                    }
                                />
                            ));
                        })()}
                    </div>
                </Card>
            )}

            {/* agenda */}
            {view === "agenda" && (
                upcomingUnified.length === 0 ? (
                    <EmptyState
                        icon={CalendarIcon}
                        title="Nothing coming up"
                        description="Tasks, shifts, events and goals with dates will appear here."
                        actionLabel="Add event"
                        onAction={() => openNew()}
                    />
                ) : (
                    <Card className="rounded-2xl">
                        <div className="p-3 space-y-2">
                            {upcomingUnified.map((item) => (
                                <TimelineRow
                                    key={item.key}
                                    item={item}
                                    onOpen={() => handleItemTap(item)}
                                    onDelete={
                                        item.kind === "event"
                                            ? () => setConfirmDelete(item.payload as CalendarEvent)
                                            : undefined
                                    }
                                    onToggleComplete={
                                        item.kind === "task"
                                            ? () => handleQuickCompleteTask(item)
                                            : undefined
                                    }
                                />
                            ))}
                        </div>
                    </Card>
                )
            )}

            {view === "month" && nothingInMonth && (
                <EmptyState
                    icon={CalendarIcon}
                    title="Nothing scheduled this month"
                    description="Tasks with due dates, shifts, events, goals and expiring documents all show up here."
                    actionLabel="Add event"
                    onAction={() => openNew()}
                />
            )}

            {/* editor (events only) */}
            <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
                <DialogContent className="rounded-2xl max-w-md max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {editing ? "Edit event" : "New event"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div>
                            <Label htmlFor="e-title" className="text-xs">Title</Label>
                            <Input
                                id="e-title"
                                value={form.title}
                                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                                placeholder="What's the event?"
                                className="mt-1 h-10 rounded-xl"
                                autoFocus
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Category</Label>
                            <Select
                                value={form.category}
                                onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
                            >
                                <SelectTrigger className="mt-1 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {CATEGORIES.map((c) => (
                                        <SelectItem key={c.key} value={c.key}>
                                            <div className="flex items-center gap-2">
                                                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
                                                {c.label}
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label htmlFor="e-start" className="text-xs">Start</Label>
                                <Input
                                    id="e-start" type="datetime-local" value={form.start_at}
                                    onChange={(e) => setForm((f) => ({ ...f, start_at: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl text-xs"
                                />
                            </div>
                            <div>
                                <Label htmlFor="e-end" className="text-xs">End</Label>
                                <Input
                                    id="e-end" type="datetime-local" value={form.end_at}
                                    onChange={(e) => setForm((f) => ({ ...f, end_at: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl text-xs"
                                />
                            </div>
                        </div>
                        <div>
                            <Label htmlFor="e-loc" className="text-xs">Location</Label>
                            <Input
                                id="e-loc" value={form.location}
                                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                                placeholder="Optional" className="mt-1 h-10 rounded-xl"
                            />
                        </div>
                        <div>
                            <Label htmlFor="e-desc" className="text-xs">Description</Label>
                            <Textarea
                                id="e-desc" value={form.description}
                                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                                placeholder="Optional details" rows={2} className="mt-1 rounded-xl resize-none"
                            />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setEditorOpen(false)} className="rounded-xl h-10" disabled={busy}>Cancel</Button>
                        <Button onClick={handleSave} className="rounded-xl h-10" disabled={busy}>
                            {busy ? "Saving…" : editing ? "Save" : "Create event"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this event?"
                description="Removes it from your calendar."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}

// ── unified timeline row ───────────────────────────────────
function TimelineRow({
    item, onOpen, onDelete, onToggleComplete,
}: {
    item: DayItem;
    onOpen: () => void;
    onDelete?: () => void;
    onToggleComplete?: () => void;
}) {
    const p = item.payload as any;
    const startMs =
        item.kind === "shift" ? p.start_at :
            item.kind === "event" ? p.start_at :
                item.kind === "task" ? p.due_at :
                    item.kind === "goal" ? p.target_date :
                        item.kind === "document" ? p.expiry_date :
                            p.remind_at;
    const start = new Date(startMs);

    // kind-specific title & subtitle
    let title = "";
    let subtitle = "";
    let badge = "";
    let done = false;

    switch (item.kind) {
        case "event":
            title = p.title;
            subtitle = `${start.toLocaleDateString(undefined, { day: "numeric", month: "short" })} · ${start.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
            badge = "Event";
            break;
        case "shift": {
            const end = new Date(p.end_at);
            title = `${p.shift_type.replace("_", " ")}${p.department ? ` · ${p.department}` : ""}`;
            subtitle = `${start.toLocaleDateString(undefined, { day: "numeric", month: "short" })} · ${start.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} – ${end.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })} · ${p.total_hours.toFixed(1)}h`;
            badge = "Shift";
            break;
        }
        case "task":
            title = p.title;
            subtitle = `Due · ${start.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
            badge = "Task";
            done = p.status === "completed";
            break;
        case "goal":
            title = p.title;
            subtitle = `Target · ${p.progress}% progress`;
            badge = "Goal";
            break;
        case "document":
            title = p.title;
            subtitle = `${p.category} · expires`;
            badge = "Expiry";
            break;
        case "reminder":
            title = p.title;
            subtitle = `Reminder · ${start.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
            badge = "Reminder";
            break;
    }

    const Icon =
        item.kind === "task" ? CheckSquare :
            item.kind === "goal" ? Target :
                item.kind === "document" ? FileText :
                    item.kind === "reminder" ? Bell :
                        item.kind === "shift" ? Clock :
                            CalendarIcon;

    return (
        <div className="flex items-start gap-3 py-1.5 border-b border-border/50 last:border-0">
            {item.kind === "task" && onToggleComplete ? (
                <button
                    onClick={onToggleComplete}
                    aria-label={done ? "Mark not done" : "Mark done"}
                    className={`mt-0.5 h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${done ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40 hover:border-primary"
                        }`}
                >
                    {done && <Check className="h-2.5 w-2.5" />}
                </button>
            ) : (
                <span
                    className="mt-1.5 h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                />
            )}
            <button onClick={onOpen} className="flex-1 min-w-0 text-left">
                <p className={`text-sm font-medium truncate capitalize ${done ? "line-through text-muted-foreground" : ""}`}>
                    {title}
                </p>
                <p className="text-[11px] text-muted-foreground">{subtitle}</p>
            </button>
            <span className="text-[9px] uppercase tracking-wide text-muted-foreground/70 shrink-0 mt-0.5">
                {badge}
            </span>
            {onDelete && (
                <button
                    onClick={onDelete}
                    aria-label="Delete"
                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                >
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            )}
        </div>
    );
}