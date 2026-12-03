// src/workbench/pages/Settings.tsx
// ─────────────────────────────────────────────────────────────
// Storage, records, export, clear. Everything here is available to
// every signed-in user. Cloud backup is premium.
// ─────────────────────────────────────────────────────────────
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import { useWorkbenchAccess } from "../access/WorkbenchAccessProvider";
import { BackupUpsell } from "../components/BackupUpsell";
import { db } from "../db/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import {
    Download, Trash2, HardDrive, Cloud, CloudOff, ShieldCheck,
    RefreshCw, Database, Share2, AlertCircle, Settings2, FileText,
} from "lucide-react";
import { useSync } from "../sync/SyncProvider";
import { formatDistanceToNow } from "date-fns";
import { Link } from "react-router-dom";
import { Bell, BellOff, BellRing } from "lucide-react";
import {
    ensureNotificationPermission,
    resyncAll,
} from "../notifications/scheduler";
import { useNotificationPermission } from "../notifications/useNotificationPermission";
const ALL_TABLES = [
    "tasks",
    "events",
    "shifts",
    "placements",
    "clinical_logs",
    "notes",
    "goals",
    "leaves",
    "documents",
    "finance",
    "reminders",
] as const;

type TableName = (typeof ALL_TABLES)[number];

const TABLE_LABELS: Record<TableName, string> = {
    tasks: "Tasks",
    events: "Calendar events",
    shifts: "Shifts",
    placements: "Clinical placements",
    clinical_logs: "Clinical logbook",
    notes: "Notes",
    goals: "Goals",
    leaves: "Leave records",
    documents: "Documents",
    finance: "Finance entries",
    reminders: "Reminders",
};

const fmtBytes = (n: number) => {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
    return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

// ── share-backup helper ─────────────────────────────────────
// Builds the same JSON payload as handleExportAll, then routes it
// through the Web Share API when available so the user can send it
// straight to Drive / WhatsApp / email. Falls back to a normal
// download on browsers without navigator.share.
async function shareBackupFile(
    uid: string,
    tables: readonly string[],
): Promise<"shared" | "downloaded"> {
    const data: Record<string, unknown[]> = {};
    for (const t of tables) {
        data[t] = await (db as any)[t].where("user_id").equals(uid).toArray();
    }
    const payload = {
        schema: 1,
        app: "medrae-workbench",
        exported_at: new Date().toISOString(),
        user_id: uid,
        data,
    };
    const filename = `medrae-workbench-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
    });
    const file = new File([blob], filename, { type: "application/json" });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({
                files: [file],
                title: "Medrae Workbench backup",
                text: "My Workbench backup",
            });
            return "shared";
        } catch {
            // user cancelled or share failed — fall through to download
        }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return "downloaded";
}

export default function WorkbenchSettings() {
    const { user } = useAuth();
    const { online } = useConnectivity();
    const { canBackup, state: accessState } = useWorkbenchAccess();
    const { toast } = useToast();
    const uid = user?.id ?? "";
    const [busy, setBusy] = useState(false);
    const notifPermission = useNotificationPermission();
    const [requestingNotifs, setRequestingNotifs] = useState(false);

    async function handleRequestNotifications() {
        setRequestingNotifs(true);
        try {
            const granted = await ensureNotificationPermission();
            if (granted && uid) {
                await resyncAll(uid);
                toast({
                    title: "Notifications on",
                    body: undefined as any,
                    description:
                        "Shifts, tasks, and expiries will now alert you — even when Workbench is closed.",
                });
            } else {
                toast({
                    title: "Notifications not enabled",
                    description:
                        "Open your phone's Settings → Apps → Medrae → Notifications to turn them on.",
                    variant: "destructive",
                });
            }
        } finally {
            setRequestingNotifs(false);
        }
    }
    const { pending, failed, lastSyncAt, syncing, error, syncNow, pullNow } = useSync();

    // ── live counts ──────────────────────────────────────────
    const counts = useLiveQuery(async () => {
        const out: Partial<Record<TableName | "sync_queue", number>> = {};
        for (const t of ALL_TABLES) {
            out[t] = await (db as any)[t]
                .where("user_id")
                .equals(uid)
                .filter((r: any) => !r.deleted_at)
                .count();
        }
        out.sync_queue = await db.sync_queue
            .where("status")
            .equals("pending")
            .count();
        return out;
    }, [uid]);

    const totalRecords = counts
        ? ALL_TABLES.reduce((sum, t) => sum + (counts[t] ?? 0), 0)
        : 0;

    // ── storage usage ────────────────────────────────────────
    const usageBytes = useLiveQuery(async () => {
        if (navigator.storage?.estimate) {
            const e = await navigator.storage.estimate();
            return e.usage ?? 0;
        }
        return 0;
    }, []);

    const quotaBytes = useLiveQuery(async () => {
        if (navigator.storage?.estimate) {
            const e = await navigator.storage.estimate();
            return e.quota ?? 0;
        }
        return 0;
    }, []);

    const pctUsed =
        quotaBytes && usageBytes
            ? Math.min(100, Math.round((usageBytes / quotaBytes) * 100))
            : null;

    // ── last export age (for the nudge banner) ──────────────
    const lastExportAt = useLiveQuery(async () => {
        const raw = localStorage.getItem(`medrae_wb_last_export_${uid}`);
        return raw ? Number(raw) : null;
    }, [uid]) ?? null;

    const daysSinceExport = lastExportAt
        ? Math.floor((Date.now() - lastExportAt) / (24 * 60 * 60 * 1000))
        : null;

    // ── export all as JSON ───────────────────────────────────
    async function handleExportAll() {
        setBusy(true);
        try {
            const data: Record<string, unknown[]> = {};
            for (const t of ALL_TABLES) {
                data[t] = await (db as any)[t]
                    .where("user_id")
                    .equals(uid)
                    .toArray();
            }
            const payload = {
                schema: 1,
                app: "medrae-workbench",
                exported_at: new Date().toISOString(),
                user_id: uid,
                data,
            };
            const blob = new Blob([JSON.stringify(payload, null, 2)], {
                type: "application/json",
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `medrae-workbench-${new Date()
                .toISOString()
                .slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            localStorage.setItem(`medrae_wb_last_export_${uid}`, String(Date.now()));
            toast({
                title: "Export complete",
                description: `Saved ${totalRecords} record${totalRecords === 1 ? "" : "s"
                    } to this device.`,
            });
        } catch (err: any) {
            toast({
                title: "Export failed",
                description: err?.message ?? "Try again.",
                variant: "destructive",
            });
        } finally {
            setBusy(false);
        }
    }

    // ── share backup via native share sheet ─────────────────
    async function handleShareBackup() {
        if (!uid) return;
        setBusy(true);
        try {
            const result = await shareBackupFile(uid, ALL_TABLES);
            localStorage.setItem(`medrae_wb_last_export_${uid}`, String(Date.now()));
            toast({
                title: result === "shared" ? "Backup shared" : "Backup downloaded",
                description:
                    result === "shared"
                        ? "Saved via the share sheet. Store it somewhere safe."
                        : "Saved to your device's Downloads folder.",
            });
        } catch (err: any) {
            toast({
                title: "Could not share backup",
                description: err?.message ?? "Try again.",
                variant: "destructive",
            });
        } finally {
            setBusy(false);
        }
    }

    // ── clear one module ─────────────────────────────────────
    async function handleClearModule(table: TableName) {
        const label = TABLE_LABELS[table];
        const n = counts?.[table] ?? 0;
        if (n === 0) return;
        if (
            !confirm(
                `Delete all ${n} ${label.toLowerCase()} record${n === 1 ? "" : "s"
                } on this device? This cannot be undone.`,
            )
        )
            return;
        setBusy(true);
        try {
            const rows = await (db as any)[table]
                .where("user_id")
                .equals(uid)
                .toArray();
            await (db as any)[table].bulkDelete(rows.map((r: any) => r.id));
            toast({
                title: "Cleared",
                description: `${label} removed from this device.`,
            });
        } finally {
            setBusy(false);
        }
    }

    // ── clear everything ─────────────────────────────────────
    async function handleClearAll() {
        if (
            !confirm(
                "This will delete ALL your Workbench data on this device. Export a backup first if you want to keep anything. Continue?",
            )
        )
            return;
        if (!confirm("Really delete everything? This is permanent.")) return;
        setBusy(true);
        try {
            for (const t of ALL_TABLES) {
                const rows = await (db as any)[t]
                    .where("user_id")
                    .equals(uid)
                    .toArray();
                await (db as any)[t].bulkDelete(rows.map((r: any) => r.id));
            }
            await db.sync_queue.clear();
            toast({
                title: "Workspace cleared",
                description: "All local Workbench data removed.",
            });
        } finally {
            setBusy(false);
        }
    }

    // ── request persistent storage ───────────────────────────
    async function handleRequestPersistence() {
        if (!navigator.storage?.persist) {
            toast({
                title: "Not supported",
                description: "This browser does not support persistent storage.",
            });
            return;
        }
        const granted = await navigator.storage.persist();
        toast({
            title: granted ? "Persistent storage granted" : "Not granted",
            description: granted
                ? "Your browser will not evict Workbench data automatically."
                : "Your browser may clear Workbench data if storage is low.",
        });
    }

    const accessLabel =
        accessState.kind === "premium"
            ? accessState.source === "online"
                ? "Premium · verified online"
                : "Premium · cached"
            : accessState.kind === "free"
                ? "Free tier"
                : accessState.kind === "signed_out"
                    ? "Signed out"
                    : "Checking…";

    return (
        <div className="space-y-4">
            {/* ── Notifications ────────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                        <div
                            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${notifPermission === "granted"
                                ? "bg-emerald-500/12 text-emerald-600"
                                : notifPermission === "denied"
                                    ? "bg-rose-500/12 text-rose-600"
                                    : "bg-primary/12 text-primary"
                                }`}
                        >
                            {notifPermission === "granted" ? (
                                <BellRing className="h-5 w-5" />
                            ) : notifPermission === "denied" ? (
                                <BellOff className="h-5 w-5" />
                            ) : (
                                <Bell className="h-5 w-5" />
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium">
                                {notifPermission === "granted"
                                    ? "Notifications are on"
                                    : notifPermission === "denied"
                                        ? "Notifications are off"
                                        : notifPermission === "unsupported"
                                            ? "Notifications unavailable"
                                            : "Turn on notifications"}
                            </p>
                            <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                                {notifPermission === "granted"
                                    ? "Your shift alarms, task reminders, and expiry warnings will ring even when Workbench is closed."
                                    : notifPermission === "denied"
                                        ? "Enable notifications in your phone's system settings to receive shift alarms and reminders."
                                        : notifPermission === "unsupported"
                                            ? "This device or browser does not support notifications."
                                            : "Allow Medrae to send shift alarms, task reminders, and expiry warnings."}
                            </p>

                            {notifPermission !== "granted" && notifPermission !== "unsupported" && (
                                <Button
                                    onClick={handleRequestNotifications}
                                    disabled={requestingNotifs}
                                    size="sm"
                                    className="mt-2.5 h-8 rounded-lg text-xs"
                                >
                                    {requestingNotifs ? "Requesting…" : "Enable notifications"}
                                </Button>
                            )}

                            {notifPermission === "granted" && (
                                <p className="text-[10px] text-muted-foreground mt-2">
                                    Shift alarms · Task reminders · Expiry warnings · Weekly digest
                                </p>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* ── Personalisation shortcut ──────────────────────── */}
            <Card className="rounded-2xl">
                <CardContent className="p-3 flex items-center gap-3">
                    <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <Settings2 className="h-4 w-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">Personalisation</p>
                        <p className="text-[11px] text-muted-foreground">
                            Workspace profile, modules, categories, dashboard layout
                        </p>
                    </div>
                    <Button asChild size="sm" variant="outline" className="rounded-lg h-8">
                        <Link to="/workbench/personalisation">Open</Link>
                    </Button>
                </CardContent>
            </Card>

            {/* ── Backup upsell (free users) ────────────────────── */}
            {!canBackup && <BackupUpsell />}

            {/* ── Cloud backup (premium only) ───────────────────── */}
            {canBackup && (
                <Card className="rounded-2xl">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                            <Cloud className="h-4 w-4 text-primary" />
                            Cloud backup
                            {syncing && (
                                <span className="text-[10px] text-muted-foreground font-normal">
                                    syncing…
                                </span>
                            )}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Last backup</span>
                            <span className="font-medium tabular-nums">
                                {lastSyncAt
                                    ? formatDistanceToNow(lastSyncAt, { addSuffix: true })
                                    : "Never"}
                            </span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Pending changes</span>
                            <span className="tabular-nums">{pending}</span>
                        </div>
                        {failed > 0 && (
                            <div className="flex items-center justify-between">
                                <span className="text-rose-500">Failed syncs</span>
                                <span className="tabular-nums text-rose-500">{failed}</span>
                            </div>
                        )}
                        {error && (
                            <p className="text-[11px] text-rose-500">{error}</p>
                        )}
                        <Button
                            onClick={syncNow}
                            disabled={syncing || pending === 0}
                            className="w-full h-10 rounded-xl"
                        >
                            {syncing ? "Backing up…" : "Back up now"}
                        </Button>
                        <Button
                            onClick={() => pullNow(false)}
                            disabled={syncing}
                            variant="outline"
                            className="w-full h-10 rounded-xl"
                        >
                            Restore from cloud
                        </Button>
                        <p className="text-[10px] text-muted-foreground leading-relaxed">
                            Backup runs automatically when you're online. Attachments stay on
                            this device only.
                        </p>
                    </CardContent>
                </Card>
            )}

            {/* ── Storage ───────────────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <HardDrive className="h-4 w-4 text-muted-foreground" />
                        Storage
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Browser usage</span>
                        <span className="tabular-nums">{fmtBytes(usageBytes ?? 0)}</span>
                    </div>
                    {quotaBytes ? (
                        <>
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                                <span>of {fmtBytes(quotaBytes)} available</span>
                                {pctUsed !== null && <span>{pctUsed}%</span>}
                            </div>
                            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                                <div
                                    className={`h-full transition-all ${(pctUsed ?? 0) > 80
                                        ? "bg-rose-500"
                                        : (pctUsed ?? 0) > 50
                                            ? "bg-amber-500"
                                            : "bg-primary"
                                        }`}
                                    style={{ width: `${pctUsed ?? 0}%` }}
                                />
                            </div>
                        </>
                    ) : null}
                    <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Workbench records</span>
                        <span className="tabular-nums">{totalRecords}</span>
                    </div>
                    <Button
                        onClick={handleRequestPersistence}
                        variant="outline"
                        className="w-full h-10 rounded-xl"
                    >
                        <ShieldCheck className="h-4 w-4 mr-2" />
                        Request persistent storage
                    </Button>
                </CardContent>
            </Card>

            {/* ── Records ───────────────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <Database className="h-4 w-4 text-muted-foreground" />
                        Records on this device
                    </CardTitle>
                </CardHeader>
                <CardContent className="text-sm">
                    <div className="divide-y divide-border">
                        {ALL_TABLES.map((t) => {
                            const n = counts?.[t] ?? 0;
                            return (
                                <div
                                    key={t}
                                    className="flex items-center justify-between py-2 first:pt-0 last:pb-0"
                                >
                                    <span className="text-muted-foreground">
                                        {TABLE_LABELS[t]}
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <span className="tabular-nums w-8 text-right">{n}</span>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                            disabled={busy || n === 0}
                                            onClick={() => handleClearModule(t)}
                                            aria-label={`Clear ${TABLE_LABELS[t]}`}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </CardContent>
            </Card>

            {/* ── Data management ───────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Data management</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                    {/* Nudge banner — only if 30+ days since last backup */}
                    {daysSinceExport !== null && daysSinceExport >= 30 && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 flex items-start gap-2">
                            <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <div className="flex-1 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                                <strong>Last backup {daysSinceExport} days ago.</strong>{" "}
                                Export a copy so a cleared browser can't wipe your records.
                            </div>
                        </div>
                    )}

                    <Button
                        onClick={handleShareBackup}
                        disabled={busy || totalRecords === 0}
                        className="w-full h-11 rounded-xl"
                    >
                        <Share2 className="h-4 w-4 mr-2" />
                        Share backup to Drive / WhatsApp
                    </Button>

                    <Button
                        onClick={handleExportAll}
                        disabled={busy || totalRecords === 0}
                        variant="outline"
                        className="w-full h-11 rounded-xl"
                    >
                        <Download className="h-4 w-4 mr-2" />
                        Export to device (JSON)
                    </Button>

                    <Button
                        asChild
                        variant="ghost"
                        className="w-full h-9 rounded-xl text-xs text-muted-foreground"
                    >
                        <Link to="/workbench/reports">
                            <FileText className="h-3.5 w-3.5 mr-2" />
                            More exports (PDF, CSV, import)
                        </Link>
                    </Button>

                    <Button
                        onClick={handleClearAll}
                        disabled={busy || totalRecords === 0}
                        variant="outline"
                        className="w-full h-11 rounded-xl text-destructive border-destructive/40 hover:bg-destructive/5"
                    >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Clear entire workspace
                    </Button>

                    <p className="text-[11px] text-muted-foreground leading-relaxed pt-1">
                        Workbench saves everything on this device. Clearing your browser
                        data will delete it permanently — export a copy first if you want
                        to keep it.
                    </p>

                    {lastExportAt && (
                        <p className="text-[10px] text-muted-foreground">
                            Last backup:{" "}
                            {new Date(lastExportAt).toLocaleDateString(undefined, {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                            })}
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* ── About this device ─────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        {online ? (
                            <Cloud className="h-4 w-4 text-muted-foreground" />
                        ) : (
                            <CloudOff className="h-4 w-4 text-muted-foreground" />
                        )}
                        About
                    </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground space-y-1.5">
                    <div className="flex items-center justify-between">
                        <span>Account</span>
                        <span className="text-foreground/80">{accessLabel}</span>
                    </div>
                    <div className="flex items-center justify-between">
                        <span>Connection</span>
                        <span className="text-foreground/80">
                            {online ? "Online" : "Offline"}
                        </span>
                    </div>
                    <div className="flex items-center justify-between">
                        <span>Schema version</span>
                        <span className="text-foreground/80">1</span>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}