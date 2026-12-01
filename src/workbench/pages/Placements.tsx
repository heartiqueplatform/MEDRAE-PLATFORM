// src/workbench/pages/Placements.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Placement } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, Building2, MapPin, Calendar } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SheetPanel, SheetField, SheetGrid, SheetFooter } from "../components/SheetPanel";
import {
    CARD, BTN_PRIMARY, BTN_SOFT, BTN_DANGER, H1, LABEL, INPUT, TEXTAREA,
} from "../ui/tokens";

const DEPARTMENTS = [
    "Medical", "Surgical", "Maternity", "Paediatrics", "Theatre", "ICU",
    "Emergency", "Renal", "Psychiatry", "Community health", "Other",
];

const STATUS_META: Record<
    Placement["status"],
    { label: string; tint: string; text: string; dot: string }
> = {
    upcoming: {
        label: "Upcoming",
        tint: "bg-blue-500/10 dark:bg-blue-400/10",
        text: "text-blue-600 dark:text-blue-400",
        dot: "bg-blue-500",
    },
    active: {
        label: "Active",
        tint: "bg-emerald-500/10 dark:bg-emerald-400/10",
        text: "text-emerald-600 dark:text-emerald-400",
        dot: "bg-emerald-500",
    },
    completed: {
        label: "Completed",
        tint: "bg-muted/60",
        text: "text-muted-foreground",
        dot: "bg-muted-foreground/60",
    },
    cancelled: {
        label: "Cancelled",
        tint: "bg-rose-500/10 dark:bg-rose-400/10",
        text: "text-rose-600 dark:text-rose-400",
        dot: "bg-rose-500",
    },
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
        if (!form.institution.trim() && !form.facility.trim()) return;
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
        } finally {
            setBusy(false);
        }
    }

    function renderGroup(title: string, items: Placement[]) {
        if (items.length === 0) return null;
        return (
            <div className="space-y-2.5">
                <p className={LABEL}>{title}</p>
                {items.map((p) => {
                    const progress =
                        p.required_hours > 0
                            ? Math.min(100, (p.completed_hours / p.required_hours) * 100)
                            : 0;
                    const status = STATUS_META[p.status];
                    return (
                        <div
                            key={p.id}
                            className={`${CARD} group overflow-hidden transition-all active:scale-[0.995]`}
                        >
                            <div className="flex items-start gap-3 p-3.5">
                                {/* icon well */}
                                <div className="h-9 w-9 rounded-xl bg-primary/10 dark:bg-primary/15 flex items-center justify-center shrink-0">
                                    <Building2 className="h-4 w-4 text-primary" />
                                </div>

                                {/* body */}
                                <button
                                    onClick={() => openEdit(p)}
                                    className="flex-1 min-w-0 text-left"
                                >
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <p className="text-sm font-medium truncate">
                                            {p.department || p.facility || p.institution}
                                        </p>
                                        <span
                                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${status.tint} ${status.text}`}
                                        >
                                            <span className={`h-1 w-1 rounded-full ${status.dot}`} />
                                            {status.label}
                                        </span>
                                    </div>

                                    <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1 flex-wrap tabular-nums">
                                        {p.facility && (
                                            <>
                                                <MapPin className="h-3 w-3 shrink-0" />
                                                <span className="truncate">{p.facility}</span>
                                                <span className="text-muted-foreground/40">·</span>
                                            </>
                                        )}
                                        <Calendar className="h-3 w-3 shrink-0" />
                                        <span>
                                            {new Date(p.start_date).toLocaleDateString(undefined, {
                                                day: "numeric",
                                                month: "short",
                                            })}
                                            {" – "}
                                            {new Date(p.end_date).toLocaleDateString(undefined, {
                                                day: "numeric",
                                                month: "short",
                                            })}
                                        </span>
                                    </p>

                                    {p.required_hours > 0 && (
                                        <div className="mt-2.5 space-y-1.5">
                                            <div className="h-1.5 rounded-full bg-muted/70 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full bg-primary transition-all"
                                                    style={{ width: `${progress}%` }}
                                                />
                                            </div>
                                            <p className="text-[10px] text-muted-foreground tabular-nums">
                                                <span className="font-medium text-foreground/80">
                                                    {p.completed_hours.toFixed(0)}
                                                </span>
                                                {" / "}
                                                {p.required_hours.toFixed(0)} hrs
                                                <span className="text-muted-foreground/50"> · </span>
                                                {progress.toFixed(0)}%
                                            </p>
                                        </div>
                                    )}
                                </button>

                                {/* delete */}
                                <button
                                    onClick={() => setConfirmDelete(p)}
                                    aria-label="Delete placement"
                                    className={`${BTN_DANGER} mt-0.5 opacity-60 md:opacity-0 md:group-hover:opacity-100 transition-opacity`}
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    }

    return (
        <div className="space-y-5 px-4 md:px-6 pb-24">
            {/* header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <h1 className={H1}>Placements</h1>
                <button
                    onClick={openNew}
                    className={`${BTN_PRIMARY} px-3.5 inline-flex items-center gap-1.5 text-sm`}
                >
                    <Plus className="h-4 w-4" /> New
                </button>
            </div>

            {/* groups or empty state */}
            {placements.length === 0 ? (
                <EmptyState
                    icon={Building2}
                    title="No placements yet"
                    description="Add your clinical rotations to track hours and reflections."
                    actionLabel="Add placement"
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-5">
                    {renderGroup("Active", grouped.active)}
                    {renderGroup("Upcoming", grouped.upcoming)}
                    {renderGroup("Past", grouped.past)}
                </div>
            )}

            {/* editor sheet */}
            <SheetPanel
                open={editorOpen}
                onOpenChange={setEditorOpen}
                title={editing ? "Edit placement" : "New placement"}
                description={editing ? "Update the details below." : "Add a clinical rotation."}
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
                            disabled={busy || (!form.institution.trim() && !form.facility.trim())}
                        >
                            {busy ? "Saving…" : editing ? "Save changes" : "Add placement"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pt-1">
                    <SheetGrid>
                        <SheetField label="Institution">
                            <Input
                                value={form.institution}
                                onChange={(e) => setForm((f) => ({ ...f, institution: e.target.value }))}
                                placeholder="College / school"
                                className={INPUT}
                                autoFocus
                            />
                        </SheetField>
                        <SheetField label="Facility">
                            <Input
                                value={form.facility}
                                onChange={(e) => setForm((f) => ({ ...f, facility: e.target.value }))}
                                placeholder="Hospital"
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetGrid>
                        <SheetField label="Department">
                            <Select
                                value={form.department}
                                onValueChange={(v) => setForm((f) => ({ ...f, department: v }))}
                            >
                                <SelectTrigger className={`${INPUT} w-full`}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {DEPARTMENTS.map((d) => (
                                        <SelectItem key={d} value={d}>{d}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </SheetField>
                        <SheetField label="Ward" hint="Optional">
                            <Input
                                value={form.ward}
                                onChange={(e) => setForm((f) => ({ ...f, ward: e.target.value }))}
                                placeholder="Ward"
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetField label="Supervisor" hint="Optional">
                        <Input
                            value={form.supervisor}
                            onChange={(e) => setForm((f) => ({ ...f, supervisor: e.target.value }))}
                            placeholder="Name"
                            className={INPUT}
                        />
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Start">
                            <Input
                                type="date"
                                value={form.start_date}
                                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="End">
                            <Input
                                type="date"
                                value={form.end_date}
                                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetGrid>
                        <SheetField label="Required hours">
                            <Input
                                type="number"
                                inputMode="decimal"
                                value={form.required_hours}
                                onChange={(e) => setForm((f) => ({ ...f, required_hours: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Completed hours">
                            <Input
                                type="number"
                                inputMode="decimal"
                                value={form.completed_hours}
                                onChange={(e) => setForm((f) => ({ ...f, completed_hours: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetField label="Status">
                        <Select
                            value={form.status}
                            onValueChange={(v) => setForm((f) => ({ ...f, status: v as FormState["status"] }))}
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="upcoming">Upcoming</SelectItem>
                                <SelectItem value="active">Active</SelectItem>
                                <SelectItem value="completed">Completed</SelectItem>
                                <SelectItem value="cancelled">Cancelled</SelectItem>
                            </SelectContent>
                        </Select>
                    </SheetField>

                    <SheetField label="Learning objectives" hint="Optional">
                        <Textarea
                            value={form.objectives}
                            onChange={(e) => setForm((f) => ({ ...f, objectives: e.target.value }))}
                            placeholder="What do you want to achieve?"
                            rows={2}
                            className={TEXTAREA}
                        />
                    </SheetField>

                    <SheetField label="Notes" hint="Optional">
                        <Textarea
                            value={form.notes}
                            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                            placeholder="Personal notes"
                            rows={2}
                            className={TEXTAREA}
                        />
                    </SheetField>
                </div>
            </SheetPanel>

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