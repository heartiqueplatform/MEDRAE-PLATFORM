// src/workbench/pages/ClinicalLog.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type ClinicalLog, type ExperienceLevel } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Plus, Trash2, Search, ShieldAlert, Stethoscope, CheckCircle2, X,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SheetPanel, SheetField, SheetGrid, SheetFooter } from "../components/SheetPanel";
import {
    CARD, BTN_PRIMARY, BTN_SOFT, BTN_DANGER, H1, INPUT, TEXTAREA,
} from "../ui/tokens";

const CATEGORIES = [
    "Patient assessment", "Medication administration", "Wound care",
    "Infection prevention", "Maternal care", "Newborn care",
    "Emergency care", "Documentation", "Patient education",
    "Clinical procedures", "Other",
];

const LEVEL_META: Record<ExperienceLevel, { label: string; tint: string; text: string; dot: string }> = {
    observed: {
        label: "Observed",
        tint: "bg-slate-500/10 dark:bg-slate-400/10",
        text: "text-slate-600 dark:text-slate-400",
        dot: "bg-slate-500",
    },
    assisted: {
        label: "Assisted",
        tint: "bg-blue-500/10 dark:bg-blue-400/10",
        text: "text-blue-600 dark:text-blue-400",
        dot: "bg-blue-500",
    },
    supervised: {
        label: "Supervised",
        tint: "bg-amber-500/10 dark:bg-amber-400/10",
        text: "text-amber-600 dark:text-amber-400",
        dot: "bg-amber-500",
    },
    independent: {
        label: "Independent",
        tint: "bg-emerald-500/10 dark:bg-emerald-400/10",
        text: "text-emerald-600 dark:text-emerald-400",
        dot: "bg-emerald-500",
    },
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
        if (!form.title.trim()) return;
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
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="space-y-5 px-4 md:px-6 pb-24">
            {/* header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <h1 className={H1}>Clinical logbook</h1>
                <button
                    onClick={openNew}
                    className={`${BTN_PRIMARY} px-3.5 inline-flex items-center gap-1.5 text-sm`}
                >
                    <Plus className="h-4 w-4" /> New
                </button>
            </div>

            {/* privacy banner — tint + icon only, no border */}
            {showPrivacy && (
                <div className="rounded-2xl bg-amber-500/[0.08] dark:bg-amber-400/[0.10] p-3.5 flex items-start gap-3">
                    <div className="h-7 w-7 rounded-full bg-amber-500/15 dark:bg-amber-400/20 flex items-center justify-center shrink-0">
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                            De-identify everything
                        </p>
                        <p className="text-[11px] text-amber-800/80 dark:text-amber-200/70 mt-0.5 leading-relaxed">
                            Never write patient names, IDs, phone numbers, or identifiable details.
                            Record the learning, not the patient.
                        </p>
                    </div>
                    <button
                        onClick={() => setShowPrivacy(false)}
                        aria-label="Dismiss"
                        className="h-6 w-6 rounded-full bg-amber-500/10 hover:bg-amber-500/20 dark:bg-amber-400/10 dark:hover:bg-amber-400/20 flex items-center justify-center shrink-0 transition-colors"
                    >
                        <X className="h-3 w-3 text-amber-700 dark:text-amber-300" />
                    </button>
                </div>
            )}

            {/* search */}
            <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/70 pointer-events-none" />
                <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search activities…"
                    className={`pl-10 ${INPUT}`}
                />
            </div>

            {/* list */}
            {filtered.length === 0 ? (
                <EmptyState
                    icon={Stethoscope}
                    title={query ? "No activities match" : "No activities recorded yet"}
                    description={query ? undefined : "Log procedures, skills and learning reflections."}
                    actionLabel={query ? undefined : "Record activity"}
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-2.5">
                    {filtered.map((l) => {
                        const level = LEVEL_META[l.experience_level];
                        return (
                            <div
                                key={l.id}
                                className={`${CARD} group overflow-hidden transition-all active:scale-[0.995]`}
                            >
                                <div className="flex items-start gap-3 p-3.5">
                                    {/* icon */}
                                    <div className="h-9 w-9 rounded-xl bg-emerald-500/10 dark:bg-emerald-400/10 flex items-center justify-center shrink-0">
                                        <Stethoscope className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    </div>

                                    {/* body */}
                                    <button
                                        onClick={() => openEdit(l)}
                                        className="flex-1 min-w-0 text-left"
                                    >
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <p className="text-sm font-medium truncate">{l.title}</p>
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${level.tint} ${level.text}`}
                                            >
                                                <span className={`h-1 w-1 rounded-full ${level.dot}`} />
                                                {level.label}
                                            </span>
                                            {l.verification !== "self" && (
                                                <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                                    {VERIFICATION_LABEL[l.verification]}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-1 tabular-nums">
                                            {new Date(l.activity_date).toLocaleDateString(undefined, {
                                                day: "numeric",
                                                month: "short",
                                                year: "numeric",
                                            })}
                                            {l.competency && <> · {l.competency}</>}
                                            {l.department && <> · {l.department}</>}
                                        </p>
                                        {l.description && (
                                            <p className="text-xs text-muted-foreground/80 mt-1.5 line-clamp-2 leading-relaxed">
                                                {l.description}
                                            </p>
                                        )}
                                    </button>

                                    {/* delete */}
                                    <button
                                        onClick={() => setConfirmDelete(l)}
                                        aria-label="Delete entry"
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
                title={editing ? "Edit clinical entry" : "Record activity"}
                description={editing ? "Update the details below." : "De-identified learning only."}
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
                            {busy ? "Saving…" : editing ? "Save changes" : "Record"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pt-1">
                    {/* inline privacy reminder — tint only */}
                    <div className="rounded-2xl bg-amber-500/[0.08] dark:bg-amber-400/[0.10] px-3.5 py-2.5 flex items-start gap-2.5">
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                            No patient identifiers. Describe the learning, not the person.
                        </p>
                    </div>

                    <SheetField label="Activity title">
                        <Input
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="e.g. Inserted urinary catheter"
                            className={INPUT}
                            autoFocus
                        />
                    </SheetField>

                    <SheetGrid>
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
                        <SheetField label="Competency">
                            <Input
                                value={form.competency}
                                onChange={(e) => setForm((f) => ({ ...f, competency: e.target.value }))}
                                placeholder="Specific skill"
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetGrid>
                        <SheetField label="Date">
                            <Input
                                type="date"
                                value={form.activity_date}
                                onChange={(e) => setForm((f) => ({ ...f, activity_date: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Level">
                            <Select
                                value={form.experience_level}
                                onValueChange={(v) =>
                                    setForm((f) => ({ ...f, experience_level: v as ExperienceLevel }))
                                }
                            >
                                <SelectTrigger className={`${INPUT} w-full`}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="observed">Observed</SelectItem>
                                    <SelectItem value="assisted">Assisted</SelectItem>
                                    <SelectItem value="supervised">Under supervision</SelectItem>
                                    <SelectItem value="independent">Independent</SelectItem>
                                </SelectContent>
                            </Select>
                        </SheetField>
                    </SheetGrid>

                    <SheetGrid>
                        <SheetField label="Facility" hint="Optional">
                            <Input
                                value={form.facility}
                                onChange={(e) => setForm((f) => ({ ...f, facility: e.target.value }))}
                                placeholder="Hospital"
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Department" hint="Optional">
                            <Input
                                value={form.department}
                                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                                placeholder="Ward"
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetField label="Description">
                        <Textarea
                            value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="What did you do? (De-identified)"
                            rows={3}
                            className={TEXTAREA}
                        />
                    </SheetField>

                    <SheetField label="Reflection">
                        <Textarea
                            value={form.reflection}
                            onChange={(e) => setForm((f) => ({ ...f, reflection: e.target.value }))}
                            placeholder="What did you learn? What went well?"
                            rows={2}
                            className={TEXTAREA}
                        />
                    </SheetField>

                    <SheetField label="Learning outcome">
                        <Textarea
                            value={form.learning_outcome}
                            onChange={(e) => setForm((f) => ({ ...f, learning_outcome: e.target.value }))}
                            placeholder="Key takeaway"
                            rows={2}
                            className={TEXTAREA}
                        />
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Supervisor" hint="Optional">
                            <Input
                                value={form.supervisor_name}
                                onChange={(e) => setForm((f) => ({ ...f, supervisor_name: e.target.value }))}
                                placeholder="Name"
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Verification">
                            <Select
                                value={form.verification}
                                onValueChange={(v) =>
                                    setForm((f) => ({ ...f, verification: v as FormState["verification"] }))
                                }
                            >
                                <SelectTrigger className={`${INPUT} w-full`}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="self">Self-recorded</SelectItem>
                                    <SelectItem value="supervisor_confirmed">Supervisor confirmed</SelectItem>
                                    <SelectItem value="institution_verified">Institution verified</SelectItem>
                                </SelectContent>
                            </Select>
                        </SheetField>
                    </SheetGrid>
                </div>
            </SheetPanel>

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