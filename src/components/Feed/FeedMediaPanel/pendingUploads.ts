// components/Feed/FeedMediaPanel/pendingUploads.ts
// IndexedDB-backed pending upload store.
// Used to persist selected files across a page reload before upload starts.

const UPLOAD_DB = "medrae-uploads";
const UPLOAD_STORE = "pending";

export type PendingUploadMeta = {
    title: string;
    description: string;
    related: boolean;
    userId: string;
};

export function openUploadDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(UPLOAD_DB, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(UPLOAD_STORE)) {
                db.createObjectStore(UPLOAD_STORE, { keyPath: "id" });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

export async function persistPendingFiles(
    files: File[],
    meta: PendingUploadMeta
) {
    const db = await openUploadDB();
    const tx = db.transaction(UPLOAD_STORE, "readwrite");
    const store = tx.objectStore(UPLOAD_STORE);
    for (const file of files) {
        store.put({
            id: `${Date.now()}_${Math.random().toString(36).slice(2)}`,
            file,
            meta,
            createdAt: Date.now(),
        });
    }
    await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
    });
    db.close();
}