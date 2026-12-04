// src/components/workbench/WorkbenchCard.tsx
// ─────────────────────────────────────────────────────────────
// The Medrae Workbench hook card.
//
// Surface language:
//   • Light mode  → bluish aurora wash, FLAT (no shadow, no ring)
//   • Dark mode   → solid #161b22 (matches Challenge card), thin ring
//   • Corners     → rounded-xl everywhere
//   • Lottie kept as a soft tint, not a focal graphic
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

// ── shared surface classes ──────────────────────────────────
// Light: flat bluish wash, no shadow, no ring.
// Dark : solid #161b22, thin ring, inner aurora only.
const SURFACE =
    "relative overflow-hidden " +
    "bg-gradient-to-br from-primary/[0.08] via-primary/[0.03] to-transparent " +
    "dark:from-[#161b22] dark:via-[#161b22] dark:to-[#161b22] " +
    "ring-0 ring-transparent dark:ring-1 dark:ring-white/10 " +
    "shadow-none";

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
                className={`${SURFACE} w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left active:scale-[0.98] transition-transform`}
            >
                {/* Lottie — soft tint from the right */}
                <div className="pointer-events-none absolute -right-3 top-1/2 -translate-y-1/2 h-[150%] w-[38%] opacity-30 dark:opacity-25">
                    <WorkbenchLottie opacity={1} />
                </div>

                <div className="relative h-10 w-10 rounded-xl
                                bg-gradient-to-br from-primary/20 to-primary/8
                                dark:from-primary/20 dark:to-primary/8
                                ring-1 ring-primary/15
                                flex items-center justify-center shrink-0">
                    <Sparkles className="h-4 w-4 text-primary" />
                </div>

                <div className="relative flex-1 min-w-0">
                    <p className="text-[13px] font-semibold truncate">{headline}</p>
                    <p className="text-[10.5px] text-muted-foreground truncate">
                        {subline}
                    </p>
                </div>

                {/* Live pulse dot for action */}
                {hasAction && (
                    <motion.span
                        aria-hidden
                        className="relative h-2 w-2 rounded-full bg-primary shrink-0"
                        animate={{ scale: [1, 1.5, 1], opacity: [0.6, 1, 0.6] }}
                        transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                    >
                        <span className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />
                    </motion.span>
                )}

                <div className="relative h-8 w-8 rounded-full
                                bg-primary/10 ring-1 ring-primary/15
                                flex items-center justify-center shrink-0">
                    <ArrowUpRight className="h-4 w-4 text-primary" />
                </div>
            </motion.button>
        );
    }

    // ── hero ────────────────────────────────────────────────
    if (variant === "hero") {
        return (
            <motion.button
                onClick={handleTap}
                whileTap={{ scale: 0.99 }}
                className={`${SURFACE} w-full rounded-xl px-6 py-6 min-h-[280px] text-left active:scale-[0.99] transition-transform`}
            >
                {/* Aurora backdrop — inner only, no outer glow */}
                <motion.div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-xl"
                    style={{
                        background:
                            "radial-gradient(ellipse at 85% 15%, hsl(var(--primary)/0.16), transparent 55%), radial-gradient(ellipse at 10% 90%, hsl(var(--primary)/0.10), transparent 55%)",
                    }}
                    animate={
                        hasAction
                            ? { opacity: [0.7, 1, 0.7] }
                            : { opacity: 0.85 }
                    }
                    transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                />

                {/* Lottie — co-star, right side with fade mask */}
                <div className="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 h-[180%] w-[58%]">
                    <div
                        style={{
                            maskImage:
                                "linear-gradient(to left, black 55%, transparent 100%)",
                            WebkitMaskImage:
                                "linear-gradient(to left, black 55%, transparent 100%)",
                        }}
                        className="w-full h-full opacity-60 dark:opacity-50"
                    >
                        <WorkbenchLottie opacity={0.7} />
                    </div>
                </div>

                <div className="relative flex flex-col justify-between h-full min-h-[180px]">
                    {/* Label row with pulse dot */}
                    <div className="flex items-center gap-2 mb-1">
                        <div className="h-9 w-9 rounded-xl
                                        bg-gradient-to-br from-primary/25 to-primary/10
                                        ring-1 ring-primary/20
                                        flex items-center justify-center">
                            <Sparkles className="h-[18px] w-[18px] text-primary" />
                        </div>
                        <span className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-primary">
                            Medrae Workbench
                        </span>
                        {pulse.hasAny && (
                            <span className="relative flex h-2 w-2 ml-0.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary/60 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                            </span>
                        )}
                    </div>

                    <div className="py-2">
                        <p className="text-[26px] font-semibold tracking-tight leading-[1.12] pr-24">
                            {headline}
                        </p>
                        <p className="text-[13px] text-muted-foreground mt-2 pr-24 leading-snug">
                            {subline}
                        </p>
                    </div>

                    {/* Live data pills */}
                    <div className="flex items-center gap-2 flex-wrap mt-2">
                        {pulse.tasksDue > 0 && (
                            <Pill icon={CheckSquare} value={pulse.tasksDue} label="tasks" />
                        )}
                        {pulse.shiftsUpcoming > 0 && (
                            <Pill icon={Clock} value={pulse.shiftsUpcoming} label="shifts" />
                        )}
                        {pulse.clinicalTotal > 0 && (
                            <Pill icon={Stethoscope} value={pulse.clinicalTotal} label="logs" />
                        )}
                        {!pulse.hasAny && (
                            <Pill icon={Sparkles} label="Ready to start" muted />
                        )}
                    </div>

                    {/* Action orb — pulses only when actionable */}
                    <motion.div
                        className="absolute top-2 right-0 h-12 w-12 rounded-full
                                   bg-gradient-to-br from-primary to-primary/70
                                   shadow-[0_4px_16px_-2px_hsl(var(--primary)/0.4)]
                                   flex items-center justify-center"
                        animate={
                            hasAction
                                ? { scale: [1, 1.08, 1] }
                                : { scale: 1 }
                        }
                        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                    >
                        <ArrowUpRight className="h-5 w-5 text-primary-foreground" />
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
            className={`${SURFACE} group w-full rounded-xl px-4 py-4 text-left active:scale-[0.985] transition-all`}
        >
            {/* Breathing glow — only when there's action, inner only */}
            {hasAction && (
                <motion.div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-xl"
                    style={{
                        background:
                            "linear-gradient(135deg, hsl(var(--primary)/0.14), transparent 40%, transparent 60%, hsl(var(--primary)/0.10))",
                    }}
                    animate={{ opacity: [0.5, 1, 0.5] }}
                    transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
                />
            )}

            {/* Lottie — corner, with fade mask */}
            <div className="pointer-events-none absolute -right-4 -top-3 h-[150%] w-[45%]">
                <div
                    style={{
                        maskImage:
                            "linear-gradient(to left, black 45%, transparent 100%)",
                        WebkitMaskImage:
                            "linear-gradient(to left, black 45%, transparent 100%)",
                    }}
                    className="w-full h-full opacity-40 dark:opacity-30"
                >
                    <WorkbenchLottie opacity={0.45} />
                </div>
            </div>

            <div className="relative flex items-start gap-3">
                <div className="h-11 w-11 rounded-xl
                                bg-gradient-to-br from-primary/20 to-primary/8
                                dark:from-primary/20 dark:to-primary/8
                                ring-1 ring-primary/15
                                flex items-center justify-center shrink-0
                                dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                    <Sparkles className="h-5 w-5 text-primary" />
                </div>

                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
                            Medrae Workbench
                        </span>
                        {pulse.hasAny && (
                            <motion.span
                                aria-hidden
                                className="h-1.5 w-1.5 rounded-full bg-primary"
                                animate={{ scale: [1, 1.4, 1], opacity: [0.7, 1, 0.7] }}
                                transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                            />
                        )}
                    </div>
                    <p className="text-[15px] font-semibold tracking-tight leading-tight truncate mt-1">
                        {headline}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                        {subline}
                    </p>

                    {/* Live data pills — always visible */}
                    {(pulse.tasksDue > 0 ||
                        pulse.shiftsUpcoming > 0 ||
                        pulse.clinicalTotal > 0) && (
                            <div className="flex items-center gap-1.5 flex-wrap mt-2">
                                {pulse.tasksDue > 0 && (
                                    <MiniPill icon={CheckSquare} value={pulse.tasksDue} />
                                )}
                                {pulse.shiftsUpcoming > 0 && (
                                    <MiniPill icon={Clock} value={pulse.shiftsUpcoming} />
                                )}
                                {pulse.clinicalTotal > 0 && (
                                    <MiniPill icon={Stethoscope} value={pulse.clinicalTotal} />
                                )}
                            </div>
                        )}
                </div>

                {/* Action orb */}
                <motion.div
                    className="shrink-0 self-center h-9 w-9 rounded-full
                               bg-gradient-to-br from-primary to-primary/70
                               shadow-[0_2px_8px_-1px_hsl(var(--primary)/0.35)]
                               flex items-center justify-center
                               group-hover:scale-105 transition-transform"
                    animate={hasAction ? { scale: [1, 1.08, 1] } : undefined}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                >
                    <ArrowUpRight className="h-4 w-4 text-primary-foreground" />
                </motion.div>
            </div>
        </motion.button>
    );
}

// ── big chip for hero variant ──────────────────────────────
function Pill({
    icon: Icon,
    value,
    label,
    muted = false,
}: {
    icon: typeof Clock;
    value?: number;
    label: string;
    muted?: boolean;
}) {
    return (
        <div
            className={`flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full
                        ${muted
                    ? "bg-muted/60 text-muted-foreground"
                    : "bg-primary/10 text-primary ring-1 ring-primary/15"
                }`}
        >
            <Icon className="h-3.5 w-3.5" />
            {value !== undefined && (
                <span className="font-bold tabular-nums">{value}</span>
            )}
            <span className={value !== undefined ? "text-muted-foreground" : ""}>
                {label}
            </span>
        </div>
    );
}

// ── tiny chip for default variant ──────────────────────────
function MiniPill({
    icon: Icon,
    value,
}: {
    icon: typeof Clock;
    value: number;
}) {
    return (
        <div className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full
                        bg-primary/8 text-primary ring-1 ring-primary/15">
            <Icon className="h-3 w-3" />
            <span className="font-bold tabular-nums">{value}</span>
        </div>
    );
}