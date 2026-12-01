// src/workbench/pages/Notes.tsx
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type Note } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Plus, Trash2, Search, NotebookPen, Pin, Star, Archive,
} from "lucide-react";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { SheetPanel, SheetField, SheetGrid, SheetFooter } from "../components/SheetPanel";
import {
    CARD, BTN_PRIMARY, BTN_SOFT, BTN_DANGER, H1, INPUT, TEXTAREA,
} from "../ui/tokens";

const FOLDERS = [
    "Clinical learning", "Academic", "Career", "Personal",
    "Professional", "Ideas",
];

type FormState = {
    title: string;
    body: string;
    folder: string;
    tags: string;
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
        if (!form.title.trim()) return;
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

    const allCount = notes.filter((n) => !n.archived).length;

    return (
        <div className="space-y-5 px-4 md:px-6 pb-24">
            {/* header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <h1 className={H1}>Notes</h1>
                <button
                    onClick={openNew}
                    className={`${BTN_PRIMARY} px-3.5 inline-flex items-center gap-1.5 text-sm`}
                >
                    <Plus className="h-4 w-4" /> New
                </button>
            </div>

            {/* search */}
            <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/70 pointer-events-none" />
                <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search notes…"
                    className={`pl-10 ${INPUT}`}
                />
            </div>

            {/* folder chips */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 md:-mx-6 md:px-6">
                <button
                    onClick={() => setFolder("all")}
                    className={`shrink-0 text-xs font-medium px-3 h-8 rounded-full transition-all active:scale-[0.97] ${folder === "all"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/60 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                        }`}
                >
                    All · {allCount}
                </button>
                {FOLDERS.map((f) => {
                    const active = folder === f;
                    return (
                        <button
                            key={f}
                            onClick={() => setFolder(f)}
                            className={`shrink-0 text-xs font-medium px-3 h-8 rounded-full transition-all active:scale-[0.97] ${active
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted/60 text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                                }`}
                        >
                            {f} · {foldersWithCount.get(f) ?? 0}
                        </button>
                    );
                })}
            </div>

            {/* notes grid */}
            {visible.length === 0 ? (
                <EmptyState
                    icon={NotebookPen}
                    title={query ? "No notes match" : "No notes yet"}
                    description={query ? undefined : "Capture clinical learning, ideas, and reflections."}
                    actionLabel={query ? undefined : "Create note"}
                    onAction={openNew}
                />
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {visible.map((n) => {
                        const previewDate = new Date(n.updated_at).toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                        });
                        return (
                            <div
                                key={n.id}
                                className={`${CARD} group overflow-hidden transition-all active:scale-[0.995]`}
                            >
                                <div className="p-3.5">
                                    {/* top row: title + flags */}
                                    <div className="flex items-start gap-2">
                                        <button
                                            onClick={() => openEdit(n)}
                                            className="flex-1 min-w-0 text-left"
                                        >
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                {n.pinned && (
                                                    <Pin className="h-3 w-3 text-primary shrink-0" fill="currentColor" />
                                                )}
                                                {n.favourite && (
                                                    <Star className="h-3 w-3 text-amber-500 shrink-0" fill="currentColor" />
                                                )}
                                                <p className="text-sm font-medium truncate">{n.title}</p>
                                            </div>
                                            {n.body && (
                                                <p className="text-[11px] text-muted-foreground/80 mt-1.5 line-clamp-2 leading-relaxed">
                                                    {n.body}
                                                </p>
                                            )}
                                        </button>
                                    </div>

                                    {/* meta row */}
                                    <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                                        <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider bg-muted/70 text-muted-foreground">
                                            {n.folder}
                                        </span>
                                        {n.tags.slice(0, 2).map((t) => (
                                            <span
                                                key={t}
                                                className="text-[10px] text-muted-foreground/70"
                                            >
                                                #{t}
                                            </span>
                                        ))}
                                        {n.tags.length > 2 && (
                                            <span className="text-[10px] text-muted-foreground/50">
                                                +{n.tags.length - 2}
                                            </span>
                                        )}
                                        <span className="text-[10px] text-muted-foreground/60 ml-auto tabular-nums">
                                            {previewDate}
                                        </span>
                                    </div>

                                    {/* actions row — no divider */}
                                    <div className="flex items-center gap-0.5 mt-2.5 -mx-1">
                                        <button
                                            onClick={() => togglePin(n)}
                                            className={`h-7 px-2 rounded-lg text-[10px] font-medium flex items-center gap-1 transition-colors active:scale-[0.97] ${n.pinned
                                                ? "text-primary bg-primary/10"
                                                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                                                }`}
                                        >
                                            <Pin className="h-3 w-3" />
                                            {n.pinned ? "Pinned" : "Pin"}
                                        </button>
                                        <button
                                            onClick={() => toggleFavourite(n)}
                                            aria-label={n.favourite ? "Unfavourite" : "Favourite"}
                                            className={`h-7 w-7 rounded-lg flex items-center justify-center transition-colors active:scale-[0.97] ${n.favourite
                                                ? "text-amber-500 bg-amber-500/10"
                                                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                                                }`}
                                        >
                                            <Star className="h-3 w-3" fill={n.favourite ? "currentColor" : "none"} />
                                        </button>
                                        <button
                                            onClick={() => setConfirmDelete(n)}
                                            aria-label="Delete note"
                                            className={`${BTN_DANGER} ml-auto`}
                                        >
                                            <Trash2 className="h-3 w-3" />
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
                title={editing ? "Edit note" : "New note"}
                description={editing ? "Update the details below." : "Write freely. Nothing leaves your device."}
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
                            {busy ? "Saving…" : editing ? "Save changes" : "Create note"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pt-1">
                    <SheetField label="Title">
                        <Input
                            value={form.title}
                            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                            placeholder="Give this note a title"
                            className={INPUT}
                            autoFocus
                        />
                    </SheetField>

                    <SheetField label="Body">
                        <Textarea
                            value={form.body}
                            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                            placeholder="Write freely…"
                            rows={8}
                            className={TEXTAREA}
                        />
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Folder">
                            <Select
                                value={form.folder}
                                onValueChange={(v) => setForm((f) => ({ ...f, folder: v }))}
                            >
                                <SelectTrigger className={`${INPUT} w-full`}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {FOLDERS.map((f) => (
                                        <SelectItem key={f} value={f}>{f}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </SheetField>
                        <SheetField label="Tags" hint="Comma separated">
                            <Input
                                value={form.tags}
                                onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                                placeholder="exam, icu"
                                className={INPUT}
                            />
                        </SheetField>
                    </SheetGrid>

                    {/* toggles — replaced checkboxes with rows */}
                    <div className="rounded-2xl bg-muted/40 overflow-hidden">
                        <ToggleRow
                            icon={Pin}
                            label="Pin to top"
                            active={form.pinned}
                            onToggle={() => setForm((f) => ({ ...f, pinned: !f.pinned }))}
                        />
                        <ToggleRow
                            icon={Star}
                            label="Favourite"
                            active={form.favourite}
                            onToggle={() => setForm((f) => ({ ...f, favourite: !f.favourite }))}
                        />
                        <ToggleRow
                            icon={Archive}
                            label="Archive"
                            active={form.archived}
                            onToggle={() => setForm((f) => ({ ...f, archived: !f.archived }))}
                            last
                        />
                    </div>
                </div>
            </SheetPanel>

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

// ── toggle row ──────────────────────────────────────────────
function ToggleRow({
    icon: Icon, label, active, onToggle, last,
}: {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    active: boolean;
    onToggle: () => void;
    last?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onToggle}
            className={`w-full flex items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50 active:bg-muted/70 ${last ? "" : ""
                }`}
        >
            <span className="flex items-center gap-2.5 text-sm font-medium">
                <Icon className={`h-4 w-4 ${active ? "text-primary" : "text-muted-foreground"}`} />
                {label}
            </span>
            <span
                className={`relative h-6 w-10 rounded-full transition-colors ${active ? "bg-primary" : "bg-muted-foreground/30"
                    }`}
            >
                <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${active ? "translate-x-[18px]" : "translate-x-0.5"
                        }`}
                />
            </span>
        </button>
    );
}