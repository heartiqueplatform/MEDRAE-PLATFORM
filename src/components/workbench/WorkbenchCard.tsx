// src/components/workbench/WorkbenchCard.tsx
// ─────────────────────────────────────────────────────────────
// The Medrae Workbench hook card.
//
// Psychological design choices:
//   • A live Lottie animation in the background → "this is real,
//     this is happening, I should look at it."
//   • A pulsing dot next to the label → the same primitive used
//     by every messaging app to signal "unread". Fires only when
//     there's actual activity, so it's never a lie.
//   • The headline grows into the largest element when there's
//     something to do → the card literally gets louder.
//   • Arrow pulses when there's something to act on.
//   • One tap → /workbench. No competing taps.
// ─────────────────────────────────────────────────────────────
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import {
    ArrowUpRight,
    Sparkles,
    Clock,
    CheckSquare,
    Stethoscope,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { db } from "@/workbench/db/schema";
import WorkbenchLottie from "./WorkbenchLottie";

// ── helpers ─────────────────────────────────────────────────
const startOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
};

const nextHours = (ms: number) => {
    const diff = ms - Date.now();
    if (diff < 0) return null;
    const h = Math.round(diff / 36e5);
    if (h < 1) {
        const m = Math.round(diff / 6e4);
        return `${m}m`;
    }
    if (h < 24) return `${h}h`;
    const d = Math.round(h / 24);
    return `${d}d`;
};

// ── component ───────────────────────────────────────────────
type Variant = "default" | "compact" | "hero";

export function WorkbenchCard({
    variant = "default",
}: {
    variant?: Variant;
}) {
    const navigate = useNavigate();
    const { user } = useAuth();
    const uid = user?.id ?? "";

    const todayStart = startOfDay(new Date());
    const todayEnd = todayStart + 24 * 60 * 60 * 1000;

    // ── live aggregate ──────────────────────────────────────
    const pulse = useLiveQuery(
        async () => {
            if (!uid) {
                return {
                    tasksDue: 0,
                    shiftsUpcoming: 0,
                    clinicalTotal: 0,
                    nextShiftAt: null as number | null,
                    hasAny: false,
                };
            }

            const [tasks, shifts, logs] = await Promise.all([
                db.tasks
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
                    .toArray(),
                db.shifts
                    .where("user_id").equals(uid)
                    .filter((s) => !s.deleted_at && s.start_at >= Date.now())
                    .toArray(),
                db.clinical_logs
                    .where("user_id").equals(uid)
                    .filter((l) => !l.deleted_at)
                    .toArray(),
            ]);

            const sortedShifts = [...shifts].sort(
                (a, b) => a.start_at - b.start_at,
            );

            return {
                tasksDue: tasks.length,
                shiftsUpcoming: shifts.length,
                clinicalTotal: logs.length,
                nextShiftAt: sortedShifts[0]?.start_at ?? null,
                hasAny: tasks.length + shifts.length + logs.length > 0,
            };
        },
        [uid, todayStart],
    ) ?? {
        tasksDue: 0,
        shiftsUpcoming: 0,
        clinicalTotal: 0,
        nextShiftAt: null,
        hasAny: false,
    };

    // ── copy — professional, brand-first ────────────────────
    const headline = useMemo(() => {
        if (!pulse.hasAny) {
            return "Your nursing career, organised.";
        }
        if (pulse.nextShiftAt) {
            const rel = nextHours(pulse.nextShiftAt);
            if (rel && !rel.includes("d")) return `Your shift begins in ${rel}.`;
        }
        if (pulse.tasksDue > 0) {
            return `You have ${pulse.tasksDue} item${pulse.tasksDue === 1 ? "" : "s"} waiting.`;
        }
        if (pulse.shiftsUpcoming > 0) {
            return `${pulse.shiftsUpcoming} shift${pulse.shiftsUpcoming === 1 ? "" : "s"} scheduled ahead.`;
        }
        if (pulse.clinicalTotal > 0) {
            return `Your clinical record is ready.`;
        }
        return "Continue where you left off.";
    }, [pulse]);

    const subline = useMemo(() => {
        if (!pulse.hasAny) {
            return "Shifts · procedures · portfolio — all in one place.";
        }
        if (pulse.nextShiftAt && pulse.tasksDue > 0) {
            return `${pulse.tasksDue} task${pulse.tasksDue === 1 ? "" : "s"} · next shift in ${nextHours(pulse.nextShiftAt)}`;
        }
        if (pulse.clinicalTotal > 0) {
            return `${pulse.clinicalTotal} logged in your portfolio`;
        }
        return "Tap to open";
    }, [pulse]);

    const hasAction =
        pulse.tasksDue > 0 || pulse.nextShiftAt !== null || pulse.shiftsUpcoming > 0;

    function handleTap() {
        if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate(30);
        }
        navigate("/workbench");
    }

    // ── compact ─────────────────────────────────────────────
    if (variant === "compact") {
        return (
            <motion.button
                onClick={handleTap}
                whileTap={{ scale: 0.98 }}
                className="w-full flex items-center gap-3 rounded-2xl px-4 py-2.5
                           bg-gradient-to-br from-primary/[0.06] via-primary/[0.02] to-transparent
                           shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-left
                           active:scale-[0.98] transition-transform"
            >
                <div className="h-9 w-9 rounded-xl bg-primary/12 flex items-center justify-center shrink-0">
                    <Sparkles className="h-4 w-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold truncate">
                        {headline}
                    </p>
                    <p className="text-[10.5px] text-muted-foreground truncate">
                        {subline}
                    </p>
                </div>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </motion.button>
        );
    }
    // ── hero ────────────────────────────────────────────────
    if (variant === "hero") {
        return (
            <motion.button
                onClick={handleTap}
                whileTap={{ scale: 0.99 }}
                className="relative w-full overflow-hidden rounded-sm px-6   py-5 min-h-[260px] text-left
                           bg-gradient-to-br from-primary/[0.12] via-primary/[0.05] to-transparent
                           shadow-[0_6px_24px_rgba(0,0,0,0.08)]
                           active:scale-[0.99] transition-transform"
            >
                {/* Lottie — the star of the show on the right */}
                <div className="pointer-events-none absolute -right-6 top-1/2 -translate-y-1/2 h-[160%] w-[62%]">
                    <WorkbenchLottie opacity={0.6} />
                </div>

                {/* Soft glow */}
                <div
                    aria-hidden
                    className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-primary/20 blur-3xl"
                />

                <div className="relative flex flex-col justify-between h-full min-h-[160px]">
                    {/* Label row with pulse dot */}
                    <div className="flex items-center gap-2 mb-1">
                        <div className="h-8 w-8 rounded-xl bg-primary/15 flex items-center justify-center">
                            <Sparkles className="h-4 w-4 text-primary" />
                        </div>
                        <span className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-primary">
                            Medrae Workbench
                        </span>
                        {pulse.hasAny && (
                            <motion.span
                                aria-hidden
                                className="h-1.5 w-1.5 rounded-full bg-primary ml-0.5"
                                animate={{
                                    scale: [1, 1.4, 1],
                                    opacity: [0.7, 1, 0.7],
                                }}
                                transition={{
                                    duration: 1.6,
                                    repeat: Infinity,
                                    ease: "easeInOut",
                                }}
                            />
                        )}
                    </div>

                    <div className="py-1">
                        <p className="text-[24px] font-semibold tracking-tight leading-[1.15] pr-20">
                            {headline}
                        </p>
                        <p className="text-[13px] text-muted-foreground mt-1.5 pr-20 leading-snug">
                            {subline}
                        </p>
                    </div>

                    <div className="flex items-center gap-5 mt-2">
                        {pulse.tasksDue > 0 && (
                            <Chip icon={CheckSquare} value={pulse.tasksDue} label="tasks" />
                        )}
                        {pulse.shiftsUpcoming > 0 && (
                            <Chip icon={Clock} value={pulse.shiftsUpcoming} label="shifts" />
                        )}
                        {pulse.clinicalTotal > 0 && (
                            <Chip icon={Stethoscope} value={pulse.clinicalTotal} label="logs" />
                        )}
                    </div>

                    {/* Arrow — pulses when actionable */}
                    <motion.div
                        className="absolute top-1 right-0 h-10 w-10 rounded-full bg-primary/15 flex items-center justify-center"
                        animate={
                            hasAction
                                ? { scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }
                                : undefined
                        }
                        transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: "easeInOut",
                        }}
                    >
                        <ArrowUpRight className="h-5 w-5 text-primary" />
                    </motion.div>
                </div>
            </motion.button>
        );
    }
    // ── default ─────────────────────────────────────────────
    return (
        <motion.button
            onClick={handleTap}
            whileTap={{ scale: 0.985 }}
            className="relative w-full overflow-hidden rounded-3xl px-4 py-3 text-left
                       bg-card shadow-[0_2px_8px_rgba(0,0,0,0.05)]
                       active:scale-[0.985] transition-transform"
        >
            {/* Lottie — quiet, corner */}
            <div className="pointer-events-none absolute -right-4 -top-2 h-[140%] w-[42%]">
                <WorkbenchLottie opacity={0.35} />
            </div>
            <div
                aria-hidden
                className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-primary/15 blur-3xl"
            />

            <div className="relative flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-primary/12 flex items-center justify-center shrink-0">
                    <Sparkles className="h-[18px] w-[18px] text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                            Medrae Workbench
                        </span>
                        {pulse.hasAny && (
                            <motion.span
                                aria-hidden
                                className="h-1.5 w-1.5 rounded-full bg-primary"
                                animate={{
                                    scale: [1, 1.3, 1],
                                    opacity: [0.7, 1, 0.7],
                                }}
                                transition={{
                                    duration: 1.6,
                                    repeat: Infinity,
                                    ease: "easeInOut",
                                }}
                            />
                        )}
                    </div>
                    <p className="text-[15px] font-semibold tracking-tight leading-tight truncate mt-0.5">
                        {headline}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                        {subline}
                    </p>
                </div>
                <div className="shrink-0 self-center h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <ArrowUpRight className="h-4 w-4 text-primary" />
                </div>
            </div>
        </motion.button>
    );
}

// ── small chip for hero variant ────────────────────────────
function Chip({
    icon: Icon,
    value,
    label,
}: {
    icon: typeof Clock;
    value: number;
    label: string;
}) {
    return (
        <div className="flex items-center gap-1.5 text-[11px]">
            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-semibold tabular-nums">{value}</span>
            <span className="text-muted-foreground">{label}</span>
        </div>
    );
}