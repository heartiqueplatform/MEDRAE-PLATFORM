// src/components/flashcard/mutationQueue.ts
import { supabase } from "@/lib/supabaseClient";
import type { QueuedMutation } from "./types";

const DB_NAME = "medrae_flashcards";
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

async function idbPut(m: QueuedMutation): Promise<void> {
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

async function idbGet(id: string): Promise<QueuedMutation | undefined> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(id);
        req.onsuccess = () => resolve(req.result as QueuedMutation | undefined);
        req.onerror = () => reject(req.error);
    });
}

async function idbGetAllForUser(userId: string): Promise<QueuedMutation[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const idx = tx.objectStore(STORE).index("userId");
        const req = idx.getAll(userId);
        req.onsuccess = () => resolve((req.result as QueuedMutation[]) || []);
        req.onerror = () => reject(req.error);
    });
}

function mutationId(userId: string, cardId: string, kind: string): string {
    return `${userId}:${cardId}:${kind}`;
}

/* ────────────────────────────────────────────────────────────────
   Event listeners
   ──────────────────────────────────────────────────────────────── */

type PendingListener = (pending: number) => void;
type ResultListener = (m: QueuedMutation, result: "sent" | "rejected") => void;

const pendingListeners = new Set<PendingListener>();
const resultListeners = new Set<ResultListener>();

export function onQueueChange(fn: PendingListener): () => void {
    pendingListeners.add(fn);
    return () => pendingListeners.delete(fn);
}

/** Fires only on final outcome: sent (server confirmed) or rejected (server said no). */
export function onMutationResult(fn: ResultListener): () => void {
    resultListeners.add(fn);
    return () => resultListeners.delete(fn);
}

function emitPending(userId: string) {
    void pendingCountForUser(userId).then((n) =>
        pendingListeners.forEach((l) => l(n))
    );
}

function emitResult(m: QueuedMutation, result: "sent" | "rejected") {
    resultListeners.forEach((l) => l(m, result));
}

/* ────────────────────────────────────────────────────────────────
   Public API
   ──────────────────────────────────────────────────────────────── */

export async function enqueueMutation(
    input: Omit<QueuedMutation, "id" | "createdAt" | "retries">
): Promise<QueuedMutation | null> {
    const id = mutationId(input.userId, input.cardId, input.kind);
    const existing = await idbGet(id);

    if (input.kind === "like" || input.kind === "save") {
        if (existing && existing.op !== input.op) {
            await idbDelete(id);
            return null;
        }
    }

    const next: QueuedMutation = {
        ...input,
        id,
        createdAt: Date.now(),
        retries: existing?.retries ?? 0,
    };
    await idbPut(next);
    scheduleFlush();
    return next;
}

export async function pendingMutationsForUser(userId: string): Promise<QueuedMutation[]> {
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

/* ────────────────────────────────────────────────────────────────
   Flush worker
   ──────────────────────────────────────────────────────────────── */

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
                const next: QueuedMutation = {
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

async function sendOne(m: QueuedMutation): Promise<SendResult> {
    try {
        if (m.kind === "like") {
            if (m.op === "add") {
                const { error } = await supabase
                    .from("flashcard_likes")
                    .upsert(
                        { user_id: m.userId, card_id: m.cardId },
                        { onConflict: "user_id,card_id" }
                    );
                if (error) return classify(error);
                void supabase.rpc("increment_flashcard_likes", { card_id_param: m.cardId });
                return "sent";
            } else {
                const { error } = await supabase
                    .from("flashcard_likes")
                    .delete()
                    .match({ user_id: m.userId, card_id: m.cardId });
                if (error) return classify(error);
                void supabase.rpc("decrement_flashcard_likes", { card_id_param: m.cardId });
                return "sent";
            }
        }

        if (m.kind === "save") {
            if (m.op === "add") {
                const { error } = await supabase
                    .from("flashcard_saves")
                    .upsert(
                        { user_id: m.userId, card_id: m.cardId },
                        { onConflict: "user_id,card_id" }
                    );
                if (error) return classify(error);
                void supabase.rpc("increment_flashcard_saves", { card_id_param: m.cardId });
                return "sent";
            } else {
                const { error } = await supabase
                    .from("flashcard_saves")
                    .delete()
                    .match({ user_id: m.userId, card_id: m.cardId });
                if (error) return classify(error);
                void supabase.rpc("decrement_flashcard_saves", { card_id_param: m.cardId });
                return "sent";
            }
        }

        if (m.kind === "report") {
            const { error } = await supabase
                .from("flashcard_reports")
                .upsert(
                    { user_id: m.userId, card_id: m.cardId, reason: m.reason ?? "" },
                    { onConflict: "user_id,card_id" }
                );
            if (error) return classify(error);
            void supabase.rpc("increment_flashcard_reports", { card_id_param: m.cardId });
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