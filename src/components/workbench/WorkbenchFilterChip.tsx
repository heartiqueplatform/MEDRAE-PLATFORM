// src/components/workbench/WorkbenchFilterChip.tsx
// ─────────────────────────────────────────────────────────────
// The Workbench entry point as a filter-style pill with a live badge.
// Lives first in the StudentFilters rail. Zero extra vertical space.
// Badge priority: imminent shift → tasks due today → clinical logs.
//
// Visual rules:
//   • SOLID indigo — no gradient, no "AI vibe".
//   • Phone: static dot. Tablet/desktop (sm+): subtle ping halo.
//   • Haptic on press-in (touchstart) so it feels like a real button,
//     not just on release.
// ─────────────────────────────────────────────────────────────
import { useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { motion } from "framer-motion";
import { Briefcase, Clock, CheckSquare, Stethoscope } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { db } from "@/workbench/db/schema";

const startOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x.getTime();
};

function relTime(ms: number) {
    const diff = ms - Date.now();
    if (diff < 0) return null;
    const h = Math.round(diff / 36e5);
    if (h < 1) return `${Math.max(1, Math.round(diff / 6e4))}m`;
    if (h < 24) return `${h}h`;
    return `${Math.round(h / 24)}d`;
}

// Keyboard-safe tap — same pattern as the Workbench footer.
const tapSafe = {
    tabIndex: -1 as const,
    onMouseDown: (e: React.MouseEvent) => {
        e.preventDefault();
    },
    onTouchStart: () => {
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body && typeof active.blur === "function") {
            active.blur();
        }
    },
    onTouchEnd: () => {
        const active = document.activeElement as HTMLElement | null;
        if (active && active !== document.body && typeof active.blur === "function") {
            active.blur();
        }
    },
};

export function WorkbenchFilterChip() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const uid = user?.id ?? "";

    const todayStart = startOfDay(new Date());
    const todayEnd = todayStart + 24 * 60 * 60 * 1000;

    // Guard so the press-in haptic fires once per tap, not on drag/scroll.
    const vibratedRef = useRef(false);

    const pulse = useLiveQuery(
        async () => {
            if (!uid) {
                return { tasksDue: 0, nextShiftAt: null as number | null, clinicalTotal: 0 };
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
            const next =
                [...shifts].sort((a, b) => a.start_at - b.start_at)[0]?.start_at ?? null;
            return {
                tasksDue: tasks.length,
                nextShiftAt: next,
                clinicalTotal: logs.length,
            };
        },
        [uid, todayStart],
    ) ?? { tasksDue: 0, nextShiftAt: null, clinicalTotal: 0 };

    // Badge priority: imminent shift → tasks due → clinical logs → none
    const badge = useMemo(() => {
        if (pulse.nextShiftAt) {
            const rel = relTime(pulse.nextShiftAt);
            if (rel && !rel.includes("d")) {
                return {
                    icon: Clock,
                    text: rel,
                    tone: "amber" as const,
                    label: "next shift",
                };
            }
        }
        if (pulse.tasksDue > 0) {
            return {
                icon: CheckSquare,
                text: String(pulse.tasksDue),
                tone: "rose" as const,
                label: "tasks due",
            };
        }
        if (pulse.clinicalTotal > 0) {
            return {
                icon: Stethoscope,
                text: String(pulse.clinicalTotal),
                tone: "emerald" as const,
                label: "logged",
            };
        }
        return null;
    }, [pulse]);

    const toneClass = badge
        ? {
            amber: "bg-amber-500 text-white",
            rose: "bg-rose-500 text-white",
            emerald: "bg-emerald-500 text-white",
        }[badge.tone]
        : "";

    const handlePressIn = () => {
        if (vibratedRef.current) return;
        if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate(10);
        }
        vibratedRef.current = true;
    };

    const handlePressOut = () => {
        vibratedRef.current = false;
    };

    return (
        <motion.button
            onClick={() => {
                if (typeof navigator !== "undefined" && navigator.vibrate) {
                    navigator.vibrate(10);
                }
                navigate("/workbench");
            }}
            whileTap={{ scale: 0.95 }}
            {...tapSafe}
            onPointerDown={handlePressIn}
            onPointerUp={handlePressOut}
            onPointerCancel={handlePressOut}
            onPointerLeave={handlePressOut}
            className="shrink-0 flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[12px] font-bold
                       bg-indigo-600 text-white
                       shadow-none active:scale-95 transition-transform"
            aria-label={
                badge
                    ? `Open Workbench — ${badge.label}: ${badge.text}`
                    : "Open Workbench"
            }
            style={{ touchAction: "manipulation" }}
        >
            {badge && (
                // Phone: static solid dot (no fade, no animation).
                // sm+: subtle ping halo for a bit of life on larger screens.
                <span className="relative flex h-2 w-2 -ml-0.5">
                    <span className="hidden sm:inline-flex animate-ping absolute h-full w-full rounded-full bg-white/70" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
                </span>
            )}
            <Briefcase className="w-3.5 h-3.5" />
            Workbench
            {badge && (
                <span
                    className={`ml-0.5 inline-flex items-center gap-1 px-1.5 h-[16px] rounded-full text-[9px] font-black ${toneClass}`}
                >
                    <badge.icon className="w-2.5 h-2.5" />
                    {badge.text}
                </span>
            )}
        </motion.button>
    );
}