// src/workbench/pages/Goals.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Goal } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, Target, Check, Calendar } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SheetPanel, SheetField, SheetGrid, SheetFooter } from "../components/SheetPanel";
import {
    CARD, BTN_PRIMARY, BTN_SOFT, BTN_GHOST, BTN_DANGER,
    H1, LABEL, INPUT, TEXTAREA,
} from "../ui/tokens";

const CATEGORIES = ["Clinical", "Academic", "Career", "Personal", "Financial", "Professional"];

const dateInput = (ms: number | null): string => {
    if (!ms) return "";
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const fromDateInput = (v: string): number | null =>
    v ? new Date(`${v}T00:00:00`).getTime() : null;

type Milestone = { id: string; label: string; done: boolean };

type FormState = {
    title: string;
    description: string;
    category: string;
    start_date: string;
    target_date: string;
    progress: string;
    status: Goal["status"];
    milestones: Milestone[];
};

const emptyForm = (): FormState => ({
    title: "",
    description: "",
    category: "Clinical",
    start_date: dateInput(Date.now()),
    target_date: "",
    progress: "0",
    status: "active",
    milestones: [],
});

const STATUS_META: Record<
    Goal["status"],
    { label: string; tint: string; text: string; dot: string }
> = {
    active: {
        label: "Active",
        tint: "bg-primary/10",
        text: "text-primary",
        dot: "bg-primary",
    },
    completed: {
        label: "Completed",
        tint: "bg-emerald-500/10 dark:bg-emerald-400/10",
        text: "text-emerald-600 dark:text-emerald-400",
        dot: "bg-emerald-500",
    },
    overdue: {
        label: "Overdue",
        tint: "bg-rose-500/10 dark:bg-rose-400/10",
        text: "text-rose-600 dark:text-rose-400",
        dot: "bg-rose-500",
    },
    cancelled: {
        label: "Cancelled",
        tint: "bg-muted/60",
        text: "text-muted-foreground",
        dot: "bg-muted-foreground/60",
    },
};

export default function GoalsPage() {
    const { user } = useAuth();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<Goal | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<Goal | null>(null);
    const [newMilestone, setNewMilestone] = useState("");

    const goals = useLiveQuery(
        () =>
            uid
                ? db.goals
                    .where("user_id")
                    .equals(uid)
                    .filter((g) => !g.deleted_at)
                    .toArray()
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const grouped = useMemo(() => {
        const active: Goal[] = [];
        const done: Goal[] = [];
        for (const g of goals) {
            if (g.status === "active" || g.status === "overdue") active.push(g);
            else done.push(g);
        }
        return { active, done };
    }, [goals]);

    function openNew() {
        setEditing(null);
        setForm(emptyForm());
        setEditorOpen(true);
    }

    function openEdit(g: Goal) {
        setEditing(g);
        setForm({
            title: g.title,
            description: g.description,
            category: g.category,
            start_date: dateInput(g.start_date),
            target_date: dateInput(g.target_date),
            progress: String(g.progress),
            status: g.status,
            milestones: g.milestones,
        });
        setEditorOpen(true);
    }

    function addMilestone() {
        if (!newMilestone.trim()) return;
        setForm((f) => ({
            ...f,
            milestones: [
                ...f.milestones,
                { id: crypto.randomUUID(), label: newMilestone.trim(), done: false },
            ],
        }));
        setNewMilestone("");
    }

    function toggleMilestone(id: string) {
        setForm((f) => {
            const milestones = f.milestones.map((m) =>
                m.id === id ? { ...m, done: !m.done } : m,
            );
            const doneCount = milestones.filter((m) => m.done).length;
            const progress = milestones.length > 0
                ? Math.round((doneCount / milestones.length) * 100)
                : parseFloat(f.progress) || 0;
            return { ...f, milestones, progress: String(progress) };
        });
    }

    function removeMilestone(id: string) {
        setForm((f) => ({ ...f, milestones: f.milestones.filter((m) => m.id !== id) }));
    }

    async function handleSave() {
        if (!form.title.trim()) return;
        if (!uid) return;
        setBusy(true);
        try {
            const progress = Math.min(100, Math.max(0, parseFloat(form.progress) || 0));
            const payload = {
                title: form.title.trim(),
                description: form.description,
                category: form.category,
                start_date: fromDateInput(form.start_date) ?? Date.now(),
                target_date: fromDateInput(form.target_date),
                progress,
                milestones: form.milestones,
                status: form.status,
                completed_at:
                    form.status === "completed"
                        ? editing?.completed_at ?? Date.now()
                        : null,
            };
            if (editing) {
                await updateRecord("goal", editing.id, payload);
            } else {
                await createRecord("goal", uid, payload);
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
            await softDeleteRecord("goal", confirmDelete.id);
            setConfirmDelete(null);
        } finally {
            setBusy(false);
        }
    }

    async function markComplete(g: Goal) {
        await updateRecord("goal", g.id, {
            status: "completed",
            progress: 100,
            completed_at: Date.now(),
        });
    }

    function renderGoal(g: Goal) {
        const status = STATUS_META[g.status];
        const completedMilestones = g.milestones.filter((m) => m.done).length;
        const totalMilestones = g.milestones.length;

        return (
            <div
                key={g.id}
                className={`${CARD} group overflow-hidden transition-all active:scale-[0.995]`}
            >
                <div className="p-3.5">
                    {/* top row */}
                    <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-xl bg-primary/10 dark:bg-primary/15 flex items-center justify-center shrink-0">
                            <Target className="h-4 w-4 text-primary" />
                        </div>
                        <button onClick={() => openEdit(g)} className="flex-1 min-w-0 text-left">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-sm font-medium truncate">{g.title}</p>
                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${status.tint} ${status.text}`}
                                >
                                    <span className={`h-1 w-1 rounded-full ${status.dot}`} />
                                    {status.label}
                                </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                                <span>{g.category}</span>
                                {g.target_date && (
                                    <>
                                        <span className="text-muted-foreground/40">·</span>
                                        <span className="flex items-center gap-1">
                                            <Calendar className="h-3 w-3 shrink-0" />
                                            {new Date(g.target_date).toLocaleDateString(undefined, {
                                                day: "numeric",
                                                month: "short",
                                            })}
                                        </span>
                                    </>
                                )}
                            </p>
                        </button>
                        <button
                            onClick={() => setConfirmDelete(g)}
                            aria-label="Delete goal"
                            className={`${BTN_DANGER} mt-0.5 opacity-60 md:opacity-0 md:group-hover:opacity-100 transition-opacity`}
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </div>

                    {/* progress block */}
                    <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px]">
                            <span className="text-muted-foreground tabular-nums">
                                {totalMilestones > 0 ? (
                                    <>
                                        <span className="text-foreground/80 font-medium">{completedMilestones}</span>
                                        {" / "}
                                        {totalMilestones} milestones
                                    </>
                                ) : (
                                    <span className="text-muted-foreground/70">No milestones</span>
                                )}
                            </span>
                            <span className="tabular-nums font-semibold text-foreground">{g.progress}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted/70 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${g.progress}%` }}
                            />
                        </div>
                    </div>

                    {/* mark complete */}
                    {g.status === "active" && g.progress < 100 && (
                        <button
                            onClick={() => markComplete(g)}
                            className="mt-3 h-8 px-3 rounded-lg text-[11px] font-medium bg-muted/50 text-foreground hover:bg-muted/70 active:scale-[0.97] transition-all inline-flex items-center gap-1.5"
                        >
                            <Check className="h-3 w-3" /> Mark complete
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5 px-4 md:px-6 pb-24">
            {/* header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <h1 className={H1}>Goals</h1>
                <button
                    onClick={openNew}
                    className={`${BTN_PRIMARY} px-3.5 inline-flex items-center gap-1.5 text-sm`}
                >
                    <Plus className="h-4 w-4" /> New
                </button>
            </div>

            {/* goals or empty */}
            {goals.length === 0 ? (
                <EmptyState
                    icon={Target}
                    title="No goals yet"
                    description="Set your first goal to track professional progress."
                    actionLabel="Create goal"
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-5">
                    {grouped.active.length > 0 && (
                        <div className="space-y-2.5">
                            <p className={LABEL}>Active</p>
                            {grouped.active.map(renderGoal)}
                        </div>
                    )}
                    {grouped.done.length > 0 && (
                        <div className="space-y-2.5">
                            <p className={LABEL}>Completed</p>
                            {grouped.done.map(renderGoal)}
                        </div>
                    )}
                </div>
            )}

            {/* editor sheet */}
            <SheetPanel
                open={editorOpen}
                onOpenChange={setEditorOpen}
                title={editing ? "Edit goal" : "New goal"}
                description={editing ? "Update the details below." : "What are you working toward?"}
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
                            {busy ? "Saving…" : editing ? "Save changes" : "Create goal"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pt-1">
                    <SheetField label="Title">
                        <Input
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="e.g. Complete 10 clinical procedures"
                            className={INPUT}
                            autoFocus
                        />
                    </SheetField>

                    <SheetField label="Description" hint="Optional">
                        <Textarea
                            value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="Why does this matter?"
                            rows={2}
                            className={TEXTAREA}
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
                                    <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Start date">
                            <Input
                                type="date"
                                value={form.start_date}
                                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Target date">
                            <Input
                                type="date"
                                value={form.target_date}
                                onChange={(e) => setForm((f) => ({ ...f, target_date: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    {/* milestones — custom rows */}
                    <div>
                        <p className="text-[11px] font-medium text-muted-foreground px-0.5 mb-1.5">
                            Milestones
                        </p>
                        <div className="space-y-1.5">
                            {form.milestones.map((m) => (
                                <div
                                    key={m.id}
                                    className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2.5"
                                >
                                    <button
                                        type="button"
                                        onClick={() => toggleMilestone(m.id)}
                                        aria-label={m.done ? "Mark not done" : "Mark done"}
                                        className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 ${m.done
                                            ? "bg-primary text-primary-foreground"
                                            : "bg-muted-foreground/20 hover:bg-muted-foreground/30"
                                            }`}
                                    >
                                        {m.done && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                                    </button>
                                    <span
                                        className={`flex-1 text-xs leading-snug ${m.done ? "line-through text-muted-foreground/70" : ""
                                            }`}
                                    >
                                        {m.label}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => removeMilestone(m.id)}
                                        aria-label="Remove milestone"
                                        className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground/60 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}

                            {/* add milestone input */}
                            <div className="flex gap-1.5">
                                <Input
                                    value={newMilestone}
                                    onChange={(e) => setNewMilestone(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            addMilestone();
                                        }
                                    }}
                                    placeholder="Add milestone"
                                    className={`${INPUT} h-9 text-xs`}
                                />
                                <button
                                    type="button"
                                    onClick={addMilestone}
                                    aria-label="Add milestone"
                                    className={`${BTN_GHOST} h-9 w-9 shrink-0 bg-muted/50 hover:bg-muted`}
                                >
                                    <Plus className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* progress slider */}
                    <div>
                        <div className="flex items-center justify-between mb-2 px-0.5">
                            <span className="text-[11px] font-medium text-muted-foreground">
                                Progress
                            </span>
                            <span className="text-sm font-semibold tabular-nums text-foreground">
                                {form.progress}%
                            </span>
                        </div>
                        <div className="relative h-6 flex items-center">
                            <div className="absolute inset-x-0 h-1.5 rounded-full bg-muted/70 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-primary transition-all"
                                    style={{ width: `${form.progress}%` }}
                                />
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={100}
                                value={form.progress}
                                onChange={(e) => setForm((f) => ({ ...f, progress: e.target.value }))}
                                className="relative w-full appearance-none bg-transparent cursor-pointer
                                           [&::-webkit-slider-thumb]:appearance-none
                                           [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5
                                           [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white
                                           [&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgba(0,0,0,0.2)]
                                           [&::-webkit-slider-thumb]:transition-transform
                                           [&::-webkit-slider-thumb]:active:scale-110
                                           [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5
                                           [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white
                                           [&::-moz-range-thumb]:border-0
                                           [&::-moz-range-thumb]:shadow-[0_1px_3px_rgba(0,0,0,0.2)]"
                            />
                        </div>
                    </div>

                    <SheetField label="Status">
                        <Select
                            value={form.status}
                            onValueChange={(v) => setForm((f) => ({ ...f, status: v as FormState["status"] }))}
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="active">Active</SelectItem>
                                <SelectItem value="completed">Completed</SelectItem>
                                <SelectItem value="overdue">Overdue</SelectItem>
                                <SelectItem value="cancelled">Cancelled</SelectItem>
                            </SelectContent>
                        </Select>
                    </SheetField>
                </div>
            </SheetPanel>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this goal?"
                description="Removes it from this device."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}