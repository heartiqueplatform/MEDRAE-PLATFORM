// src/components/MicroCase/comments/mutationQueue.ts
import { supabase } from "@/lib/supabaseClient";
import type { QueuedCommentMutation, CommentVariant } from "./types";
import { resolveEndpoints } from "./types";

const DB_NAME = "medrae_comments";
const DB_VERSION = 1;
const STORE = "mutations";

const MAX_RETRIES = 8;
const FLUSH_DEBOUNCE_MS = 300;
const FLUSH_INTERVAL_MS = 20_000;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") {
            reject(new Error("IndexedDB unavailable"));
            return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(STORE)) {
                const store = db.createObjectStore(STORE, { keyPath: "id" });
                store.createIndex("userId", "userId", { unique: false });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
    return dbPromise;
}

async function idbPut(m: QueuedCommentMutation): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(m);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function idbDelete(id: string): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function idbGet(id: string): Promise<QueuedCommentMutation | undefined> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(id);
        req.onsuccess = () => resolve(req.result as QueuedCommentMutation | undefined);
        req.onerror = () => reject(req.error);
    });
}

async function idbGetAllForUser(userId: string): Promise<QueuedCommentMutation[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const idx = tx.objectStore(STORE).index("userId");
        const req = idx.getAll(userId);
        req.onsuccess = () => resolve((req.result as QueuedCommentMutation[]) || []);
        req.onerror = () => reject(req.error);
    });
}

function mutationId(
    userId: string,
    variant: CommentVariant,
    commentId: string,
    kind: string
): string {
    return `${userId}:${variant}:${commentId}:${kind}`;
}

/* ── listeners ─────────────────────────────────────────────── */
type PendingListener = (pending: number) => void;
type ResultListener = (m: QueuedCommentMutation, result: "sent" | "rejected") => void;

const pendingListeners = new Set<PendingListener>();
const resultListeners = new Set<ResultListener>();

export function onQueueChange(fn: PendingListener): () => void {
    pendingListeners.add(fn);
    return () => pendingListeners.delete(fn);
}

export function onMutationResult(fn: ResultListener): () => void {
    resultListeners.add(fn);
    return () => resultListeners.delete(fn);
}

function emitPending(userId: string) {
    void pendingCountForUser(userId).then((n) =>
        pendingListeners.forEach((l) => l(n))
    );
}

function emitResult(m: QueuedCommentMutation, result: "sent" | "rejected") {
    resultListeners.forEach((l) => l(m, result));
}

/* ── public API ────────────────────────────────────────────── */
export async function enqueueCommentMutation(
    input: Omit<QueuedCommentMutation, "id" | "createdAt" | "retries">
): Promise<QueuedCommentMutation | null> {
    const id = mutationId(input.userId, input.variant, input.commentId, input.kind);
    const existing = await idbGet(id);

    if (input.kind === "like") {
        if (existing && existing.op !== input.op) {
            await idbDelete(id);
            return null;
        }
    }

    // Edit: keep the latest body if a later edit supersedes an earlier one.
    const next: QueuedCommentMutation = {
        ...input,
        id,
        createdAt: existing?.createdAt ?? Date.now(),
        retries: existing?.retries ?? 0,
    };
    await idbPut(next);
    scheduleFlush();
    return next;
}

export async function pendingMutationsForUser(
    userId: string
): Promise<QueuedCommentMutation[]> {
    try {
        return await idbGetAllForUser(userId);
    } catch {
        return [];
    }
}

export async function pendingCountForUser(userId: string): Promise<number> {
    return (await pendingMutationsForUser(userId)).length;
}

export async function clearQueueForUser(userId: string): Promise<void> {
    const items = await pendingMutationsForUser(userId);
    await Promise.all(items.map((m) => idbDelete(m.id)));
}

/* ── flush worker ──────────────────────────────────────────── */
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let intervalHandle: ReturnType<typeof setInterval> | null = null;
let flushing = false;
let activeUserId: string | null = null;

export function setQueueUser(userId: string | null) {
    activeUserId = userId;
    if (userId && !intervalHandle) {
        intervalHandle = setInterval(() => {
            if (activeUserId) void flushQueue(activeUserId);
        }, FLUSH_INTERVAL_MS);
    }
    if (!userId && intervalHandle) {
        clearInterval(intervalHandle);
        intervalHandle = null;
    }
}

function scheduleFlush() {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
        flushTimer = null;
        if (activeUserId) void flushQueue(activeUserId);
    }, FLUSH_DEBOUNCE_MS);
}

export async function flushQueue(userId: string): Promise<void> {
    if (flushing) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    flushing = true;
    try {
        const items = await pendingMutationsForUser(userId);
        items.sort((a, b) => a.createdAt - b.createdAt);
        for (const m of items) {
            const ok = await sendOne(m);
            if (ok === "sent") {
                await idbDelete(m.id);
                emitResult(m, "sent");
            } else if (ok === "rejected") {
                await idbDelete(m.id);
                emitResult(m, "rejected");
            } else {
                const next: QueuedCommentMutation = {
                    ...m,
                    retries: m.retries + 1,
                    lastError: "retry",
                };
                if (next.retries >= MAX_RETRIES) {
                    await idbDelete(m.id);
                    emitResult(m, "rejected");
                } else {
                    await idbPut(next);
                }
                break;
            }
        }
        emitPending(userId);
    } finally {
        flushing = false;
    }
}

type SendResult = "sent" | "retry" | "rejected";

async function sendOne(m: QueuedCommentMutation): Promise<SendResult> {
    const ep = resolveEndpoints(m.variant);
    try {
        if (m.kind === "like") {
            if (m.op === "add") {
                const { error } = await supabase
                    .from(ep.likesTable)
                    .upsert(
                        { comment_id: m.commentId, user_id: m.userId },
                        { onConflict: "comment_id,user_id" }
                    );
                if (error) return classify(error);
                return "sent";
            } else {
                const { error } = await supabase
                    .from(ep.likesTable)
                    .delete()
                    .match({ comment_id: m.commentId, user_id: m.userId });
                if (error) return classify(error);
                return "sent";
            }
        }

        if (m.kind === "edit") {
            const { error } = await supabase
                .from(ep.table)
                .update({ body: m.body ?? "" })
                .eq("id", m.commentId)
                .eq("user_id", m.userId);
            if (error) return classify(error);
            return "sent";
        }

        if (m.kind === "delete") {
            // soft delete — same as the previous online-only path
            const { error } = await supabase
                .from(ep.table)
                .update({ is_deleted: true })
                .eq("id", m.commentId)
                .eq("user_id", m.userId);
            if (error) return classify(error);
            return "sent";
        }

        return "rejected";
    } catch {
        return "retry";
    }
}

function classify(error: { code?: string; status?: number; message?: string }): SendResult {
    const status = error.status ?? 0;
    if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
        return "rejected";
    }
    return "retry";
}