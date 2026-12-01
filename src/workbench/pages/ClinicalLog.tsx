// src/workbench/pages/ClinicalLog.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type ClinicalLog, type ExperienceLevel } from "../db/schema";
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
import {
    Plus, Trash2, Search, ShieldAlert, Stethoscope, CheckCircle2,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

const CATEGORIES = [
    "Patient assessment", "Medication administration", "Wound care",
    "Infection prevention", "Maternal care", "Newborn care",
    "Emergency care", "Documentation", "Patient education",
    "Clinical procedures", "Other",
];

const LEVEL_META: Record<ExperienceLevel, { label: string; color: string }> = {
    observed: { label: "Observed", color: "bg-slate-500/15 text-slate-600 dark:text-slate-400" },
    assisted: { label: "Assisted", color: "bg-blue-500/15 text-blue-600 dark:text-blue-400" },
    supervised: { label: "Supervised", color: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
    independent: { label: "Independent", color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
};

const VERIFICATION_LABEL = {
    self: "Self-recorded",
    supervisor_confirmed: "Supervisor confirmed",
    institution_verified: "Institution verified",
};

const dateInput = (ms: number | null): string => {
    if (!ms) return "";
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const fromDateInput = (v: string): number =>
    v ? new Date(`${v}T00:00:00`).getTime() : Date.now();

type FormState = {
    title: string;
    category: string;
    competency: string;
    activity_date: string;
    facility: string;
    department: string;
    experience_level: ExperienceLevel;
    description: string;
    reflection: string;
    learning_outcome: string;
    supervisor_name: string;
    verification: ClinicalLog["verification"];
};

const emptyForm = (): FormState => ({
    title: "",
    category: "Patient assessment",
    competency: "",
    activity_date: dateInput(Date.now()),
    facility: "",
    department: "",
    experience_level: "observed",
    description: "",
    reflection: "",
    learning_outcome: "",
    supervisor_name: "",
    verification: "self",
});

export default function ClinicalLogPage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<ClinicalLog | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [busy, setBusy] = useState(false);
    const [query, setQuery] = useState("");
    const [confirmDelete, setConfirmDelete] = useState<ClinicalLog | null>(null);
    const [showPrivacy, setShowPrivacy] = useState(true);

    const logs = useLiveQuery(
        () =>
            uid
                ? db.clinical_logs
                    .where("user_id")
                    .equals(uid)
                    .filter((l) => !l.deleted_at)
                    .toArray()
                    .then((rows) => rows.sort((a, b) => b.activity_date - a.activity_date))
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const filtered = useMemo(() => {
        if (!query.trim()) return logs;
        const q = query.trim().toLowerCase();
        return logs.filter(
            (l) =>
                l.title.toLowerCase().includes(q) ||
                l.competency.toLowerCase().includes(q) ||
                l.category.toLowerCase().includes(q) ||
                l.description.toLowerCase().includes(q),
        );
    }, [logs, query]);

    function openNew() {
        setEditing(null);
        setForm(emptyForm());
        setEditorOpen(true);
    }

    function openEdit(l: ClinicalLog) {
        setEditing(l);
        setForm({
            title: l.title,
            category: l.category,
            competency: l.competency,
            activity_date: dateInput(l.activity_date),
            facility: l.facility,
            department: l.department,
            experience_level: l.experience_level,
            description: l.description,
            reflection: l.reflection,
            learning_outcome: l.learning_outcome,
            supervisor_name: l.supervisor_name ?? "",
            verification: l.verification,
        });
        setEditorOpen(true);
    }

    async function handleSave() {
        if (!form.title.trim()) {
            toast({ title: "Activity title is required", variant: "destructive" });
            return;
        }
        if (!uid) return;
        setBusy(true);
        try {
            const payload = {
                title: form.title.trim(),
                category: form.category,
                competency: form.competency.trim(),
                activity_date: fromDateInput(form.activity_date),
                facility: form.facility.trim(),
                department: form.department.trim(),
                experience_level: form.experience_level,
                description: form.description,
                reflection: form.reflection,
                learning_outcome: form.learning_outcome,
                supervisor_name: form.supervisor_name.trim() || null,
                verification: form.verification,
                reference: null,
            };
            if (editing) {
                await updateRecord("clinical_log", editing.id, payload);
            } else {
                await createRecord("clinical_log", uid, payload);
            }
            setEditorOpen(false);
            toast({ title: editing ? "Entry updated" : "Entry recorded" });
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
            await softDeleteRecord("clinical_log", confirmDelete.id);
            setConfirmDelete(null);
            toast({ title: "Entry deleted" });
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold tracking-tight">Clinical logbook</h1>
                <Button onClick={openNew} size="sm" className="rounded-xl h-9">
                    <Plus className="h-4 w-4 mr-1" /> New
                </Button>
            </div>

            {showPrivacy && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex items-start gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                        <strong>De-identify everything.</strong> Never write patient names,
                        ID numbers, phone numbers, or any identifiable details. Record your
                        learning, not the patient.
                    </div>
                    <button
                        onClick={() => setShowPrivacy(false)}
                        className="text-[10px] text-amber-700 dark:text-amber-300 font-medium"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search activities…"
                    className="pl-9 h-10 rounded-xl"
                />
            </div>

            {filtered.length === 0 ? (
                <EmptyState
                    icon={Stethoscope}
                    title={query ? "No activities match" : "No activities recorded yet"}
                    description={query ? undefined : "Log procedures, skills and learning reflections."}
                    actionLabel={query ? undefined : "Record activity"}
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-2">
                    {filtered.map((l) => (
                        <Card key={l.id} className="rounded-xl">
                            <div className="flex items-start gap-3 p-3">
                                <div className="h-9 w-9 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                                    <Stethoscope className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                </div>
                                <button onClick={() => openEdit(l)} className="flex-1 min-w-0 text-left">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <p className="text-sm font-medium truncate">{l.title}</p>
                                        <Badge
                                            variant="secondary"
                                            className={`text-[10px] px-1.5 py-0 h-4 border-0 ${LEVEL_META[l.experience_level].color}`}
                                        >
                                            {LEVEL_META[l.experience_level].label}
                                        </Badge>
                                        {l.verification !== "self" && (
                                            <Badge
                                                variant="secondary"
                                                className="text-[10px] px-1.5 py-0 h-4 border-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                            >
                                                <CheckCircle2 className="h-2.5 w-2.5 mr-1" />
                                                {VERIFICATION_LABEL[l.verification]}
                                            </Badge>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                        {new Date(l.activity_date).toLocaleDateString(undefined, {
                                            day: "numeric",
                                            month: "short",
                                            year: "numeric",
                                        })}
                                        {l.competency && <> · {l.competency}</>}
                                        {l.department && <> · {l.department}</>}
                                    </p>
                                    {l.description && (
                                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                            {l.description}
                                        </p>
                                    )}
                                </button>
                                <button
                                    onClick={() => setConfirmDelete(l)}
                                    aria-label="Delete entry"
                                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
                <DialogContent className="rounded-2xl max-w-md max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {editing ? "Edit clinical entry" : "Record clinical activity"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div className="rounded-xl bg-amber-500/10 p-2 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5">
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            No patient identifiers. Describe the learning, not the person.
                        </div>
                        <div>
                            <Label className="text-xs">Activity title</Label>
                            <Input
                                value={form.title}
                                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                                placeholder="e.g. Inserted urinary catheter"
                                className="mt-1 h-10 rounded-xl"
                                autoFocus
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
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
                            <div>
                                <Label className="text-xs">Competency</Label>
                                <Input
                                    value={form.competency}
                                    onChange={(e) => setForm((f) => ({ ...f, competency: e.target.value }))}
                                    placeholder="Specific skill"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Date</Label>
                                <Input
                                    type="date"
                                    value={form.activity_date}
                                    onChange={(e) => setForm((f) => ({ ...f, activity_date: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">Level</Label>
                                <Select
                                    value={form.experience_level}
                                    onValueChange={(v) =>
                                        setForm((f) => ({ ...f, experience_level: v as ExperienceLevel }))
                                    }
                                >
                                    <SelectTrigger className="mt-1 h-10 rounded-xl">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="observed">Observed</SelectItem>
                                        <SelectItem value="assisted">Assisted</SelectItem>
                                        <SelectItem value="supervised">Under supervision</SelectItem>
                                        <SelectItem value="independent">Independent</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Facility</Label>
                                <Input
                                    value={form.facility}
                                    onChange={(e) => setForm((f) => ({ ...f, facility: e.target.value }))}
                                    placeholder="Optional"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">Department</Label>
                                <Input
                                    value={form.department}
                                    onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                                    placeholder="Optional"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div>
                            <Label className="text-xs">Description</Label>
                            <Textarea
                                value={form.description}
                                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                                placeholder="What did you do? (De-identified)"
                                rows={3}
                                className="mt-1 rounded-xl resize-none"
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Reflection</Label>
                            <Textarea
                                value={form.reflection}
                                onChange={(e) => setForm((f) => ({ ...f, reflection: e.target.value }))}
                                placeholder="What did you learn? What went well?"
                                rows={2}
                                className="mt-1 rounded-xl resize-none"
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Learning outcome</Label>
                            <Textarea
                                value={form.learning_outcome}
                                onChange={(e) => setForm((f) => ({ ...f, learning_outcome: e.target.value }))}
                                placeholder="Key takeaway"
                                rows={2}
                                className="mt-1 rounded-xl resize-none"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Supervisor (optional)</Label>
                                <Input
                                    value={form.supervisor_name}
                                    onChange={(e) => setForm((f) => ({ ...f, supervisor_name: e.target.value }))}
                                    placeholder="Name"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">Verification</Label>
                                <Select
                                    value={form.verification}
                                    onValueChange={(v) =>
                                        setForm((f) => ({ ...f, verification: v as FormState["verification"] }))
                                    }
                                >
                                    <SelectTrigger className="mt-1 h-10 rounded-xl">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="self">Self-recorded</SelectItem>
                                        <SelectItem value="supervisor_confirmed">Supervisor confirmed</SelectItem>
                                        <SelectItem value="institution_verified">Institution verified</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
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
                            {busy ? "Saving…" : editing ? "Save" : "Record"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this entry?"
                description="Removes it from your clinical logbook."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}