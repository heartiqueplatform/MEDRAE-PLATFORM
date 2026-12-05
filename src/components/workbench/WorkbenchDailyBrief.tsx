// src/components/workbench/WorkbenchDailyBrief.tsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Clock, CheckSquare, Stethoscope, ArrowRight } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { db } from "@/workbench/db/schema";
import { CenteredModal } from "@/components/ui/CenteredModal";

// ─────────────────────────────────────────────────────────────
// 🧪 DEV TEST SWITCH
//   true  → always opens on reload (ignores localStorage + data)
//   false → normal production behavior (once per day, needs data)
// Turn this OFF before shipping.
// ─────────────────────────────────────────────────────────────
const FORCE_BRIEF_FOR_TESTING = false; // prod

const KEY = "wb_brief_seen_date";
const todayKey = () => new Date().toISOString().slice(0, 10);

export function WorkbenchDailyBrief() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const uid = user?.id ?? "";
    const [open, setOpen] = useState(false);

    const pulse = useLiveQuery(
        async () => {
            if (!uid) {
                return { tasksDue: 0, shiftsUpcoming: 0, clinicalTotal: 0, nextShiftAt: null as number | null };
            }
            const now = Date.now();
            const [tasks, shifts, logs] = await Promise.all([
                db.tasks.where("user_id").equals(uid)
                    .filter((t) => !t.deleted_at && t.status !== "completed" && t.status !== "cancelled"
                        && t.due_at !== null && t.due_at >= now)
                    .toArray(),
                db.shifts.where("user_id").equals(uid)
                    .filter((s) => !s.deleted_at && s.start_at >= now)
                    .toArray(),
                db.clinical_logs.where("user_id").equals(uid)
                    .filter((l) => !l.deleted_at)
                    .toArray(),
            ]);
            const next = [...shifts].sort((a, b) => a.start_at - b.start_at)[0]?.start_at ?? null;
            return { tasksDue: tasks.length, shiftsUpcoming: shifts.length, clinicalTotal: logs.length, nextShiftAt: next };
        },
        [uid],
    ) ?? { tasksDue: 0, shiftsUpcoming: 0, clinicalTotal: 0, nextShiftAt: null };

    // ── Open logic ────────────────────────────────────────────
    // TEST MODE: force open shortly after mount, every reload.
    // PROD MODE: once per day, only if there's something worth saying.
    useEffect(() => {
        if (FORCE_BRIEF_FOR_TESTING) {
            const t = setTimeout(() => setOpen(true), 600);
            return () => clearTimeout(t);
        }

        if (!uid || !pulse) return;
        const worthSaying =
            pulse.tasksDue > 0 ||
            pulse.nextShiftAt !== null ||
            pulse.shiftsUpcoming > 0;
        if (!worthSaying) return;
        if (localStorage.getItem(KEY) === todayKey()) return;
        const t = setTimeout(() => setOpen(true), 1200);
        return () => clearTimeout(t);
    }, [uid, pulse]);

    const dismiss = () => {
        // In test mode, don't burn the day so the next reload still opens.
        if (!FORCE_BRIEF_FOR_TESTING) {
            localStorage.setItem(KEY, todayKey());
        }
        setOpen(false);
    };

    const go = () => {
        dismiss();
        navigate("/workbench");
    };

    // Nothing to say → never render.
    // In test mode, always render so you can see the UI even with zero data.
    const hasSomething =
        FORCE_BRIEF_FOR_TESTING ||
        pulse.tasksDue > 0 ||
        pulse.nextShiftAt !== null;

    if (!hasSomething) return null;

    const headline = pulse.nextShiftAt
        ? "Your shift is coming up."
        : pulse.tasksDue > 0
            ? `You have ${pulse.tasksDue} task${pulse.tasksDue === 1 ? "" : "s"} today.`
            : "Here's your Workbench snapshot.";

    return (
        <CenteredModal
            open={open}
            onClose={dismiss}
            title="Your day, briefed"
            subtitle={headline}
            maxWidthClass="max-w-md"
            maxHeight="80vh"
            footer={
                <button
                    onClick={go}
                    className="w-full h-11 rounded-xl bg-primary text-primary-foreground font-semibold
                               flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                >
                    Open Workbench
                    <ArrowRight className="h-4 w-4" />
                </button>
            }
        >
            <div className="px-4 py-4 space-y-4">
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-snug">
                    {pulse.tasksDue > 0
                        ? "A few things are waiting for you — here's the quick picture."
                        : "Here's what's ahead in your Workbench."}
                </p>

                <div className="flex items-center gap-2 flex-wrap">
                    {pulse.tasksDue > 0 && (
                        <Pill icon={CheckSquare} value={pulse.tasksDue} label="tasks due" />
                    )}
                    {pulse.shiftsUpcoming > 0 && (
                        <Pill icon={Clock} value={pulse.shiftsUpcoming} label="shifts ahead" />
                    )}
                    {pulse.clinicalTotal > 0 && (
                        <Pill icon={Stethoscope} value={pulse.clinicalTotal} label="logged" />
                    )}
                    {/* Test mode with no data → show a placeholder so the sheet isn't empty */}
                    {FORCE_BRIEF_FOR_TESTING &&
                        pulse.tasksDue === 0 &&
                        pulse.shiftsUpcoming === 0 &&
                        pulse.clinicalTotal === 0 && (
                            <span className="text-[11px] text-slate-400">
                                (test mode — no real data for this user yet)
                            </span>
                        )}
                </div>

                {pulse.nextShiftAt && (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5
                                    ring-1 ring-amber-200/60 dark:ring-amber-500/20">
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">
                            Next shift
                        </p>
                        <p className="mt-0.5 text-[13px] font-semibold text-amber-900 dark:text-amber-100">
                            {formatShift(pulse.nextShiftAt)}
                        </p>
                    </div>
                )}
            </div>
        </CenteredModal>
    );
}

function Pill({
    icon: Icon,
    value,
    label,
}: {
    icon: React.ElementType;
    value: number;
    label: string;
}) {
    return (
        <span className="flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full
                         bg-primary/10 text-primary ring-1 ring-primary/15">
            <Icon className="h-3.5 w-3.5" />
            <span className="font-bold tabular-nums">{value}</span>
            <span className="text-muted-foreground">{label}</span>
        </span>
    );
}

function formatShift(ms: number) {
    const d = new Date(ms);
    const diff = ms - Date.now();
    const h = Math.round(diff / 36e5);
    const rel = h < 1
        ? `${Math.round(diff / 6e4)}m`
        : h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
    return `${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} · in ${rel}`;
}