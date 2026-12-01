// src/workbench/pages/Goals.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Goal } from "../db/schema";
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
import { Plus, Trash2, Target, Check, Calendar } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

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

const STATUS_META: Record<Goal["status"], { label: string; tone: string }> = {
    active: { label: "Active", tone: "bg-primary/15 text-primary" },
    completed: { label: "Completed", tone: "bg-emerald-500/15 text-emerald-600" },
    overdue: { label: "Overdue", tone: "bg-rose-500/15 text-rose-600" },
    cancelled: { label: "Cancelled", tone: "bg-muted text-muted-foreground" },
};

export default function GoalsPage() {
    const { user } = useAuth();
    const { toast } = useToast();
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
        if (!form.title.trim()) {
            toast({ title: "Goal title required", variant: "destructive" });
            return;
        }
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
            toast({ title: editing ? "Goal updated" : "Goal created" });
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
            await softDeleteRecord("goal", confirmDelete.id);
            setConfirmDelete(null);
            toast({ title: "Goal deleted" });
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
        return (
            <Card key={g.id} className="rounded-xl">
                <div className="p-3">
                    <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                            <Target className="h-4 w-4 text-primary" />
                        </div>
                        <button onClick={() => openEdit(g)} className="flex-1 min-w-0 text-left">
                            <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-medium truncate">{g.title}</p>
                                <Badge
                                    variant="secondary"
                                    className={`text-[10px] px-1.5 py-0 h-4 border-0 ${STATUS_META[g.status].tone}`}
                                >
                                    {STATUS_META[g.status].label}
                                </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2">
                                <span>{g.category}</span>
                                {g.target_date && (
                                    <span className="flex items-center gap-0.5">
                                        <Calendar className="h-3 w-3" />
                                        {new Date(g.target_date).toLocaleDateString(undefined, {
                                            day: "numeric",
                                            month: "short",
                                        })}
                                    </span>
                                )}
                            </p>
                        </button>
                        <button
                            onClick={() => setConfirmDelete(g)}
                            aria-label="Delete goal"
                            className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </div>
                    <div className="mt-2.5 space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>{g.milestones.filter((m) => m.done).length} / {g.milestones.length} milestones</span>
                            <span className="tabular-nums font-medium text-foreground">{g.progress}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                                className="h-full bg-primary transition-all"
                                style={{ width: `${g.progress}%` }}
                            />
                        </div>
                    </div>
                    {g.status === "active" && g.progress < 100 && (
                        <Button
                            onClick={() => markComplete(g)}
                            size="sm"
                            variant="outline"
                            className="mt-2 h-7 text-[11px] rounded-lg"
                        >
                            <Check className="h-3 w-3 mr-1" /> Mark complete
                        </Button>
                    )}
                </div>
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold tracking-tight">Goals</h1>
                <Button onClick={openNew} size="sm" className="rounded-xl h-9">
                    <Plus className="h-4 w-4 mr-1" /> New
                </Button>
            </div>

            {goals.length === 0 ? (
                <EmptyState
                    icon={Target}
                    title="No goals yet"
                    description="Set your first goal to track professional progress."
                    actionLabel="Create goal"
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-4">
                    {grouped.active.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/70 px-1">
                                Active
                            </p>
                            {grouped.active.map(renderGoal)}
                        </div>
                    )}
                    {grouped.done.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/70 px-1">
                                Completed
                            </p>
                            {grouped.done.map(renderGoal)}
                        </div>
                    )}
                </div>
            )}

            <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
                <DialogContent className="rounded-2xl max-w-md max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {editing ? "Edit goal" : "New goal"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div>
                            <Label className="text-xs">Title</Label>
                            <Input
                                value={form.title}
                                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                                placeholder="e.g. Complete 10 clinical procedures"
                                className="mt-1 h-10 rounded-xl"
                                autoFocus
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Description</Label>
                            <Textarea
                                value={form.description}
                                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                                placeholder="Why does this matter?"
                                rows={2}
                                className="mt-1 rounded-xl resize-none"
                            />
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
                                    {CATEGORIES.map((c) => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Start date</Label>
                                <Input
                                    type="date"
                                    value={form.start_date}
                                    onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">Target date</Label>
                                <Input
                                    type="date"
                                    value={form.target_date}
                                    onChange={(e) => setForm((f) => ({ ...f, target_date: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div>
                            <Label className="text-xs">Milestones</Label>
                            <div className="mt-1 space-y-1.5">
                                {form.milestones.map((m) => (
                                    <div key={m.id} className="flex items-center gap-2 rounded-lg bg-muted/60 px-2 py-1.5">
                                        <input
                                            type="checkbox"
                                            checked={m.done}
                                            onChange={() => toggleMilestone(m.id)}
                                            className="h-3.5 w-3.5 rounded accent-primary"
                                        />
                                        <span className={`flex-1 text-xs ${m.done ? "line-through text-muted-foreground" : ""}`}>
                                            {m.label}
                                        </span>
                                        <button
                                            onClick={() => removeMilestone(m.id)}
                                            className="text-muted-foreground hover:text-destructive"
                                            aria-label="Remove milestone"
                                        >
                                            <Trash2 className="h-3 w-3" />
                                        </button>
                                    </div>
                                ))}
                                <div className="flex gap-1.5">
                                    <Input
                                        value={newMilestone}
                                        onChange={(e) => setNewMilestone(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addMilestone(); } }}
                                        placeholder="Add milestone"
                                        className="h-8 text-xs rounded-lg"
                                    />
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-8 px-2 rounded-lg shrink-0"
                                        onClick={addMilestone}
                                    >
                                        <Plus className="h-3 w-3" />
                                    </Button>
                                </div>
                            </div>
                        </div>
                        <div>
                            <Label className="text-xs">Progress: {form.progress}%</Label>
                            <input
                                type="range"
                                min={0}
                                max={100}
                                value={form.progress}
                                onChange={(e) => setForm((f) => ({ ...f, progress: e.target.value }))}
                                className="w-full mt-2 accent-primary"
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Status</Label>
                            <Select
                                value={form.status}
                                onValueChange={(v) => setForm((f) => ({ ...f, status: v as FormState["status"] }))}
                            >
                                <SelectTrigger className="mt-1 h-10 rounded-xl">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="active">Active</SelectItem>
                                    <SelectItem value="completed">Completed</SelectItem>
                                    <SelectItem value="overdue">Overdue</SelectItem>
                                    <SelectItem value="cancelled">Cancelled</SelectItem>
                                </SelectContent>
                            </Select>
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
                        <Button onClick={handleSave} className="rounded-xl h-10" disabled={busy}>
                            {busy ? "Saving…" : editing ? "Save" : "Create goal"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this goal?"
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}