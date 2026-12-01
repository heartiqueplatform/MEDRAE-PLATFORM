// src/workbench/pages/Documents.tsx
// Local-only document organiser. Files stay on device via IndexedDB Blobs.
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type WorkbenchDocument, type Attachment } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { getDeviceId } from "../db/device";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Plus, Trash2, FileText, Paperclip, Download, AlertCircle,
    FilePlus2, X,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SheetPanel, SheetField, SheetGrid, SheetFooter } from "../components/SheetPanel";
import {
    CARD, BTN_PRIMARY, BTN_SOFT, BTN_GHOST, BTN_DANGER,
    H1, INPUT, TEXTAREA,
} from "../ui/tokens";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB per file
const ACCEPTED_MIMES = [
    "application/pdf",
    "image/jpeg", "image/png", "image/webp",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const CATEGORIES = [
    "CV", "Academic certificate", "Practising licence", "Training certificate",
    "CPD certificate", "Identification", "Recommendation", "Employment", "Other",
];

const dateInput = (ms: number | null): string => {
    if (!ms) return "";
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const fromDateInput = (v: string): number | null =>
    v ? new Date(`${v}T00:00:00`).getTime() : null;

type FormState = {
    title: string;
    category: string;
    issue_date: string;
    expiry_date: string;
    issuer: string;
    notes: string;
};

const emptyForm = (): FormState => ({
    title: "",
    category: "CV",
    issue_date: "",
    expiry_date: "",
    issuer: "",
    notes: "",
});

function daysUntilExpiry(ms: number | null): number | null {
    if (!ms) return null;
    return Math.ceil((ms - Date.now()) / (24 * 60 * 60 * 1000));
}

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentsPage() {
    const { user } = useAuth();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<WorkbenchDocument | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<WorkbenchDocument | null>(null);
    const [fileError, setFileError] = useState<string | null>(null);

    const documents = useLiveQuery(
        () =>
            uid
                ? db.documents
                    .where("user_id")
                    .equals(uid)
                    .filter((d) => !d.deleted_at)
                    .toArray()
                    .then((rows) => rows.sort((a, b) => b.updated_at - a.updated_at))
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const expiringSoon = useMemo(() => {
        return documents.filter((d) => {
            const days = daysUntilExpiry(d.expiry_date);
            return days !== null && days >= 0 && days <= 60;
        });
    }, [documents]);

    function openNew() {
        setEditing(null);
        setForm(emptyForm());
        setPendingFile(null);
        setFileError(null);
        setEditorOpen(true);
    }

    function openEdit(d: WorkbenchDocument) {
        setEditing(d);
        setForm({
            title: d.title,
            category: d.category,
            issue_date: dateInput(d.issue_date),
            expiry_date: dateInput(d.expiry_date),
            issuer: d.issuer,
            notes: d.notes,
        });
        setPendingFile(null);
        setFileError(null);
        setEditorOpen(true);
    }

    async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setFileError(null);
        if (file.size > MAX_BYTES) {
            setFileError(`File is too large. Max ${MAX_BYTES / (1024 * 1024)} MB.`);
            e.target.value = "";
            return;
        }
        if (!ACCEPTED_MIMES.includes(file.type)) {
            setFileError("Unsupported type. Use PDF, JPG, PNG, WEBP, DOC or DOCX.");
            e.target.value = "";
            return;
        }
        setPendingFile(file);
    }

    async function handleSave() {
        if (!form.title.trim()) return;
        if (!uid) return;
        setBusy(true);
        try {
            let attachment_blob_id = editing?.attachment_blob_id ?? null;
            let attachment_mime = editing?.attachment_mime ?? null;
            let attachment_size = editing?.attachment_size ?? null;

            if (pendingFile) {
                if (editing?.attachment_blob_id) {
                    await db.attachments.delete(editing.attachment_blob_id);
                }
                const newAttachment: Attachment = {
                    id: crypto.randomUUID(),
                    user_id: uid,
                    created_at: Date.now(),
                    updated_at: Date.now(),
                    deleted_at: null,
                    version: 1,
                    device_id: getDeviceId(),
                    synced_at: null,
                    blob: pendingFile,
                    mime: pendingFile.type,
                    size: pendingFile.size,
                    filename: pendingFile.name,
                };
                await db.attachments.put(newAttachment);
                attachment_blob_id = newAttachment.id;
                attachment_mime = newAttachment.mime;
                attachment_size = newAttachment.size;
            }

            const payload = {
                title: form.title.trim(),
                category: form.category,
                issue_date: fromDateInput(form.issue_date),
                expiry_date: fromDateInput(form.expiry_date),
                issuer: form.issuer.trim(),
                notes: form.notes,
                attachment_blob_id,
                attachment_mime,
                attachment_size,
            };

            if (editing) {
                await updateRecord("document", editing.id, payload);
            } else {
                await createRecord("document", uid, payload);
            }
            setEditorOpen(false);
            setPendingFile(null);
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete() {
        if (!confirmDelete) return;
        setBusy(true);
        try {
            if (confirmDelete.attachment_blob_id) {
                await db.attachments.delete(confirmDelete.attachment_blob_id);
            }
            await softDeleteRecord("document", confirmDelete.id);
            setConfirmDelete(null);
        } finally {
            setBusy(false);
        }
    }

    async function handleDownload(d: WorkbenchDocument) {
        if (!d.attachment_blob_id) return;
        const att = await db.attachments.get(d.attachment_blob_id);
        if (!att) return;
        const url = URL.createObjectURL(att.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = att.filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    return (
        <div className="space-y-5 px-4 md:px-6 pb-24">
            {/* header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <h1 className={H1}>Documents</h1>
                <button
                    onClick={openNew}
                    className={`${BTN_PRIMARY} px-3.5 inline-flex items-center gap-1.5 text-sm`}
                >
                    <Plus className="h-4 w-4" /> New
                </button>
            </div>

            {/* expiring banner — tint only */}
            {expiringSoon.length > 0 && (
                <div className="rounded-2xl bg-amber-500/[0.08] dark:bg-amber-400/[0.10] p-3.5 flex items-start gap-3">
                    <div className="h-7 w-7 rounded-full bg-amber-500/15 dark:bg-amber-400/20 flex items-center justify-center shrink-0">
                        <AlertCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                            {expiringSoon.length} document{expiringSoon.length === 1 ? "" : "s"} expiring soon
                        </p>
                        <p className="text-[11px] text-amber-800/80 dark:text-amber-200/70 mt-0.5 leading-relaxed truncate">
                            {expiringSoon.slice(0, 2).map((d) => d.title).join(", ")}
                            {expiringSoon.length > 2 && ` +${expiringSoon.length - 2} more`}
                        </p>
                    </div>
                </div>
            )}

            {/* list */}
            {documents.length === 0 ? (
                <EmptyState
                    icon={FileText}
                    title="No documents yet"
                    description="Store certificates, licences and CVs locally on this device."
                    actionLabel="Add document"
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-2.5">
                    {documents.map((d) => {
                        const days = daysUntilExpiry(d.expiry_date);
                        const expired = days !== null && days < 0;
                        const soon = days !== null && days >= 0 && days <= 60;
                        return (
                            <div
                                key={d.id}
                                className={`${CARD} group overflow-hidden transition-all active:scale-[0.995]`}
                            >
                                <div className="flex items-start gap-3 p-3.5">
                                    {/* icon well */}
                                    <div className="h-9 w-9 rounded-xl bg-blue-500/10 dark:bg-blue-400/10 flex items-center justify-center shrink-0">
                                        <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    </div>

                                    {/* body */}
                                    <button
                                        onClick={() => openEdit(d)}
                                        className="flex-1 min-w-0 text-left"
                                    >
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <p className="text-sm font-medium truncate">{d.title}</p>
                                            {expired && (
                                                <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-rose-500/10 text-rose-600 dark:text-rose-400">
                                                    <span className="h-1 w-1 rounded-full bg-rose-500" />
                                                    Expired
                                                </span>
                                            )}
                                            {soon && (
                                                <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-amber-500/10 text-amber-700 dark:text-amber-400">
                                                    <span className="h-1 w-1 rounded-full bg-amber-500" />
                                                    {days}d left
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-1 tabular-nums">
                                            {d.category}
                                            {d.issuer && <> · {d.issuer}</>}
                                            {d.expiry_date && (
                                                <>
                                                    {" · "}
                                                    expires{" "}
                                                    {new Date(d.expiry_date).toLocaleDateString(undefined, {
                                                        day: "numeric",
                                                        month: "short",
                                                        year: "numeric",
                                                    })}
                                                </>
                                            )}
                                        </p>
                                        {d.attachment_blob_id && (
                                            <p className="text-[10px] text-muted-foreground/70 mt-1.5 flex items-center gap-1">
                                                <Paperclip className="h-2.5 w-2.5" />
                                                Attachment
                                                <span className="text-muted-foreground/40">·</span>
                                                <span className="tabular-nums">
                                                    {formatBytes(d.attachment_size ?? 0)}
                                                </span>
                                            </p>
                                        )}
                                    </button>

                                    {/* actions */}
                                    <div className="flex flex-col gap-0.5 shrink-0">
                                        {d.attachment_blob_id && (
                                            <button
                                                onClick={() => handleDownload(d)}
                                                aria-label="Download attachment"
                                                className={`${BTN_GHOST} h-7 w-7`}
                                            >
                                                <Download className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => setConfirmDelete(d)}
                                            aria-label="Delete document"
                                            className={`${BTN_DANGER} h-7 w-7 opacity-60 md:opacity-0 md:group-hover:opacity-100 transition-opacity`}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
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
                title={editing ? "Edit document" : "New document"}
                description={editing ? "Update the details below." : "Files stay on this device only."}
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
                            {busy ? "Saving…" : editing ? "Save changes" : "Add document"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pt-1">
                    <SheetField label="Title">
                        <Input
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="e.g. NCK practising licence"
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
                                    <SelectItem key={c} value={c}>{c}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Issue date">
                            <Input
                                type="date"
                                value={form.issue_date}
                                onChange={(e) => setForm((f) => ({ ...f, issue_date: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                        <SheetField label="Expiry date">
                            <Input
                                type="date"
                                value={form.expiry_date}
                                onChange={(e) => setForm((f) => ({ ...f, expiry_date: e.target.value }))}
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    <SheetField label="Issuer" hint="Optional">
                        <Input
                            value={form.issuer}
                            onChange={(e) => setForm((f) => ({ ...f, issuer: e.target.value }))}
                            placeholder="Issuing body"
                            className={INPUT}
                        />
                    </SheetField>

                    <SheetField label="Notes" hint="Optional">
                        <Textarea
                            value={form.notes}
                            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                            placeholder="Anything worth remembering…"
                            rows={2}
                            className={TEXTAREA}
                        />
                    </SheetField>

                    {/* attachment picker — custom, no native file input visible */}
                    <div>
                        <p className="text-[11px] font-medium text-muted-foreground px-0.5 mb-1.5">
                            Attachment
                        </p>

                        {/* current or picked file */}
                        {(pendingFile || (editing?.attachment_blob_id && !pendingFile)) && (
                            <div className="rounded-2xl bg-muted/40 px-3.5 py-3 flex items-center gap-3 mb-2">
                                <div className="h-8 w-8 rounded-xl bg-primary/10 dark:bg-primary/15 flex items-center justify-center shrink-0">
                                    <FileText className="h-4 w-4 text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs font-medium truncate">
                                        {pendingFile
                                            ? pendingFile.name
                                            : "Existing attachment"}
                                    </p>
                                    <p className="text-[10px] text-muted-foreground tabular-nums mt-0.5">
                                        {pendingFile
                                            ? formatBytes(pendingFile.size)
                                            : formatBytes(editing?.attachment_size ?? 0)}
                                    </p>
                                </div>
                                {pendingFile ? (
                                    <button
                                        type="button"
                                        onClick={() => setPendingFile(null)}
                                        aria-label="Remove file"
                                        className="h-6 w-6 rounded-full bg-muted-foreground/10 hover:bg-muted-foreground/20 flex items-center justify-center shrink-0 transition-colors"
                                    >
                                        <X className="h-3 w-3 text-muted-foreground" />
                                    </button>
                                ) : null}
                            </div>
                        )}

                        {/* picker button — label wraps hidden input */}
                        <label
                            className="flex items-center justify-center gap-2 h-10 rounded-xl bg-muted/50 text-sm font-medium text-foreground hover:bg-muted/70 active:scale-[0.98] transition-all cursor-pointer"
                        >
                            <FilePlus2 className="h-4 w-4 text-muted-foreground" />
                            {pendingFile || editing?.attachment_blob_id
                                ? "Replace file"
                                : "Choose file"}
                            <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                onChange={handleFileChange}
                                className="sr-only"
                            />
                        </label>

                        {fileError && (
                            <p className="text-[10px] text-rose-600 dark:text-rose-400 mt-1.5 px-0.5">
                                {fileError}
                            </p>
                        )}
                        {!fileError && (
                            <p className="text-[10px] text-muted-foreground/70 mt-1.5 px-0.5">
                                PDF, JPG, PNG, WEBP, DOC, DOCX · up to 5 MB
                            </p>
                        )}
                    </div>
                </div>
            </SheetPanel>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this document?"
                description="This removes the record and any attached file from this device."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}