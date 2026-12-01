// src/workbench/pages/Tasks.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Task, type TaskStatus, type TaskPriority } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { useSettings } from "../settings/useSettings";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Plus, Check, Trash2, Search, Clock,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SheetPanel, SheetField, SheetGrid, SheetFooter } from "../components/SheetPanel";
import {
    CARD, BTN_PRIMARY, BTN_SOFT, BTN_DANGER, LABEL, H1,
    INPUT, TEXTAREA, META,
} from "../ui/tokens";

// ── constants ─────────────────────────────────────────────
const PRIORITY_META: Record<TaskPriority, { label: string; dot: string }> = {
    urgent: { label: "Urgent", dot: "bg-rose-500" },
    high: { label: "High", dot: "bg-amber-500" },
    medium: { label: "Medium", dot: "bg-primary" },
    low: { label: "Low", dot: "bg-muted-foreground" },
};

const STATUS_LABEL: Record<TaskStatus, string> = {
    not_started: "Not started",
    in_progress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
};

// ── form state ────────────────────────────────────────────
type FormState = {
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    category: string;
    due_at: string;
};

const emptyForm = (defaultCategory: string): FormState => ({
    title: "",
    description: "",
    status: "not_started",
    priority: "medium",
    category: defaultCategory,
    due_at: "",
});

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

// ── main ──────────────────────────────────────────────────
export default function TasksPage() {
    const { user } = useAuth();
    const { data: settings } = useSettings();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [filter, setFilter] = useState<"all" | "today" | "overdue" | "completed">(
        (params.get("filter") as any) || "all",
    );
    const [query, setQuery] = useState("");
    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<Task | null>(null);

    const categories = useMemo(() => {
        const list = settings.task_categories.filter(Boolean);
        return list.length > 0 ? list : ["Personal"];
    }, [settings.task_categories]);

    const [form, setForm] = useState<FormState>(() => emptyForm(categories[0]));
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<Task | null>(null);

    // ── all tasks ────────────────────────────────────────────
    const allTasks = useLiveQuery(
        () =>
            uid
                ? db.tasks.where("user_id").equals(uid).filter((t) => !t.deleted_at).toArray()
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    // ── filtered view ────────────────────────────────────────
    const visible = useMemo(() => {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const startMs = startOfToday.getTime();
        const endMs = startMs + 24 * 60 * 60 * 1000;

        let rows = allTasks;

        if (filter === "today") {
            rows = rows.filter(
                (t) =>
                    t.status !== "completed" && t.status !== "cancelled" &&
                    t.due_at !== null && t.due_at >= startMs && t.due_at < endMs,
            );
        } else if (filter === "overdue") {
            rows = rows.filter(
                (t) =>
                    t.status !== "completed" && t.status !== "cancelled" &&
                    t.due_at !== null && t.due_at < startMs,
            );
        } else if (filter === "completed") {
            rows = rows.filter((t) => t.status === "completed");
        }

        if (query.trim()) {
            const q = query.trim().toLowerCase();
            rows = rows.filter(
                (t) =>
                    t.title.toLowerCase().includes(q) ||
                    t.description.toLowerCase().includes(q) ||
                    t.category.toLowerCase().includes(q),
            );
        }

        return [...rows].sort((a, b) => {
            const aOver = a.due_at !== null && a.due_at < startMs && a.status !== "completed";
            const bOver = b.due_at !== null && b.due_at < startMs && b.status !== "completed";
            if (aOver !== bOver) return aOver ? -1 : 1;
            if (a.due_at && b.due_at && a.due_at !== b.due_at) return a.due_at - b.due_at;
            if (a.due_at && !b.due_at) return -1;
            if (!a.due_at && b.due_at) return 1;
            const order: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
            return order[a.priority] - order[b.priority];
        });
    }, [allTasks, filter, query]);

    const counts = useMemo(() => {
        const start = new Date(); start.setHours(0, 0, 0, 0);
        const s = start.getTime();
        const e = s + 86400000;
        return {
            all: allTasks.length,
            today: allTasks.filter(
                (t) => t.status !== "completed" && t.status !== "cancelled"
                    && t.due_at !== null && t.due_at >= s && t.due_at < e,
            ).length,
            overdue: allTasks.filter(
                (t) => t.status !== "completed" && t.status !== "cancelled"
                    && t.due_at !== null && t.due_at < s,
            ).length,
            completed: allTasks.filter((t) => t.status === "completed").length,
        };
    }, [allTasks]);

    // ── open editor ──────────────────────────────────────────
    function openNew() {
        setEditing(null);
        setForm(emptyForm(categories[0]));
        setEditorOpen(true);
    }

    function openEdit(t: Task) {
        setEditing(t);
        setForm({
            title: t.title,
            description: t.description,
            status: t.status,
            priority: t.priority,
            category: t.category,
            due_at: toLocalInput(t.due_at),
        });
        setEditorOpen(true);
    }

    const selectableCategories = useMemo(() => {
        const set = new Set(categories);
        if (editing?.category) set.add(editing.category);
        if (form.category) set.add(form.category);
        return [...set];
    }, [categories, editing, form.category]);

    // ── save ─────────────────────────────────────────────────
    async function handleSave() {
        if (!form.title.trim()) return;
        if (!uid) return;
        setBusy(true);
        try {
            const payload = {
                title: form.title.trim(),
                description: form.description,
                status: form.status,
                priority: form.priority,
                category: form.category || categories[0],
                tags: [],
                due_at: fromLocalInput(form.due_at),
                reminder_at: null,
                recurrence: null,
                parent_id: null,
                completed_at:
                    form.status === "completed"
                        ? editing?.completed_at ?? Date.now()
                        : null,
            };
            if (editing) {
                await updateRecord("task", editing.id, payload);
            } else {
                await createRecord("task", uid, payload);
            }
            setEditorOpen(false);
        } finally {
            setBusy(false);
        }
    }

    // ── quick complete ───────────────────────────────────────
    async function toggleComplete(t: Task) {
        const next: TaskStatus = t.status === "completed" ? "not_started" : "completed";
        await updateRecord("task", t.id, {
            status: next,
            completed_at: next === "completed" ? Date.now() : null,
        });
    }

    // ── delete ───────────────────────────────────────────────
    async function handleDelete() {
        if (!confirmDelete) return;
        setBusy(true);
        try {
            await softDeleteRecord("task", confirmDelete.id);
            setConfirmDelete(null);
        } finally {
            setBusy(false);
        }
    }

    // ── render ───────────────────────────────────────────────
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);

    return (
        <div className="space-y-5 px-4 md:px-6 pb-24">
            {/* header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <h1 className={H1}>Tasks</h1>
                <button
                    onClick={openNew}
                    className={`${BTN_PRIMARY} px-3.5 inline-flex items-center gap-1.5 text-sm`}
                >
                    <Plus className="h-4 w-4" /> New
                </button>
            </div>

            {/* search */}
            <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/70 pointer-events-none" />
                <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search tasks…"
                    className={`pl-10 ${INPUT}`}
                />
            </div>

            {/* filter pills */}
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-muted/40">
                {([
                    ["all", "All", counts.all],
                    ["today", "Today", counts.today],
                    ["overdue", "Late", counts.overdue],
                    ["completed", "Done", counts.completed],
                ] as const).map(([key, label, n]) => {
                    const active = filter === key;
                    return (
                        <button
                            key={key}
                            onClick={() => setFilter(key as any)}
                            className={`h-9 rounded-xl text-xs font-medium transition-all active:scale-[0.97] ${active
                                ? "bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                                : "text-muted-foreground hover:text-foreground"
                                }`}
                        >
                            {label}
                            <span className={`ml-1 tabular-nums ${active ? "text-muted-foreground" : "opacity-60"}`}>
                                {n}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* list */}
            {visible.length === 0 ? (
                <EmptyState
                    icon={Check}
                    title={
                        filter === "completed" ? "No completed tasks yet"
                            : filter === "overdue" ? "Nothing overdue. Nice."
                                : filter === "today" ? "Nothing due today"
                                    : query ? "No tasks match your search"
                                        : "No tasks yet"
                    }
                    description={
                        filter === "all" && !query
                            ? "Add your first task to get started."
                            : undefined
                    }
                    actionLabel={filter === "all" && !query ? "Add task" : undefined}
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-2.5">
                    {visible.map((t) => {
                        const overdue =
                            t.due_at !== null && t.due_at < startOfToday.getTime() &&
                            t.status !== "completed" && t.status !== "cancelled";
                        const done = t.status === "completed";

                        return (
                            <div
                                key={t.id}
                                className={`${CARD} group overflow-hidden transition-all active:scale-[0.995]`}
                            >
                                <div className="flex items-start gap-3 p-3.5">
                                    {/* toggle */}
                                    <button
                                        onClick={() => toggleComplete(t)}
                                        aria-label={done ? "Mark not done" : "Mark done"}
                                        className={`mt-0.5 h-[22px] w-[22px] rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 ${done
                                            ? "bg-primary text-primary-foreground"
                                            : "bg-muted/70 hover:bg-muted ring-0"
                                            }`}
                                    >
                                        {done && <Check className="h-3 w-3" strokeWidth={3} />}
                                    </button>

                                    {/* body */}
                                    <button
                                        onClick={() => openEdit(t)}
                                        className="flex-1 min-w-0 text-left"
                                    >
                                        <p
                                            className={`text-sm font-medium leading-snug truncate ${done ? "line-through text-muted-foreground/70" : "text-foreground"
                                                }`}
                                        >
                                            {t.title}
                                        </p>
                                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                                            <span className="flex items-center gap-1.5">
                                                <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_META[t.priority].dot}`} />
                                                <span className="text-[10px] text-muted-foreground">
                                                    {PRIORITY_META[t.priority].label}
                                                </span>
                                            </span>
                                            <span className="text-muted-foreground/40 text-[10px]">·</span>
                                            <span className="text-[10px] text-muted-foreground">{t.category}</span>
                                            {t.due_at && (
                                                <>
                                                    <span className="text-muted-foreground/40 text-[10px]">·</span>
                                                    <span
                                                        className={`text-[10px] flex items-center gap-1 tabular-nums ${overdue ? "text-rose-500 font-medium" : "text-muted-foreground"
                                                            }`}
                                                    >
                                                        <Clock className="h-3 w-3" />
                                                        {new Date(t.due_at).toLocaleDateString(undefined, {
                                                            day: "numeric",
                                                            month: "short",
                                                        })}
                                                        {" "}
                                                        {new Date(t.due_at).toLocaleTimeString(undefined, {
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                        })}
                                                    </span>
                                                </>
                                            )}
                                            {overdue && (
                                                <span className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-rose-500/10 text-rose-600 dark:text-rose-400">
                                                    Late
                                                </span>
                                            )}
                                        </div>
                                    </button>

                                    {/* delete */}
                                    <button
                                        onClick={() => setConfirmDelete(t)}
                                        aria-label="Delete task"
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
                title={editing ? "Edit task" : "New task"}
                description={editing ? "Update the details below." : "What needs doing?"}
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
                            {busy ? "Saving…" : editing ? "Save changes" : "Create task"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pt-1">
                    <SheetField label="Title">
                        <Input
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="What needs to be done?"
                            className={INPUT}
                            autoFocus
                        />
                    </SheetField>

                    <SheetField label="Description" hint="Optional">
                        <Textarea
                            value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="Add details…"
                            rows={3}
                            className={TEXTAREA}
                        />
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Priority">
                            <Select
                                value={form.priority}
                                onValueChange={(v) => setForm((f) => ({ ...f, priority: v as TaskPriority }))}
                            >
                                <SelectTrigger className={`${INPUT} w-full`}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
                                        <SelectItem key={p} value={p}>
                                            <span className="flex items-center gap-2">
                                                <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_META[p].dot}`} />
                                                {PRIORITY_META[p].label}
                                            </span>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </SheetField>

                        <SheetField label="Status">
                            <Select
                                value={form.status}
                                onValueChange={(v) => setForm((f) => ({ ...f, status: v as TaskStatus }))}
                            >
                                <SelectTrigger className={`${INPUT} w-full`}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((s) => (
                                        <SelectItem key={s} value={s}>
                                            {STATUS_LABEL[s]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </SheetField>
                    </SheetGrid>

                    <SheetField label="Category">
                        <Select
                            value={form.category}
                            onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {selectableCategories.map((c) => (
                                    <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </SheetField>

                    <SheetField label="Due">
                        <Input
                            type="datetime-local"
                            value={form.due_at}
                            onChange={(e) => setForm((f) => ({ ...f, due_at: e.target.value }))}
                            className={INPUT}
                        />
                        {form.due_at && (
                            <button
                                type="button"
                                onClick={() => setForm((f) => ({ ...f, due_at: "" }))}
                                className="text-[11px] text-muted-foreground hover:text-foreground mt-1.5 px-0.5 transition-colors"
                            >
                                Clear date
                            </button>
                        )}
                    </SheetField>
                </div>
            </SheetPanel>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this task?"
                description="This removes it from this device. You can still see it in exports."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}