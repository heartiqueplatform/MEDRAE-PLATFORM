// src/workbench/db/device.ts
// Stable per-device id, persisted in localStorage. Used for conflict
// attribution. Never sent as PII — it's a random uuid.
const KEY = "medrae_workbench_device_id";

export function getDeviceId(): string {
    try {
        let id = localStorage.getItem(KEY);
        if (!id) {
            id = crypto.randomUUID();
            localStorage.setItem(KEY, id);
        }
        return id;
    } catch {
        return "unknown-device";
    }
}