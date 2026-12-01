// src/workbench/pages/Home.tsx
// ─────────────────────────────────────────────────────────────
// Workbench dashboard. Visible to every signed-in user.
// Only the "cloud backup" strip is premium-aware.
//
// Design contract: zero borders, soft shadows, token-driven,
// layered translucent surfaces in dark mode (never flat black),
// calm whitespace, 2 accents max per view.
// ─────────────────────────────────────────────────────────────
import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import {
    Wifi, WifiOff, HardDrive, CloudOff, CheckSquare, Calendar,
    Clock, NotebookPen, Target, FileText, Wallet, ArrowRight, Award,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";
import { useWorkbenchAccess } from "../access/WorkbenchAccessProvider";
import { BackupUpsell } from "../components/BackupUpsell";
import { EmptyState } from "../components/EmptyState";
import { db } from "../db/schema";
import {
    CARD, ROW_FLAT, BTN_SOFT,
    H2, H3, META, PILL,
} from "../ui/tokens";

// ── helpers ─────────────────────────────────────────────────
const startOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
};

const fmtTime = (ms: number) =>
    new Date(ms).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
    });

const fmtDate = (ms: number) =>
    new Date(ms).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
    });

// Soft tinted card used for the overdue nudge — no border, no band.
const TINT_ROSE =
    "rounded-2xl bg-rose-500/10 dark:bg-rose-500/15 " +
    "shadow-[0_1px_2px_rgba(0,0,0,0.04)]";

// Semantic dot colour for the unified upcoming list.
// Colour is meaning: tasks = primary (action), shifts = amber (time),
// events = muted (informational). No arbitrary hex.
const dotFor = (kind: "event" | "shift" | "task") => {
    if (kind === "task") return "bg-primary";
    if (kind === "shift") return "bg-amber-500";
    return "bg-muted-foreground/40";
};

// ── component ───────────────────────────────────────────────
export default function WorkbenchHome() {
    const { user } = useAuth();
    const { online } = useConnectivity();
    const { canBackup } = useWorkbenchAccess();
    const uid = user?.id ?? "";

    const todayStart = startOfDay(new Date());
    const todayEnd = todayStart + 24 * 60 * 60 * 1000;
    const weekAheadEnd = todayEnd + 7 * 24 * 60 * 60 * 1000;

    // ── live queries ─────────────────────────────────────────
    const todayTasks = useLiveQuery(
        () =>
            uid
                ? db.tasks
                    .where("user_id").equals(uid)
                    .filter(
                        (t) =>
                            !t.deleted_at &&
                            t.status !== "completed" &&
                            t.status !== "cancelled" &&
                            t.due_at !== null &&
                            t.due_at >= todayStart &&
                            t.due_at < todayEnd,
                    )
                    .toArray()
                : Promise.resolve([]),
        [uid, todayStart],
    ) ?? [];

    const overdueTasks = useLiveQuery(
        () =>
            uid
                ? db.tasks
                    .where("user_id").equals(uid)
                    .filter(
                        (t) =>
                            !t.deleted_at &&
                            t.status !== "completed" &&
                            t.status !== "cancelled" &&
                            t.due_at !== null &&
                            t.due_at < todayStart,
                    )
                    .toArray()
                : Promise.resolve([]),
        [uid, todayStart],
    ) ?? [];

    const upcomingTasks = useLiveQuery(
        () =>
            uid
                ? db.tasks
                    .where("user_id").equals(uid)
                    .filter(
                        (t) =>
                            !t.deleted_at &&
                            t.status !== "completed" &&
                            t.status !== "cancelled" &&
                            t.due_at !== null &&
                            t.due_at >= todayEnd &&
                            t.due_at < weekAheadEnd,
                    )
                    .limit(5)
                    .toArray()
                : Promise.resolve([]),
        [uid, todayEnd, weekAheadEnd],
    ) ?? [];

    const upcomingShifts = useLiveQuery(
        () =>
            uid
                ? db.shifts
                    .where("user_id").equals(uid)
                    .filter((s) => !s.deleted_at && s.start_at >= Date.now())
                    .limit(5)
                    .toArray()
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const upcomingEvents = useLiveQuery(
        () =>
            uid
                ? db.events
                    .where("user_id").equals(uid)
                    .filter((e) => !e.deleted_at && e.start_at >= Date.now())
                    .limit(5)
                    .toArray()
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const recentNotes = useLiveQuery(
        () =>
            uid
                ? db.notes
                    .where("user_id").equals(uid)
                    .filter((n) => !n.deleted_at && !n.archived)
                    .reverse()
                    .sortBy("updated_at")
                    .then((rows) => rows.slice(0, 3))
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const activeGoals = useLiveQuery(
        () =>
            uid
                ? db.goals
                    .where("user_id").equals(uid)
                    .filter((g) => !g.deleted_at && g.status === "active")
                    .limit(3)
                    .toArray()
                : Promise.resolve([]),
        [uid],
    ) ?? [];

    const pendingSync = useLiveQuery(
        () => db.sync_queue.where("status").equals("pending").count(),
        [],
    ) ?? 0;

    // ── portfolio aggregate ─────────────────────────────────
    const portfolio = useLiveQuery(
        async () => {
            if (!uid) return { activities: 0, placements: 0, lastUpdated: 0 };
            const [logs, placements] = await Promise.all([
                db.clinical_logs
                    .where("user_id").equals(uid)
                    .filter((l) => !l.deleted_at)
                    .toArray(),
                db.placements
                    .where("user_id").equals(uid)
                    .filter((p) => !p.deleted_at && p.status !== "cancelled")
                    .toArray(),
            ]);
            const lastUpdated = Math.max(
                0,
                ...logs.map((l) => l.updated_at),
                ...placements.map((p) => p.updated_at),
            );
            return {
                activities: logs.length,
                placements: placements.length,
                lastUpdated,
            };
        },
        [uid],
    ) ?? { activities: 0, placements: 0, lastUpdated: 0 };

    // ── derived ──────────────────────────────────────────────
    const greeting = useMemo(() => {
        const h = new Date().getHours();
        if (h < 12) return "Good morning";
        if (h < 18) return "Good afternoon";
        return "Good evening";
    }, []);

    const firstName = useMemo(() => {
        const raw =
            (user as any)?.user_metadata?.name ||
            (user as any)?.email?.split("@")[0] ||
            "";
        return raw ? String(raw).split(" ")[0] : "";
    }, [user]);

    // Unified upcoming: events + shifts + tasks (next 7 days).
    const upcomingUnified = useMemo(() => {
        type Row = {
            key: string;
            kind: "event" | "shift" | "task";
            title: string;
            subtitle: string;
            start_at: number;
        };
        const rows: Row[] = [
            ...upcomingEvents.map<Row>((e) => ({
                key: `event-${e.id}`,
                kind: "event",
                title: e.title,
                subtitle: `${fmtDate(e.start_at)} · ${fmtTime(e.start_at)}`,
                start_at: e.start_at,
            })),
            ...upcomingShifts.map<Row>((s) => ({
                key: `shift-${s.id}`,
                kind: "shift",
                title: `${s.shift_type.replace("_", " ")} shift${s.department ? ` · ${s.department}` : ""}`,
                subtitle: `${fmtDate(s.start_at)} · ${fmtTime(s.start_at)} – ${fmtTime(s.end_at)}`,
                start_at: s.start_at,
            })),
            ...upcomingTasks.map<Row>((t) => ({
                key: `task-${t.id}`,
                kind: "task",
                title: t.title,
                subtitle: `Due · ${fmtDate(t.due_at!)} · ${fmtTime(t.due_at!)}`,
                start_at: t.due_at!,
            })),
        ];
        return rows.sort((a, b) => a.start_at - b.start_at).slice(0, 5);
    }, [upcomingEvents, upcomingShifts, upcomingTasks]);

    const dueTodayCount = todayTasks.length;
    const overdueCount = overdueTasks.length;
    const hasPortfolio = portfolio.activities + portfolio.placements > 0;

    return (
        <div className="space-y-4 pb-6">
            {/* ── Greeting ──────────────────────────────────────── */}
            <div className="pt-1 px-0.5">
                <h2 className={`${H2} text-xl`}>
                    {greeting}
                    {firstName ? `, ${firstName}` : ""}.
                </h2>
                <p className={`${META} mt-0.5`}>
                    {new Date().toLocaleDateString(undefined, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                    })}
                </p>

                {hasPortfolio && (
                    <Link
                        to="/workbench/reports"
                        className="inline-flex items-center gap-1.5 text-[11px] text-primary
                                   hover:text-primary/80 transition-colors mt-2 tabular-nums"
                    >
                        <Award className="h-3 w-3" />
                        <span>
                            {portfolio.activities} clinical activit
                            {portfolio.activities === 1 ? "y" : "ies"}
                            {" · "}
                            {portfolio.placements} placement
                            {portfolio.placements === 1 ? "" : "s"}
                            {portfolio.lastUpdated > 0 && (
                                <> · updated {fmtDate(portfolio.lastUpdated)}</>
                            )}
                        </span>
                        <ArrowRight className="h-3 w-3" />
                    </Link>
                )}
            </div>

            {/* ── Status strip (pills, no badges) ───────────────── */}
            <div className="flex items-center gap-2 flex-wrap px-0.5">
                <span className={`${PILL} bg-muted/60 text-muted-foreground gap-1.5`}>
                    {online ? (
                        <Wifi className="h-3 w-3" />
                    ) : (
                        <WifiOff className="h-3 w-3" />
                    )}
                    {online ? "Online" : "Offline"}
                </span>
                <span className={`${PILL} bg-muted/60 text-muted-foreground gap-1.5`}>
                    <HardDrive className="h-3 w-3" />
                    Saved on this device
                </span>
                {canBackup ? (
                    pendingSync > 0 ? (
                        <span className={`${PILL} bg-primary/10 text-primary gap-1`}>
                            <span className="tabular-nums">{pendingSync}</span> pending sync
                        </span>
                    ) : null
                ) : (
                    <span className={`${PILL} bg-muted/60 text-muted-foreground gap-1.5`}>
                        <CloudOff className="h-3 w-3" />
                        Cloud backup: premium
                    </span>
                )}
            </div>

            {/* ── Backup upsell (free users only) ──────────────── */}
            {!canBackup && <BackupUpsell compact />}

            {/* ── Quick actions ────────────────────────────────── */}
            <div className="grid grid-cols-3 gap-2">
                {[
                    { to: "/workbench/tasks?new=1", label: "Task", icon: CheckSquare },
                    { to: "/workbench/calendar?new=1", label: "Event", icon: Calendar },
                    { to: "/workbench/shifts?new=1", label: "Shift", icon: Clock },
                ].map((a) => (
                    <Link
                        key={a.to}
                        to={a.to}
                        className={`${BTN_SOFT} h-auto py-3 flex flex-col items-center justify-center gap-1`}
                    >
                        <a.icon className="h-4 w-4 text-muted-foreground" />
                        <span className="text-[11px] font-medium">{a.label}</span>
                    </Link>
                ))}
            </div>

            {/* ── Overdue nudge (soft tint, no border) ─────────── */}
            {overdueCount > 0 && (
                <Link
                    to="/workbench/tasks?filter=overdue"
                    className={`${TINT_ROSE} flex items-center gap-2.5 px-3.5 py-3
                                active:scale-[0.99] transition-transform`}
                >
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
                    <span className="flex-1 text-[12px] font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                        {overdueCount} overdue task{overdueCount === 1 ? "" : "s"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400 shrink-0" />
                </Link>
            )}

            {/* ── Today's tasks ─────────────────────────────────── */}
            <section className={`${CARD} p-4`}>
                <header className="flex items-center justify-between mb-2">
                    <h3 className={H3}>Today's tasks</h3>
                    <Link
                        to="/workbench/tasks"
                        className="text-[11px] text-primary font-medium flex items-center gap-0.5
                                   hover:text-primary/80 transition-colors"
                    >
                        All <ArrowRight className="h-3 w-3" />
                    </Link>
                </header>

                {dueTodayCount === 0 ? (
                    <p className={`${META} py-1`}>Nothing due today. Enjoy the calm.</p>
                ) : (
                    <ul className="space-y-0.5">
                        {todayTasks.map((t) => (
                            <li key={t.id} className={`${ROW_FLAT} flex items-start gap-2.5`}>
                                <span
                                    className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${t.priority === "urgent"
                                        ? "bg-rose-500"
                                        : t.priority === "high"
                                            ? "bg-amber-500"
                                            : "bg-primary"
                                        }`}
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm truncate font-medium">{t.title}</p>
                                    {t.due_at && (
                                        <p className={`${META} tabular-nums`}>
                                            {fmtTime(t.due_at)}
                                        </p>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* ── Upcoming ─────────────────────────────────────── */}
            <section className={`${CARD} p-4`}>
                <header className="flex items-center justify-between mb-2">
                    <h3 className={H3}>Upcoming</h3>
                    <Link
                        to="/workbench/calendar"
                        className="text-[11px] text-primary font-medium flex items-center gap-0.5
                                   hover:text-primary/80 transition-colors"
                    >
                        All <ArrowRight className="h-3 w-3" />
                    </Link>
                </header>

                {upcomingUnified.length === 0 ? (
                    <p className={`${META} py-1`}>Nothing coming up.</p>
                ) : (
                    <ul className="space-y-0.5">
                        {upcomingUnified.map((row) => (
                            <li
                                key={row.key}
                                className={`${ROW_FLAT} flex items-center gap-2.5`}
                            >
                                <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${dotFor(row.kind)}`}
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm truncate font-medium capitalize">
                                        {row.title}
                                    </p>
                                    <p className={`${META} tabular-nums`}>{row.subtitle}</p>
                                </div>
                                <span className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground/70 shrink-0">
                                    {row.kind}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* ── Active goals ──────────────────────────────────── */}
            <section className={`${CARD} p-4`}>
                <header className="flex items-center justify-between mb-2">
                    <h3 className={H3}>Active goals</h3>
                    <Link
                        to="/workbench/goals"
                        className="text-[11px] text-primary font-medium flex items-center gap-0.5
                                   hover:text-primary/80 transition-colors"
                    >
                        All <ArrowRight className="h-3 w-3" />
                    </Link>
                </header>

                {activeGoals.length === 0 ? (
                    <EmptyState
                        icon={Target}
                        title="No goals yet"
                        description="Set your first goal to track progress."
                        actionLabel="Add goal"
                        onAction={() => { }}
                    />
                ) : (
                    <ul className="space-y-3">
                        {activeGoals.map((g) => (
                            <li key={g.id}>
                                <div className="flex items-center justify-between text-sm mb-1.5 gap-2">
                                    <p className="truncate font-medium">{g.title}</p>
                                    <span className={`${META} tabular-nums shrink-0`}>
                                        {g.progress}%
                                    </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-muted/60 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-primary transition-[width] duration-300"
                                        style={{ width: `${g.progress}%` }}
                                    />
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* ── Recent notes ──────────────────────────────────── */}
            <section className={`${CARD} p-4`}>
                <header className="flex items-center justify-between mb-2">
                    <h3 className={H3}>Recent notes</h3>
                    <Link
                        to="/workbench/notes"
                        className="text-[11px] text-primary font-medium flex items-center gap-0.5
                                   hover:text-primary/80 transition-colors"
                    >
                        All <ArrowRight className="h-3 w-3" />
                    </Link>
                </header>

                {recentNotes.length === 0 ? (
                    <EmptyState
                        icon={NotebookPen}
                        title="No notes yet"
                        description="Capture anything — clinical, study, life."
                        actionLabel="New note"
                        onAction={() => { }}
                    />
                ) : (
                    <ul className="space-y-0.5">
                        {recentNotes.map((n) => (
                            <li
                                key={n.id}
                                className={`${ROW_FLAT} flex items-center gap-2.5`}
                            >
                                <NotebookPen className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm truncate font-medium">{n.title}</p>
                                    <p className={`${META} tabular-nums`}>
                                        {fmtDate(n.updated_at)}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {/* ── Module shortcuts ──────────────────────────────── */}
            <div className="grid grid-cols-2 gap-2 pt-1">
                {[
                    { to: "/workbench/documents", label: "Documents", icon: FileText },
                    { to: "/workbench/finance", label: "Finance", icon: Wallet },
                    { to: "/workbench/goals", label: "Goals", icon: Target },
                    { to: "/workbench/notes", label: "Notes", icon: NotebookPen },
                ].map((m) => (
                    <Link
                        key={m.to}
                        to={m.to}
                        className={`${BTN_SOFT} h-auto py-3 flex items-center gap-2.5 justify-start px-3.5`}
                    >
                        <m.icon className="h-4 w-4 text-muted-foreground" />
                        <span className="text-xs font-medium">{m.label}</span>
                    </Link>
                ))}
            </div>
        </div>
    );
}