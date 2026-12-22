// src/components/ward/cardMutationQueue.ts
import { supabase } from "@/lib/supabaseClient";

export type WardMutationKind = "like" | "bookmark" | "endorse" | "delete";
export type WardMutationOp = "add" | "remove";

export interface QueuedWardMutation {
    id: string;            // `${userId}:${caseId}:${kind}`
    userId: string;
    caseId: string;
    kind: WardMutationKind;
    op: WardMutationOp;
    createdAt: number;
    retries: number;
    lastError?: string;
}

const DB_NAME = "medrae_wardcards";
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

async function idbPut(m: QueuedWardMutation): Promise<void> {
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

async function idbGet(id: string): Promise<QueuedWardMutation | undefined> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).get(id);
        req.onsuccess = () => resolve(req.result as QueuedWardMutation | undefined);
        req.onerror = () => reject(req.error);
    });
}

async function idbGetAllForUser(userId: string): Promise<QueuedWardMutation[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const idx = tx.objectStore(STORE).index("userId");
        const req = idx.getAll(userId);
        req.onsuccess = () => resolve((req.result as QueuedWardMutation[]) || []);
        req.onerror = () => reject(req.error);
    });
}

function mutationId(userId: string, caseId: string, kind: string): string {
    return `${userId}:${caseId}:${kind}`;
}

type PendingListener = (pending: number) => void;
type ResultListener = (m: QueuedWardMutation, result: "sent" | "rejected") => void;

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

function emitResult(m: QueuedWardMutation, result: "sent" | "rejected") {
    resultListeners.forEach((l) => l(m, result));
}

export async function enqueueWardMutation(
    input: Omit<QueuedWardMutation, "id" | "createdAt" | "retries">
): Promise<QueuedWardMutation | null> {
    const id = mutationId(input.userId, input.caseId, input.kind);
    const existing = await idbGet(id);

    if (input.kind !== "delete") {
        if (existing && existing.op !== input.op) {
            await idbDelete(id);
            return null;
        }
    }

    const next: QueuedWardMutation = {
        ...input,
        id,
        createdAt: existing?.createdAt ?? Date.now(),
        retries: existing?.retries ?? 0,
    };
    await idbPut(next);
    scheduleFlush();
    return next;
}

export async function pendingMutationsForUser(userId: string): Promise<QueuedWardMutation[]> {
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
                const next: QueuedWardMutation = {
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

async function sendOne(m: QueuedWardMutation): Promise<SendResult> {
    try {
        if (m.kind === "like") {
            if (m.op === "add") {
                const { error } = await supabase
                    .from("user_ward_case_likes")
                    .upsert(
                        { case_id: m.caseId, user_id: m.userId },
                        { onConflict: "case_id,user_id" }
                    );
                if (error) return classify(error);
                return "sent";
            } else {
                const { error } = await supabase
                    .from("user_ward_case_likes")
                    .delete()
                    .match({ case_id: m.caseId, user_id: m.userId });
                if (error) return classify(error);
                return "sent";
            }
        }

        if (m.kind === "bookmark") {
            if (m.op === "add") {
                const { error } = await supabase
                    .from("user_ward_case_bookmarks")
                    .upsert(
                        { case_id: m.caseId, user_id: m.userId },
                        { onConflict: "case_id,user_id" }
                    );
                if (error) return classify(error);
                return "sent";
            } else {
                const { error } = await supabase
                    .from("user_ward_case_bookmarks")
                    .delete()
                    .match({ case_id: m.caseId, user_id: m.userId });
                if (error) return classify(error);
                return "sent";
            }
        }

        if (m.kind === "endorse") {
            if (m.op === "add") {
                const { error } = await supabase
                    .from("user_ward_case_endorsements")
                    .upsert(
                        { case_id: m.caseId, user_id: m.userId },
                        { onConflict: "case_id,user_id" }
                    );
                if (error) return classify(error);
                return "sent";
            } else {
                const { error } = await supabase
                    .from("user_ward_case_endorsements")
                    .delete()
                    .match({ case_id: m.caseId, user_id: m.userId });
                if (error) return classify(error);
                return "sent";
            }
        }

        if (m.kind === "delete") {
            const { error } = await supabase
                .from("user_ward_cases")
                .delete()
                .eq("id", m.caseId)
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