// src/components/dailystatus/seenStore.ts
const SEEN_KEY_PREFIX = "daily_seen_v1:";
const MAX_IDS = 500; // cap so localStorage never grows unbounded
const WRITE_DEBOUNCE_MS = 400;

// Per-user debounce timers
const writeTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingSets = new Map<string, Set<number>>();

function sanitizeIds(input: unknown): Set<number> {
    const out = new Set<number>();
    if (!Array.isArray(input)) return out;
    for (const v of input) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0 && Math.floor(n) === n) {
            out.add(n);
        }
    }
    return out;
}

export function loadSeenSet(userId: string): Set<number> {
    if (typeof window === "undefined" || !userId) return new Set();
    try {
        const raw = localStorage.getItem(SEEN_KEY_PREFIX + userId);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        const clean = sanitizeIds(arr);
        // Trim if oversized (keep most recent — Set preserves insertion order)
        if (clean.size > MAX_IDS) {
            const trimmed = new Set<number>();
            let skip = clean.size - MAX_IDS;
            for (const id of clean) {
                if (skip > 0) {
                    skip--;
                    continue;
                }
                trimmed.add(id);
            }
            return trimmed;
        }
        return clean;
    } catch {
        return new Set();
    }
}

export function saveSeenSet(userId: string, set: Set<number>): void {
    if (typeof window === "undefined" || !userId) return;
    pendingSets.set(userId, set);
    const existing = writeTimers.get(userId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
        writeTimers.delete(userId);
        const latest = pendingSets.get(userId);
        pendingSets.delete(userId);
        if (!latest) return;
        try {
            let toWrite = latest;
            if (latest.size > MAX_IDS) {
                toWrite = new Set<number>();
                let skip = latest.size - MAX_IDS;
                for (const id of latest) {
                    if (skip > 0) {
                        skip--;
                        continue;
                    }
                    toWrite.add(id);
                }
            }
            localStorage.setItem(
                SEEN_KEY_PREFIX + userId,
                JSON.stringify(Array.from(toWrite))
            );
        } catch {
            /* ignore quota errors */
        }
    }, WRITE_DEBOUNCE_MS);
    writeTimers.set(userId, timer);
}

/** Flush pending writes immediately (call on logout / unmount if needed). */
export function flushSeenWrites(): void {
    for (const [userId, timer] of writeTimers) {
        clearTimeout(timer);
        const latest = pendingSets.get(userId);
        pendingSets.delete(userId);
        writeTimers.delete(userId);
        if (!latest) continue;
        try {
            localStorage.setItem(
                SEEN_KEY_PREFIX + userId,
                JSON.stringify(Array.from(latest))
            );
        } catch {
            /* ignore */
        }
    }
}