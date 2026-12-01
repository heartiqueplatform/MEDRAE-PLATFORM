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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    ChevronLeft, ChevronRight, Plus, Calendar as CalendarIcon, Trash2,
    CheckSquare, Target, FileText, Bell, Clock, Check,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SheetPanel, SheetField, SheetGrid, SheetFooter } from "../components/SheetPanel";
import {
    CARD, BTN_PRIMARY, BTN_SOFT, BTN_GHOST, BTN_DANGER, H1,
    INPUT, TEXTAREA,
} from "../ui/tokens";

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

const KIND_COLOR = {
    task: "#a855f7",
    goal: "#0ea5e9",
    document: "#eab308",
    reminder: "#ef4444",
    shiftDay: "#f59e0b",
    shiftNight: "#6366f1",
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

    // ── day items ───────────────────────────────────────────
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

    // ── save/delete ─────────────────────────────────────────
    async function handleSave() {
        if (!form.title.trim()) return;
        const start = fromLocalInput(form.start_at);
        const end = fromLocalInput(form.end_at) ?? start;
        if (start === null || end === null) return;
        if (end < start) return;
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

    const allMonthItems: DayItem[] = useMemo(() => {
        return [
            ...monthEvents.map<DayItem>((e) => ({ key: `event-${e.id}`, kind: "event", color: e.color, start: e.start_at, payload: e })),
            ...monthShifts.map<DayItem>((s) => ({ key: `shift-${s.id}`, kind: "shift", color: shiftColor(s), start: s.start_at, payload: s })),
            ...monthTasks.map<DayItem>((t) => ({ key: `task-${t.id}`, kind: "task", color: KIND_COLOR.task, start: t.due_at!, payload: t })),
            ...monthGoals.map<DayItem>((g) => ({ key: `goal-${g.id}`, kind: "goal", color: KIND_COLOR.goal, start: g.target_date!, payload: g })),
            ...monthDocs.map<DayItem>((d) => ({ key: `doc-${d.id}`, kind: "document", color: KIND_COLOR.document, start: d.expiry_date!, payload: d })),
            ...monthReminders.map<DayItem>((r) => ({ key: `rem-${r.id}`, kind: "reminder", color: KIND_COLOR.reminder, start: r.remind_at, payload: r })),
        ].sort((a, b) => a.start - b.start);
    }, [monthEvents, monthShifts, monthTasks, monthGoals, monthDocs, monthReminders]);

    return (
        <div className="space-y-5 px-4 md:px-6 pb-24">
            {/* header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-0.5">
                    <button
                        onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
                        className={BTN_GHOST}
                        aria-label="Previous month"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-semibold tracking-tight min-w-[140px] text-center">
                        {monthLabel}
                    </span>
                    <button
                        onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
                        className={BTN_GHOST}
                        aria-label="Next month"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>
                </div>
                <button
                    onClick={() => openNew()}
                    className={`${BTN_PRIMARY} px-3.5 inline-flex items-center gap-1.5 text-sm`}
                >
                    <Plus className="h-4 w-4" /> New
                </button>
            </div>

            {/* view switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-muted/40">
                {(["month", "agenda"] as const).map((v) => {
                    const active = view === v;
                    return (
                        <button
                            key={v}
                            onClick={() => setView(v)}
                            className={`h-9 rounded-xl text-xs font-medium transition-all active:scale-[0.97] ${active
                                ? "bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                                : "text-muted-foreground hover:text-foreground"
                                }`}
                        >
                            {v === "month" ? "Month" : "Agenda"}
                        </button>
                    );
                })}
            </div>

            {/* legend */}
            <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[10px] text-muted-foreground px-1">
                {[
                    ["Event", "#3b82f6"],
                    ["Shift", KIND_COLOR.shiftDay],
                    ["Task", KIND_COLOR.task],
                    ["Goal", KIND_COLOR.goal],
                    ["Expiry", KIND_COLOR.document],
                    ["Reminder", KIND_COLOR.reminder],
                ].map(([label, c]) => (
                    <span key={label} className="flex items-center gap-1.5">
                        <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: c }}
                        />
                        {label}
                    </span>
                ))}
            </div>

            {/* month grid */}
            {view === "month" && (
                <div className={`${CARD} overflow-hidden p-2`}>
                    <div className="grid grid-cols-7 text-[10px] text-muted-foreground/80 mb-1">
                        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                            <div key={i} className="py-1.5 text-center font-semibold uppercase tracking-wider">
                                {d}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 gap-0.5">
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
                                    className={`relative aspect-square rounded-xl flex flex-col items-center justify-start pt-1.5 transition-all active:scale-[0.94] hover:bg-muted/40 ${!inMonth ? "opacity-30" : ""
                                        }`}
                                    style={
                                        tinted
                                            ? { backgroundColor: hexWithAlpha(primaryColor!, 0.09) }
                                            : undefined
                                    }
                                >
                                    <span
                                        className={`text-[11px] tabular-nums leading-none ${isToday
                                            ? "inline-flex items-center justify-center h-5 w-5 rounded-full bg-primary text-primary-foreground font-semibold -mt-0.5"
                                            : "font-medium text-foreground/90"
                                            }`}
                                    >
                                        {day.getDate()}
                                    </span>
                                    <div className="absolute bottom-1 left-0 right-0 flex gap-0.5 justify-center flex-wrap px-0.5">
                                        {dayItems.slice(0, 3).map((it) => (
                                            <span
                                                key={it.key}
                                                className="h-1 w-1 rounded-full"
                                                style={{ backgroundColor: it.color }}
                                            />
                                        ))}
                                        {dayItems.length > 3 && (
                                            <span className="text-[8px] text-muted-foreground font-medium leading-none">
                                                +{dayItems.length - 3}
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* month list */}
            {view === "month" && !nothingInMonth && (
                <div className={`${CARD} p-2`}>
                    <div className="space-y-0.5">
                        {allMonthItems.map((item) => (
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
                </div>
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
                    <div className={`${CARD} p-2`}>
                        <div className="space-y-0.5">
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
                    </div>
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

            {/* editor sheet */}
            <SheetPanel
                open={editorOpen}
                onOpenChange={setEditorOpen}
                title={editing ? "Edit event" : "New event"}
                description={editing ? "Update the details below." : "What's happening?"}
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
                            disabled={busy || !form.title.trim()}
                        >
                            {busy ? "Saving…" : editing ? "Save changes" : "Create event"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pt-1">
                    <SheetField label="Title">
                        <Input
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="What's the event?"
                            className={INPUT}
                            autoFocus
                        />
                    </SheetField>

                    <SheetField label="Category">
                        <Select
                            value={form.category}
                            onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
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
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Start">
                            <Input
                                type="datetime-local"
                                value={form.start_at}
                                onChange={(e) => setForm((f) => ({ ...f, start_at: e.target.value }))}
                                className={`${INPUT} text-xs`}
                            />
                        </SheetField>
                        <SheetField label="End">
                            <Input
                                type="datetime-local"
                                value={form.end_at}
                                onChange={(e) => setForm((f) => ({ ...f, end_at: e.target.value }))}
                                className={`${INPUT} text-xs`}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetField label="Location" hint="Optional">
                        <Input
                            value={form.location}
                            onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                            placeholder="Where?"
                            className={INPUT}
                        />
                    </SheetField>

                    <SheetField label="Description" hint="Optional">
                        <Textarea
                            value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="Add details…"
                            rows={2}
                            className={TEXTAREA}
                        />
                    </SheetField>
                </div>
            </SheetPanel>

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

    return (
        <div className="group flex items-start gap-3 py-2.5 px-2 rounded-xl transition-colors hover:bg-muted/40">
            {item.kind === "task" && onToggleComplete ? (
                <button
                    onClick={onToggleComplete}
                    aria-label={done ? "Mark not done" : "Mark done"}
                    className={`mt-0.5 h-[22px] w-[22px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 ${done
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/70 hover:bg-muted"
                        }`}
                >
                    {done && <Check className="h-3 w-3" strokeWidth={3} />}
                </button>
            ) : (
                <span
                    className="mt-2 h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                />
            )}
            <button onClick={onOpen} className="flex-1 min-w-0 text-left">
                <p className={`text-sm font-medium truncate capitalize ${done ? "line-through text-muted-foreground/70" : "text-foreground"}`}>
                    {title}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">{subtitle}</p>
            </button>
            <span className="text-[9px] uppercase tracking-[0.08em] font-semibold text-muted-foreground/70 shrink-0 mt-1">
                {badge}
            </span>
            {onDelete && (
                <button
                    onClick={onDelete}
                    aria-label="Delete"
                    className={`${BTN_DANGER} shrink-0 opacity-60 md:opacity-0 md:group-hover:opacity-100 transition-opacity`}
                >
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            )}
        </div>
    );
}