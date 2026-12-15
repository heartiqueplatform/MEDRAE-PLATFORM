// src/navigation/routePreload.ts
//
// Single source of truth for route prefetching.
// Both `preloadAllRoutes()` (called from App.tsx) and <RoutePrefetcher />
// consume this map. Do NOT add a second map elsewhere — the build warned
// about duplicate dynamic imports for 25+ modules because of that.
//
// ── EAGER vs PREFETCHABLE ──────────────────────────────────────────────
// Every route component in App.tsx is lazy() now, so EAGER_PAGE_LOADERS is
// empty. All preloadable routes live in PREFETCHABLE_PAGE_LOADERS with a
// priority and a role list. preloadAllRoutes() warms them on idle, throttled
// by connection type / saveData / role / tab visibility.
//
// All loaders point at the thunks in routeImports.ts so there is exactly
// one dynamic import per chunk (App.tsx lazy() and preloadRoute() share
// the same thunk).
// ───────────────────────────────────────────────────────────────────────

import * as RI from "./routeImports";

export type Role = "student" | "tutor" | "staff" | "unknown";
export type Priority = "high" | "medium" | "low";

export type LoaderDef = {
    loader: () => Promise<any>;
    priority: Priority;
    roles: Role[]; // which roles should prefetch this
};

// ── EAGER (kept for backward-compat; empty now that every route is lazy) ──
export const EAGER_PAGE_LOADERS: Record<string, () => Promise<any>> = {};

// ── PREFETCHABLE (safe to warm — only lazily referenced) ──────────────
// `roles: []` means "any role".
//
// Priorities:
//   high   → the page most users land on / navigate to first. Warms first.
//   medium → common destinations. Warms after high.
//   low    → niche pages. Warms last, only on fast connections.
//
// Roles:
//   student → student dashboard, feed, quizzes, listen, etc.
//   tutor   → tutor dashboard, exams, analytics, workbench.
//   staff   → staff dashboard, cpd, catalog, workbench.
//   []      → any role (profile, settings, notifications, etc.)
export const PREFETCHABLE_PAGE_LOADERS: Record<string, LoaderDef> = {
    // ── High priority — primary destinations ──
    "/listen": {
        loader: RI.ListenPageImport,
        priority: "high",
        roles: ["student"],
    },
    "/dashboard/student": {
        loader: RI.StudentDashboardImport,
        priority: "high",
        roles: ["student"],
    },
    "/dashboard/tutor": {
        loader: RI.TutorDashboardImport,
        priority: "high",
        roles: ["tutor"],
    },
    "/dashboard/staff": {
        loader: RI.StaffDashboardImport,
        priority: "high",
        roles: ["staff"],
    },
    "/feed": {
        loader: RI.FeedImport,
        priority: "high",
        roles: ["student"],
    },
    "/Medrae-quizzes": {
        loader: RI.MedraeQuizzesImport,
        priority: "high",
        roles: ["student"],
    },

    // ── Medium priority — common destinations ──
    "/profile": {
        loader: RI.ProfileImport,
        priority: "medium",
        roles: [],
    },
    "/settings": {
        loader: RI.SettingsImport,
        priority: "medium",
        roles: [],
    },
    "/notifications": {
        loader: RI.NotificationsImport,
        priority: "medium",
        roles: [],
    },
    "/announcements": {
        loader: RI.AnnouncementsImport,
        priority: "medium",
        roles: [],
    },
    "/progress": {
        loader: RI.StudyProgressImport,
        priority: "medium",
        roles: ["student"],
    },
    "/my-mistakes": {
        loader: RI.MyMistakesImport,
        priority: "medium",
        roles: ["student"],
    },
    "/resources": {
        loader: RI.ResourcesImport,
        priority: "medium",
        roles: [],
    },
    "/subscription": {
        loader: RI.SubscriptionImport,
        priority: "medium",
        roles: [],
    },
    "/nursing": {
        loader: RI.NursingHomeImport,
        priority: "medium",
        roles: ["student"],
    },
    "/assessments": {
        loader: RI.AssessmentHomeImport,
        priority: "medium",
        roles: ["student"],
    },
    "/market": {
        loader: RI.MarketFeedImport,
        priority: "medium",
        roles: [],
    },
    "/survival-hub": {
        loader: RI.SurvivalHubImport,
        priority: "medium",
        roles: ["student"],
    },
    "/medtube": {
        loader: RI.MedTubeImport,
        priority: "medium",
        roles: [],
    },
    "/calendar": {
        loader: RI.CalendarImport,
        priority: "medium",
        roles: [],
    },
    "/challenge": {
        loader: RI.ChallengeImport,
        priority: "medium",
        roles: ["student"],
    },
    "/tutor/exams": {
        loader: RI.TutorExamListImport,
        priority: "medium",
        roles: ["tutor"],
    },
    "/analytics": {
        loader: RI.StudentAnalyticsImport,
        priority: "medium",
        roles: ["tutor"],
    },
    "/cpd": {
        loader: RI.CpdDashboardImport,
        priority: "medium",
        roles: ["staff"],
    },
    "/cpd/catalog": {
        loader: RI.CpdCatalogImport,
        priority: "medium",
        roles: ["staff"],
    },
    "/workbench": {
        loader: () => import("@/workbench/routes"),
        priority: "medium",
        roles: ["tutor", "staff"],
    },

    // ── Low priority — niche destinations ──
    "/feedback": {
        loader: RI.FeedbackImport,
        priority: "low",
        roles: [],
    },
    "/help": {
        loader: RI.HelpCenterImport,
        priority: "low",
        roles: [],
    },
    "/assessment-notes": {
        loader: RI.AssessmentNotesImport,
        priority: "low",
        roles: [],
    },
    "/wallet": {
        loader: RI.StudentCoinsImport,
        priority: "low",
        roles: ["student"],
    },
    "/wallet/learn": {
        loader: RI.WalletLearnImport,
        priority: "low",
        roles: ["student"],
    },
    "/contribute": {
        loader: RI.ContributeImport,
        priority: "low",
        roles: [],
    },
    "/grouppay": {
        loader: RI.GroupPayHomeImport,
        priority: "low",
        roles: ["student"],
    },
    "/neldes": {
        loader: RI.NeldesScrollImport,
        priority: "low",
        roles: [],
    },
    "/menu": {
        loader: RI.MenuPageImport,
        priority: "low",
        roles: [],
    },
};

// ── Backward-compat: PAGE_LOADERS was the old name. ──────────────────
// Keep the export so any forgotten import doesn't break.
export const PAGE_LOADERS: Record<string, () => Promise<any>> = {
    ...EAGER_PAGE_LOADERS,
    ...Object.fromEntries(
        Object.entries(PREFETCHABLE_PAGE_LOADERS).map(([k, v]) => [k, v.loader]),
    ),
};

// ── Runtime state ────────────────────────────────────────────────────
const inflight = new Set<string>();
const warmedThisSession = (() => {
    try {
        const raw = sessionStorage.getItem("medrae_prefetch_warmed");
        return new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
        return new Set<string>();
    }
})();

function persistWarmed() {
    try {
        sessionStorage.setItem(
            "medrae_prefetch_warmed",
            JSON.stringify([...warmedThisSession]),
        );
    } catch {
        /* sessionStorage may be unavailable (private mode); ignore */
    }
}

// ── Public: prefetch a single route (idempotent, safe to call anytime) ─
export function preloadRoute(path: string) {
    const loader =
        PREFETCHABLE_PAGE_LOADERS[path]?.loader ?? EAGER_PAGE_LOADERS[path];
    if (!loader) return;
    if (inflight.has(path) || warmedThisSession.has(path)) return;
    inflight.add(path);
    loader()
        .then(() => {
            warmedThisSession.add(path);
            persistWarmed();
            inflight.delete(path);
        })
        .catch(() => {
            // Failed fetch: don't mark as warmed, allow retry next session.
            inflight.delete(path);
        });
}

// ── Connection / device helpers ──────────────────────────────────────
type AnyNavigator = Navigator & {
    connection?: {
        saveData?: boolean;
        effectiveType?: "slow-2g" | "2g" | "3g" | "4g";
        type?: string;
    };
};

function getConnection(): AnyNavigator["connection"] | undefined {
    if (typeof navigator === "undefined") return undefined;
    return (navigator as AnyNavigator).connection;
}

function getEffectiveType(): "slow-2g" | "2g" | "3g" | "4g" | "unknown" {
    const c = getConnection();
    return (c?.effectiveType as any) ?? "unknown";
}

function isSaveData(): boolean {
    return !!getConnection()?.saveData;
}

function readRole(): Role {
    if (typeof localStorage === "undefined") return "unknown";
    const raw = localStorage.getItem("last_known_role");
    if (!raw) return "unknown";
    const lower = raw.toLowerCase();
    if (lower === "student" || lower === "tutor" || lower === "staff") {
        return lower as Role;
    }
    return "unknown";
}

// ── Priority ordering ────────────────────────────────────────────────
const PRIORITY_ORDER: Record<Priority, number> = {
    high: 0,
    medium: 1,
    low: 2,
};

function allowedPrioritiesForConnection(): Priority[] {
    if (isSaveData()) return [];
    const et = getEffectiveType();
    if (et === "slow-2g" || et === "2g" || et === "3g") {
        return ["high"];
    }
    if (et === "4g" || et === "unknown") {
        return ["high", "medium"];
    }
    return ["high", "medium", "low"];
}

// ── Public: warm all eligible routes ─────────────────────────────────
export function preloadAllRoutes(delayMs = 300) {
    if (typeof window === "undefined") return;
    if (isSaveData()) return;

    const run = () => {
        if (document.hidden) return;

        const role = readRole();
        const allowedPriorities = new Set(allowedPrioritiesForConnection());
        if (allowedPriorities.size === 0) return;

        const entries = Object.entries(PREFETCHABLE_PAGE_LOADERS)
            .filter(([, def]) => allowedPriorities.has(def.priority))
            .filter(([, def]) => {
                if (def.roles.length === 0) return true;
                if (role === "unknown") return def.roles.length === 0;
                return def.roles.includes(role);
            })
            .sort(
                ([, a], [, b]) =>
                    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
            );

        if (entries.length === 0) return;

        const gapFor = (p: Priority) =>
            p === "high" ? 200 : p === "medium" ? 400 : 800;

        let i = 0;
        const next = () => {
            if (document.hidden) return;
            if (i >= entries.length) return;
            const [path, def] = entries[i++];
            preloadRoute(path);
            setTimeout(next, gapFor(def.priority));
        };
        next();
    };

    const ric = (window as any).requestIdleCallback as
        | ((cb: () => void, opts?: { timeout: number }) => number)
        | undefined;

    if (ric) {
        ric(run, { timeout: 4000 });
    } else {
        setTimeout(run, Math.max(delayMs, 1500));
    }
}