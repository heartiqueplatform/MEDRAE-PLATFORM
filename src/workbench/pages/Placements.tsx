// src/workbench/pages/Placements.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Placement } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Card, CardContent } from "@/components/ui/card";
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
import { Plus, Trash2, Building2, MapPin, Calendar } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

const DEPARTMENTS = [
    "Medical", "Surgical", "Maternity", "Paediatrics", "Theatre", "ICU",
    "Emergency", "Renal", "Psychiatry", "Community health", "Other",
];

const STATUS_META: Record<
    Placement["status"],
    { label: string; tone: string }
> = {
    upcoming: { label: "Upcoming", tone: "bg-blue-500/15 text-blue-600 dark:text-blue-400" },
    active: { label: "Active", tone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
    completed: { label: "Completed", tone: "bg-muted text-muted-foreground" },
    cancelled: { label: "Cancelled", tone: "bg-rose-500/15 text-rose-600 dark:text-rose-400" },
};

const dateInput = (ms: number | null): string => {
    if (!ms) return "";
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const fromDateInput = (v: string): number => {
    if (!v) return Date.now();
    return new Date(`${v}T00:00:00`).getTime();
};

type FormState = {
    institution: string;
    facility: string;
    department: string;
    ward: string;
    supervisor: string;
    start_date: string;
    end_date: string;
    required_hours: string;
    completed_hours: string;
    objectives: string;
    notes: string;
    status: Placement["status"];
};

const todayInput = () => dateInput(Date.now());

const emptyForm = (): FormState => ({
    institution: "",
    facility: "",
    department: "Medical",
    ward: "",
    supervisor: "",
    start_date: todayInput(),
    end_date: todayInput(),
    required_hours: "0",
    completed_hours: "0",
    objectives: "",
    notes: "",
    status: "upcoming",
});

export default function PlacementsPage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<Placement | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<Placement | null>(null);

    const placements = useLiveQuery(
        () =>
            uid
                ? db.placements
                    .where("user_id")
                    .equals(uid)
                    .filter((p) => !p.deleted_at)
                    .toArray()
                    .then((rows) =>
                        rows.sort((a, b) => b.start_date - a.start_date),
                    )
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const grouped = useMemo(() => {
        const active: Placement[] = [];
        const upcoming: Placement[] = [];
        const past: Placement[] = [];
        for (const p of placements) {
            if (p.status === "active") active.push(p);
            else if (p.status === "upcoming") upcoming.push(p);
            else past.push(p);
        }
        return { active, upcoming, past };
    }, [placements]);

    function openNew() {
        setEditing(null);
        setForm(emptyForm());
        setEditorOpen(true);
    }

    function openEdit(p: Placement) {
        setEditing(p);
        setForm({
            institution: p.institution,
            facility: p.facility,
            department: p.department,
            ward: p.ward,
            supervisor: p.supervisor,
            start_date: dateInput(p.start_date),
            end_date: dateInput(p.end_date),
            required_hours: String(p.required_hours),
            completed_hours: String(p.completed_hours),
            objectives: p.objectives,
            notes: p.notes,
            status: p.status,
        });
        setEditorOpen(true);
    }

    async function handleSave() {
        if (!form.institution.trim() && !form.facility.trim()) {
            toast({ title: "Add an institution or facility", variant: "destructive" });
            return;
        }
        if (!uid) return;
        setBusy(true);
        try {
            const payload = {
                institution: form.institution.trim(),
                facility: form.facility.trim(),
                department: form.department,
                ward: form.ward.trim(),
                supervisor: form.supervisor.trim(),
                start_date: fromDateInput(form.start_date),
                end_date: fromDateInput(form.end_date),
                required_hours: Math.max(0, parseFloat(form.required_hours) || 0),
                completed_hours: Math.max(0, parseFloat(form.completed_hours) || 0),
                objectives: form.objectives,
                notes: form.notes,
                status: form.status,
            };
            if (editing) {
                await updateRecord("placement", editing.id, payload);
            } else {
                await createRecord("placement", uid, payload);
            }
            setEditorOpen(false);
            toast({ title: editing ? "Placement updated" : "Placement added" });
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
            await softDeleteRecord("placement", confirmDelete.id);
            setConfirmDelete(null);
            toast({ title: "Placement deleted" });
        } finally {
            setBusy(false);
        }
    }

    function renderGroup(title: string, items: Placement[]) {
        if (items.length === 0) return null;
        return (
            <div className="space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/70 px-1">
                    {title}
                </p>
                {items.map((p) => {
                    const progress =
                        p.required_hours > 0
                            ? Math.min(100, (p.completed_hours / p.required_hours) * 100)
                            : 0;
                    return (
                        <Card key={p.id} className="rounded-xl">
                            <div className="flex items-start gap-3 p-3">
                                <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                    <Building2 className="h-4 w-4 text-primary" />
                                </div>
                                <button
                                    onClick={() => openEdit(p)}
                                    className="flex-1 min-w-0 text-left"
                                >
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-sm font-medium truncate">
                                            {p.department || p.facility || p.institution}
                                        </p>
                                        <Badge
                                            variant="secondary"
                                            className={`text-[10px] px-1.5 py-0 h-4 border-0 ${STATUS_META[p.status].tone}`}
                                        >
                                            {STATUS_META[p.status].label}
                                        </Badge>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                                        {p.facility && <><MapPin className="h-3 w-3" /> {p.facility} · </>}
                                        <Calendar className="h-3 w-3" />
                                        {new Date(p.start_date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                                        {" – "}
                                        {new Date(p.end_date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                                    </p>
                                    {p.required_hours > 0 && (
                                        <div className="mt-2 space-y-1">
                                            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                                                <div
                                                    className="h-full bg-primary transition-all"
                                                    style={{ width: `${progress}%` }}
                                                />
                                            </div>
                                            <p className="text-[10px] text-muted-foreground tabular-nums">
                                                {p.completed_hours.toFixed(0)} / {p.required_hours.toFixed(0)} hrs
                                                {" · "}
                                                {progress.toFixed(0)}%
                                            </p>
                                        </div>
                                    )}
                                </button>
                                <button
                                    onClick={() => setConfirmDelete(p)}
                                    aria-label="Delete placement"
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </Card>
                    );
                })}
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold tracking-tight">Placements</h1>
                <Button onClick={openNew} size="sm" className="rounded-xl h-9">
                    <Plus className="h-4 w-4 mr-1" /> New
                </Button>
            </div>

            {placements.length === 0 ? (
                <EmptyState
                    icon={Building2}
                    title="No placements yet"
                    description="Add your clinical rotations to track hours and reflections."
                    actionLabel="Add placement"
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-4">
                    {renderGroup("Active", grouped.active)}
                    {renderGroup("Upcoming", grouped.upcoming)}
                    {renderGroup("Past", grouped.past)}
                </div>
            )}

            <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
                <DialogContent className="rounded-2xl max-w-md max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {editing ? "Edit placement" : "New placement"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Institution</Label>
                                <Input
                                    value={form.institution}
                                    onChange={(e) => setForm((f) => ({ ...f, institution: e.target.value }))}
                                    placeholder="College / school"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">Facility</Label>
                                <Input
                                    value={form.facility}
                                    onChange={(e) => setForm((f) => ({ ...f, facility: e.target.value }))}
                                    placeholder="Hospital"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Department</Label>
                                <Select
                                    value={form.department}
                                    onValueChange={(v) => setForm((f) => ({ ...f, department: v }))}
                                >
                                    <SelectTrigger className="mt-1 h-10 rounded-xl">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {DEPARTMENTS.map((d) => (
                                            <SelectItem key={d} value={d}>{d}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label className="text-xs">Ward</Label>
                                <Input
                                    value={form.ward}
                                    onChange={(e) => setForm((f) => ({ ...f, ward: e.target.value }))}
                                    placeholder="Optional"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div>
                            <Label className="text-xs">Supervisor</Label>
                            <Input
                                value={form.supervisor}
                                onChange={(e) => setForm((f) => ({ ...f, supervisor: e.target.value }))}
                                placeholder="Optional"
                                className="mt-1 h-10 rounded-xl"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Start</Label>
                                <Input
                                    type="date"
                                    value={form.start_date}
                                    onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">End</Label>
                                <Input
                                    type="date"
                                    value={form.end_date}
                                    onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Required hours</Label>
                                <Input
                                    type="number"
                                    value={form.required_hours}
                                    onChange={(e) => setForm((f) => ({ ...f, required_hours: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">Completed hours</Label>
                                <Input
                                    type="number"
                                    value={form.completed_hours}
                                    onChange={(e) => setForm((f) => ({ ...f, completed_hours: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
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
                                    <SelectItem value="upcoming">Upcoming</SelectItem>
                                    <SelectItem value="active">Active</SelectItem>
                                    <SelectItem value="completed">Completed</SelectItem>
                                    <SelectItem value="cancelled">Cancelled</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <Label className="text-xs">Learning objectives</Label>
                            <Textarea
                                value={form.objectives}
                                onChange={(e) => setForm((f) => ({ ...f, objectives: e.target.value }))}
                                placeholder="What do you want to achieve?"
                                rows={2}
                                className="mt-1 rounded-xl resize-none"
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Notes</Label>
                            <Textarea
                                value={form.notes}
                                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                                placeholder="Personal notes"
                                rows={2}
                                className="mt-1 rounded-xl resize-none"
                            />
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
                            {busy ? "Saving…" : editing ? "Save" : "Add placement"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this placement?"
                description="Removes it from your records."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}