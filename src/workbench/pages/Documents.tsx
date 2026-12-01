// src/workbench/pages/Documents.tsx
// Local-only document organiser. Files stay on device via IndexedDB Blobs.
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type WorkbenchDocument, type Attachment } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { getDeviceId } from "../db/device";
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
import { Plus, Trash2, FileText, Paperclip, Download, AlertCircle } from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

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

export default function DocumentsPage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<WorkbenchDocument | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<WorkbenchDocument | null>(null);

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
        setEditorOpen(true);
    }

    async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > MAX_BYTES) {
            toast({
                title: "File too large",
                description: `Max ${MAX_BYTES / (1024 * 1024)} MB.`,
                variant: "destructive",
            });
            return;
        }
        if (!ACCEPTED_MIMES.includes(file.type)) {
            toast({
                title: "Unsupported file type",
                description: "Use PDF, JPG, PNG, WEBP, DOC or DOCX.",
                variant: "destructive",
            });
            return;
        }
        setPendingFile(file);
    }

    async function handleSave() {
        if (!form.title.trim()) {
            toast({ title: "Title required", variant: "destructive" });
            return;
        }
        if (!uid) return;
        setBusy(true);
        try {
            let attachment_blob_id = editing?.attachment_blob_id ?? null;
            let attachment_mime = editing?.attachment_mime ?? null;
            let attachment_size = editing?.attachment_size ?? null;

            if (pendingFile) {
                // Remove old attachment if replacing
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
            toast({ title: editing ? "Document updated" : "Document added" });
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
            if (confirmDelete.attachment_blob_id) {
                await db.attachments.delete(confirmDelete.attachment_blob_id);
            }
            await softDeleteRecord("document", confirmDelete.id);
            setConfirmDelete(null);
            toast({ title: "Document deleted" });
        } finally {
            setBusy(false);
        }
    }

    async function handleDownload(d: WorkbenchDocument) {
        if (!d.attachment_blob_id) return;
        const att = await db.attachments.get(d.attachment_blob_id);
        if (!att) {
            toast({ title: "File not found", variant: "destructive" });
            return;
        }
        const url = URL.createObjectURL(att.blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = att.filename;
        a.click();
        URL.revokeObjectURL(url);
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold tracking-tight">Documents</h1>
                <Button onClick={openNew} size="sm" className="rounded-xl h-9">
                    <Plus className="h-4 w-4 mr-1" /> New
                </Button>
            </div>

            {expiringSoon.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1 text-xs">
                        <strong className="text-amber-900 dark:text-amber-200">
                            {expiringSoon.length} document{expiringSoon.length === 1 ? "" : "s"} expiring soon
                        </strong>
                        <p className="text-muted-foreground mt-0.5">
                            {expiringSoon.slice(0, 2).map((d) => d.title).join(", ")}
                            {expiringSoon.length > 2 && ` +${expiringSoon.length - 2} more`}
                        </p>
                    </div>
                </div>
            )}

            {documents.length === 0 ? (
                <EmptyState
                    icon={FileText}
                    title="No documents yet"
                    description="Store certificates, licences and CVs locally on this device."
                    actionLabel="Add document"
                    onAction={openNew}
                />
            ) : (
                <div className="space-y-2">
                    {documents.map((d) => {
                        const days = daysUntilExpiry(d.expiry_date);
                        const expired = days !== null && days < 0;
                        const soon = days !== null && days >= 0 && days <= 60;
                        return (
                            <Card key={d.id} className="rounded-xl">
                                <div className="flex items-start gap-3 p-3">
                                    <div className="h-9 w-9 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                                        <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                                    </div>
                                    <button onClick={() => openEdit(d)} className="flex-1 min-w-0 text-left">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="text-sm font-medium truncate">{d.title}</p>
                                            {expired && (
                                                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 border-0 bg-rose-500/15 text-rose-600">
                                                    Expired
                                                </Badge>
                                            )}
                                            {soon && (
                                                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 border-0 bg-amber-500/15 text-amber-700">
                                                    {days}d left
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-0.5">
                                            {d.category}
                                            {d.issuer && ` · ${d.issuer}`}
                                            {d.expiry_date && (
                                                <> · expires {new Date(d.expiry_date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</>
                                            )}
                                        </p>
                                        {d.attachment_blob_id && (
                                            <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                                                <Paperclip className="h-2.5 w-2.5" /> Attachment ·{" "}
                                                {((d.attachment_size ?? 0) / 1024).toFixed(0)} KB
                                            </p>
                                        )}
                                    </button>
                                    <div className="flex flex-col gap-0.5">
                                        {d.attachment_blob_id && (
                                            <button
                                                onClick={() => handleDownload(d)}
                                                aria-label="Download attachment"
                                                className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted"
                                            >
                                                <Download className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => setConfirmDelete(d)}
                                            aria-label="Delete document"
                                            className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
                <DialogContent className="rounded-2xl max-w-md max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {editing ? "Edit document" : "New document"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div>
                            <Label className="text-xs">Title</Label>
                            <Input
                                value={form.title}
                                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                                placeholder="e.g. NCK practising licence"
                                className="mt-1 h-10 rounded-xl"
                                autoFocus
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
                                <Label className="text-xs">Issue date</Label>
                                <Input
                                    type="date"
                                    value={form.issue_date}
                                    onChange={(e) => setForm((f) => ({ ...f, issue_date: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                            <div>
                                <Label className="text-xs">Expiry date</Label>
                                <Input
                                    type="date"
                                    value={form.expiry_date}
                                    onChange={(e) => setForm((f) => ({ ...f, expiry_date: e.target.value }))}
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div>
                            <Label className="text-xs">Issuer</Label>
                            <Input
                                value={form.issuer}
                                onChange={(e) => setForm((f) => ({ ...f, issuer: e.target.value }))}
                                placeholder="Optional"
                                className="mt-1 h-10 rounded-xl"
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Notes</Label>
                            <Textarea
                                value={form.notes}
                                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                                rows={2}
                                className="mt-1 rounded-xl resize-none"
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Attachment (local only)</Label>
                            <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                                onChange={handleFileChange}
                                className="mt-1 w-full text-xs file:h-9 file:rounded-lg file:border-0 file:bg-primary file:text-primary-foreground file:text-xs file:font-medium file:px-3 file:mr-2"
                            />
                            {pendingFile && (
                                <p className="text-[10px] text-muted-foreground mt-1">
                                    {pendingFile.name} · {(pendingFile.size / 1024).toFixed(0)} KB
                                </p>
                            )}
                            {editing?.attachment_blob_id && !pendingFile && (
                                <p className="text-[10px] text-muted-foreground mt-1">
                                    Existing attachment will be replaced if you pick a new file.
                                </p>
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
                        <Button onClick={handleSave} className="rounded-xl h-10" disabled={busy}>
                            {busy ? "Saving…" : editing ? "Save" : "Add"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this document?"
                description="This removes the record AND any attached file from this device."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}