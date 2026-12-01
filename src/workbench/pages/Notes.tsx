// src/workbench/pages/Notes.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Note } from "../db/schema";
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
    Plus, Trash2, Search, NotebookPen, Pin, Star, Archive,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useToast } from "@/components/ui/use-toast";

const FOLDERS = [
    "Clinical learning", "Academic", "Career", "Personal",
    "Professional", "Ideas",
];

type FormState = {
    title: string;
    body: string;
    folder: string;
    tags: string; // comma-separated
    pinned: boolean;
    favourite: boolean;
    archived: boolean;
};

const emptyForm = (): FormState => ({
    title: "",
    body: "",
    folder: "Personal",
    tags: "",
    pinned: false,
    favourite: false,
    archived: false,
});

export default function NotesPage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [query, setQuery] = useState("");
    const [folder, setFolder] = useState<string>("all");
    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<Note | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<Note | null>(null);

    const notes = useLiveQuery(
        () =>
            uid
                ? db.notes
                    .where("user_id")
                    .equals(uid)
                    .filter((n) => !n.deleted_at)
                    .toArray()
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const visible = useMemo(() => {
        let rows = notes;
        if (folder !== "all") rows = rows.filter((n) => n.folder === folder);
        if (query.trim()) {
            const q = query.trim().toLowerCase();
            rows = rows.filter(
                (n) =>
                    n.title.toLowerCase().includes(q) ||
                    n.body.toLowerCase().includes(q) ||
                    n.tags.some((t) => t.toLowerCase().includes(q)),
            );
        }
        return [...rows].sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return b.updated_at - a.updated_at;
        });
    }, [notes, folder, query]);

    function openNew() {
        setEditing(null);
        setForm(emptyForm());
        setEditorOpen(true);
    }

    function openEdit(n: Note) {
        setEditing(n);
        setForm({
            title: n.title,
            body: n.body,
            folder: n.folder,
            tags: n.tags.join(", "),
            pinned: n.pinned,
            favourite: n.favourite,
            archived: n.archived,
        });
        setEditorOpen(true);
    }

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
                body: form.body,
                folder: form.folder,
                tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
                pinned: form.pinned,
                favourite: form.favourite,
                archived: form.archived,
            };
            if (editing) {
                await updateRecord("note", editing.id, payload);
            } else {
                await createRecord("note", uid, payload);
            }
            setEditorOpen(false);
            toast({ title: editing ? "Note updated" : "Note created" });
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
            await softDeleteRecord("note", confirmDelete.id);
            setConfirmDelete(null);
            toast({ title: "Note deleted" });
        } finally {
            setBusy(false);
        }
    }

    async function togglePin(n: Note) {
        await updateRecord("note", n.id, { pinned: !n.pinned });
    }
    async function toggleFavourite(n: Note) {
        await updateRecord("note", n.id, { favourite: !n.favourite });
    }

    const foldersWithCount = useMemo(() => {
        const map = new Map<string, number>();
        for (const f of FOLDERS) map.set(f, 0);
        for (const n of notes) {
            if (!n.archived) map.set(n.folder, (map.get(n.folder) ?? 0) + 1);
        }
        return map;
    }, [notes]);

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold tracking-tight">Notes</h1>
                <Button onClick={openNew} size="sm" className="rounded-xl h-9">
                    <Plus className="h-4 w-4 mr-1" /> New
                </Button>
            </div>

            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search notes…"
                    className="pl-9 h-10 rounded-xl"
                />
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
                <button
                    onClick={() => setFolder("all")}
                    className={`shrink-0 text-xs font-medium px-3 py-1.5 rounded-full transition-colors ${folder === "all"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                        }`}
                >
                    All · {notes.filter((n) => !n.archived).length}
                </button>
                {FOLDERS.map((f) => (
                    <button
                        key={f}
                        onClick={() => setFolder(f)}
                        className={`shrink-0 text-xs font-medium px-3 py-1.5 rounded-full transition-colors ${folder === f
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground hover:bg-muted/80"
                            }`}
                    >
                        {f} · {foldersWithCount.get(f) ?? 0}
                    </button>
                ))}
            </div>

            {visible.length === 0 ? (
                <EmptyState
                    icon={NotebookPen}
                    title={query ? "No notes match" : "No notes yet"}
                    description={query ? undefined : "Capture clinical learning, ideas, and reflections."}
                    actionLabel={query ? undefined : "Create note"}
                    onAction={openNew}
                />
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {visible.map((n) => (
                        <Card key={n.id} className="rounded-xl">
                            <div className="p-3">
                                <div className="flex items-start gap-2">
                                    <button
                                        onClick={() => openEdit(n)}
                                        className="flex-1 min-w-0 text-left"
                                    >
                                        <div className="flex items-center gap-1.5">
                                            {n.pinned && <Pin className="h-3 w-3 text-primary shrink-0" />}
                                            {n.favourite && <Star className="h-3 w-3 text-amber-500 shrink-0 fill-amber-500" />}
                                            <p className="text-sm font-medium truncate">{n.title}</p>
                                        </div>
                                        {n.body && (
                                            <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                                                {n.body}
                                            </p>
                                        )}
                                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                            <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4 border-0">
                                                {n.folder}
                                            </Badge>
                                            {n.tags.slice(0, 2).map((t) => (
                                                <span
                                                    key={t}
                                                    className="text-[9px] text-muted-foreground"
                                                >
                                                    #{t}
                                                </span>
                                            ))}
                                            <span className="text-[9px] text-muted-foreground ml-auto">
                                                {new Date(n.updated_at).toLocaleDateString(undefined, {
                                                    day: "numeric",
                                                    month: "short",
                                                })}
                                            </span>
                                        </div>
                                    </button>
                                </div>
                                <div className="flex items-center gap-0.5 mt-2 pt-2 border-t border-border/50">
                                    <button
                                        onClick={() => togglePin(n)}
                                        className={`h-7 px-2 rounded-md text-[10px] flex items-center gap-1 ${n.pinned ? "text-primary" : "text-muted-foreground"
                                            } hover:bg-muted`}
                                    >
                                        <Pin className="h-3 w-3" /> {n.pinned ? "Pinned" : "Pin"}
                                    </button>
                                    <button
                                        onClick={() => toggleFavourite(n)}
                                        className={`h-7 px-2 rounded-md text-[10px] flex items-center gap-1 ${n.favourite ? "text-amber-500" : "text-muted-foreground"
                                            } hover:bg-muted`}
                                    >
                                        <Star className="h-3 w-3" />
                                    </button>
                                    <button
                                        onClick={() => setConfirmDelete(n)}
                                        className="h-7 w-7 ml-auto rounded-md flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                        aria-label="Delete note"
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </button>
                                </div>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
                <DialogContent className="rounded-2xl max-w-lg max-h-[90dvh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {editing ? "Edit note" : "New note"}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3">
                        <div>
                            <Label className="text-xs">Title</Label>
                            <Input
                                value={form.title}
                                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                                placeholder="Give this note a title"
                                className="mt-1 h-10 rounded-xl"
                                autoFocus
                            />
                        </div>
                        <div>
                            <Label className="text-xs">Body</Label>
                            <Textarea
                                value={form.body}
                                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                                placeholder="Write freely…"
                                rows={10}
                                className="mt-1 rounded-xl resize-none"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-xs">Folder</Label>
                                <Select
                                    value={form.folder}
                                    onValueChange={(v) => setForm((f) => ({ ...f, folder: v }))}
                                >
                                    <SelectTrigger className="mt-1 h-10 rounded-xl">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {FOLDERS.map((f) => (
                                            <SelectItem key={f} value={f}>{f}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div>
                                <Label className="text-xs">Tags (comma separated)</Label>
                                <Input
                                    value={form.tags}
                                    onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                                    placeholder="e.g. exam, icu"
                                    className="mt-1 h-10 rounded-xl"
                                />
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <label className="flex items-center gap-1.5 text-xs">
                                <input
                                    type="checkbox"
                                    checked={form.pinned}
                                    onChange={(e) => setForm((f) => ({ ...f, pinned: e.target.checked }))}
                                    className="h-3.5 w-3.5 rounded accent-primary"
                                />
                                Pin to top
                            </label>
                            <label className="flex items-center gap-1.5 text-xs">
                                <input
                                    type="checkbox"
                                    checked={form.favourite}
                                    onChange={(e) => setForm((f) => ({ ...f, favourite: e.target.checked }))}
                                    className="h-3.5 w-3.5 rounded accent-primary"
                                />
                                Favourite
                            </label>
                            <label className="flex items-center gap-1.5 text-xs">
                                <input
                                    type="checkbox"
                                    checked={form.archived}
                                    onChange={(e) => setForm((f) => ({ ...f, archived: e.target.checked }))}
                                    className="h-3.5 w-3.5 rounded accent-primary"
                                />
                                Archive
                            </label>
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
                            {busy ? "Saving…" : editing ? "Save" : "Create note"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this note?"
                description="Removes it from this device."
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}