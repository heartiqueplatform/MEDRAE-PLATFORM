// src/workbench/pages/Tasks.tsx
import { useMemo, useState, useRef, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Task, type TaskStatus, type TaskPriority } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    Plus, Check, Trash2, Search, Clock,
} from "lucide-react";
import { EmptyState } from "./EmptyState";
import { ConfirmDialog } from "./ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

// ── constants ─────────────────────────────────────────────
const DEFAULT_CATEGORIES = [
    "Clinical", "Academic", "Professional", "Personal", "Career",
    "Administrative", "Financial",
];

const PRIORITY_META: Record<TaskPriority, { label: string; color: string }> = {
    urgent: { label: "Urgent", color: "bg-rose-500" },
    high: { label: "High", color: "bg-amber-500" },
    medium: { label: "Medium", color: "bg-primary" },
    low: { label: "Low", color: "bg-muted-foreground" },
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
    due_at: string; // datetime-local string, "" = none
};

const emptyForm = (): FormState => ({
    title: "",
    description: "",
    status: "not_started",
    priority: "medium",
    category: "Personal",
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
    const { toast } = useToast();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [filter, setFilter] = useState<"all" | "today" | "overdue" | "completed">(
        (params.get("filter") as any) || "all",
    );
    const [query, setQuery] = useState("");
    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<Task | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<Task | null>(null);

    // Title input ref — focus is driven explicitly on open, never via
    // `autoFocus`, so the keyboard cannot be triggered by a page render.
    const titleRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!editorOpen) return;
        // Focus after the dialog has mounted and settled.
        const t = window.setTimeout(() => {
            titleRef.current?.focus();
        }, 60);
        return () => window.clearTimeout(t);
    }, [editorOpen]);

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

        // sort: overdue first, then due date asc, then priority desc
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
        setForm(emptyForm());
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

    // ── save ─────────────────────────────────────────────────
    async function handleSave() {
        if (!form.title.trim()) {
            toast({ title: "Title required", variant: "destructive" });
            return;
        }
        if (!uid) return;
        setBusy(true);
        try {
            const payload = {
                title: form.title.trim(),
                description: form.description,
                status: form.status,
                priority: form.priority,
                category: form.category,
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
            toast({ title: editing ? "Task updated" : "Task created" });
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
            toast({ title: "Task deleted" });
        } finally {
            setBusy(false);
        }
    }

    // ── render ───────────────────────────────────────────────
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);

    return (
        <div className="space-y-4">
            {/* header */}
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold tracking-tight">Tasks</h1>
                <Button onClick={openNew} size="sm" className="rounded-xl h-9">
                    <Plus className="h-4 w-4 mr-1" /> New
                </Button>
            </div>

            {/* search */}
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search tasks…"
                    className="pl-9 h-10 rounded-xl"
                />
            </div>

            {/* filter tabs */}
            <Tabs value={filter} onValueChange={(v) => setFilter(v as any)}>
                <TabsList className="w-full grid grid-cols-4 h-9 rounded-xl">
                    <TabsTrigger value="all" className="text-xs rounded-lg">
                        All <span className="ml-1 text-[10px] opacity-60">{counts.all}</span>
                    </TabsTrigger>
                    <TabsTrigger value="today" className="text-xs rounded-lg">
                        Today <span className="ml-1 text-[10px] opacity-60">{counts.today}</span>
                    </TabsTrigger>
                    <TabsTrigger value="overdue" className="text-xs rounded-lg">
                        Overdue <span className="ml-1 text-[10px] opacity-60">{counts.overdue}</span>
                    </TabsTrigger>
                    <TabsTrigger value="completed" className="text-xs rounded-lg">
                        Done <span className="ml-1 text-[10px] opacity-60">{counts.completed}</span>
                    </TabsTrigger>
                </TabsList>
            </Tabs>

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
                <div className="space-y-2">
                    {visible.map((t) => {
                        const overdue =
                            t.due_at !== null && t.due_at < startOfToday.getTime() &&
                            t.status !== "completed" && t.status !== "cancelled";
                        return (
                            <Card key={t.id} className="rounded-xl">
                                <div className="flex items-start gap-3 p-3">
                                    <button
                                        onClick={() => toggleComplete(t)}
                                        aria-label={t.status === "completed" ? "Mark not done" : "Mark done"}
                                        className={`mt-0.5 h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${t.status === "completed"
                                            ? "border-primary bg-primary text-primary-foreground"
                                            : "border-muted-foreground/40 hover:border-primary"
                                            }`}
                                    >
                                        {t.status === "completed" && <Check className="h-3 w-3" />}
                                    </button>
                                    <button
                                        onClick={() => openEdit(t)}
                                        className="flex-1 min-w-0 text-left"
                                    >
                                        <p
                                            className={`text-sm font-medium truncate ${t.status === "completed"
                                                ? "line-through text-muted-foreground"
                                                : ""
                                                }`}
                                        >
                                            {t.title}
                                        </p>
                                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                                            <span className="flex items-center gap-1">
                                                <span
                                                    className={`h-1.5 w-1.5 rounded-full ${PRIORITY_META[t.priority].color}`}
                                                />
                                                <span className="text-[10px] text-muted-foreground">
                                                    {PRIORITY_META[t.priority].label}
                                                </span>
                                            </span>
                                            <span className="text-[10px] text-muted-foreground">
                                                ·
                                            </span>
                                            <span className="text-[10px] text-muted-foreground">
                                                {t.category}
                                            </span>
                                            {t.due_at && (
                                                <>
                                                    <span className="text-[10px] text-muted-foreground">·</span>
                                                    <span
                                                        className={`text-[10px] flex items-center gap-1 ${overdue ? "text-rose-500 font-medium" : "text-muted-foreground"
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
                                                <Badge
                                                    variant="secondary"
                                                    className="text-[10px] px-1.5 py-0 h-4 bg-rose-500/15 text-rose-500 border-0"
                                                >
                                                    Overdue
                                                </Badge>
                                            )}
                                        </div>
                                    </button>
                                    <button
                                        onClick={() => setConfirmDelete(t)}
                                        aria-label="Delete task"
                                        className="mt-0.5 h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10"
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
                {/*
                  Gate DialogContent by editorOpen so it can never mount
                  while closed, regardless of Radix version or forceMount.
                  This is the "closed → no input in DOM → no autofocus →
                  no keyboard on navigation" guarantee.
                */}
                {editorOpen && (
                    <DialogContent className="rounded-2xl max-w-md max-h-[90dvh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle className="text-base">
                                {editing ? "Edit task" : "New task"}
                            </DialogTitle>
                        </DialogHeader>
                        <div className="space-y-3">
                            <div>
                                <Label htmlFor="t-title" className="text-xs">Title</Label>
                                <Input
                                    id="t-title"
                                    ref={titleRef}
                                    value={form.title}
                                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                                    placeholder="What needs to be done?"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label htmlFor="t-desc" className="text-xs">Description</Label>
                                <Textarea
                                    id="t-desc"
                                    value={form.description}
                                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                                    placeholder="Optional details"
                                    rows={3}
                                    className="mt-1 rounded-xl resize-none"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <Label className="text-xs">Priority</Label>
                                    <Select
                                        value={form.priority}
                                        onValueChange={(v) => setForm((f) => ({ ...f, priority: v as TaskPriority }))}
                                    >
                                        <SelectTrigger className="mt-1 h-10 rounded-xl">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
                                                <SelectItem key={p} value={p}>
                                                    {PRIORITY_META[p].label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div>
                                    <Label className="text-xs">Status</Label>
                                    <Select
                                        value={form.status}
                                        onValueChange={(v) => setForm((f) => ({ ...f, status: v as TaskStatus }))}
                                    >
                                        <SelectTrigger className="mt-1 h-10 rounded-xl">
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
                                </div>
                            </div>
                            <div>
                                <Label className="text-xs">Category</Label>
                                <Select
                                    value={form.category}
                                    onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
                                >
                                    <SelectTrigger className="mt-1 h-10 rounded-xl">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {DEFAULT_CATEGORIES.map((c) => (
                                            <SelectItem key={c} value={c}>{c}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label htmlFor="t-due" className="text-xs">Due</Label>
                                <Input
                                    id="t-due"
                                    type="datetime-local"
                                    value={form.due_at}
                                    onChange={(e) => setForm((f) => ({ ...f, due_at: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                                {form.due_at && (
                                    <button
                                        type="button"
                                        onClick={() => setForm((f) => ({ ...f, due_at: "" }))}
                                        className="text-[11px] text-muted-foreground hover:text-foreground mt-1"
                                    >
                                        Clear date
                                    </button>
                                )}
                            </div>
                        </div>
                        <DialogFooter className="gap-2">
                            <Button
                                variant="outline"
                                onClick={() => setEditorOpen(false)}
                                className="rounded-xl h-10"
                                disabled={busy}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleSave}
                                className="rounded-xl h-10"
                                disabled={busy}
                            >
                                {busy ? "Saving…" : editing ? "Save changes" : "Create task"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                )}
            </Dialog>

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