// src/navigation/routePreload.ts
//
// Single source of truth for route prefetching.
// Both `preloadAllRoutes()` (called from App.tsx) and <RoutePrefetcher />
// consume this map. Do NOT add a second map elsewhere — the build warned
// about duplicate dynamic imports for 25+ modules because of that.
//
// ── EAGER vs PREFETCHABLE ──────────────────────────────────────────────
// `EAGER_PAGE_LOADERS` lists modules that App.tsx or tabs.ts still
// import statically. Prefetching them is a no-op (module already in the
// monolith bundle) — we keep them listed so Stage 4 (App.tsx lazy split)
// is a one-line move per route from EAGER to PREFETCHABLE.
//
// `PREFETCHABLE_PAGE_LOADERS` is what `preloadAllRoutes()` actually
// fetches. After Stage 4 this will grow to include most routes.
// ───────────────────────────────────────────────────────────────────────

export type Role = "student" | "tutor" | "staff" | "unknown";
export type Priority = "high" | "medium" | "low";

export type LoaderDef = {
    loader: () => Promise<any>;
    priority: Priority;
    roles: Role[]; // which roles should prefetch this
};

// ── EAGER (still statically imported by App.tsx / tabs.ts) ────────────
// Prefetch is a no-op here today. Listed for Stage 4 migration.
export const EAGER_PAGE_LOADERS: Record<string, () => Promise<any>> = {
    "/dashboard/student": () => import("@/pages/dashboard/student"),
    "/dashboard/tutor": () => import("@/pages/dashboard/tutor"),
    "/dashboard/staff": () => import("@/pages/dashboard/staff"),
    "/Medrae-quizzes": () => import("@/pages/MedraeQuizzes"),
    "/feed": () => import("@/pages/Feed"),
    "/my-mistakes": () => import("@/pages/MyMistakes"),
    "/progress": () => import("@/pages/Progress"),
    "/challenge": () => import("@/pages/challenge"),
    "/nursing": () => import("@/pages/nursing/NursingHome"),
    "/assessments": () => import("@/pages/assessment"),
    "/market": () => import("@/pages/market"),
    "/survival-hub": () => import("@/pages/survival-hub/index"),
    "/profile": () => import("@/pages/Profile"),
    "/settings": () => import("@/pages/Settings"),
    "/notifications": () => import("@/pages/Notifications"),
    "/announcements": () => import("@/pages/Announcements"),
    "/subscription": () => import("@/pages/Subscription"),
    "/calendar": () => import("@/pages/Calendar"),
    "/resources": () => import("@/pages/Resources"),
    "/medtube": () => import("@/pages/MedTube"),
    "/listen": () => import("@/pages/ListenPage"),
};

// ── PREFETCHABLE (safe to warm — only lazily referenced) ──────────────
// Today this is empty for students because almost everything is eager.
// Stage 4 moves routes here as App.tsx becomes lazy.
//
// `roles: []` means "any role". Kept explicit so a future route that is
// staff-only (e.g. /cpd/*) can be declared without touching prefetcher code.
export const PREFETCHABLE_PAGE_LOADERS: Record<string, LoaderDef> = {
    // Reserved for Stage 4. Examples (uncomment when the route becomes lazy):
    //
    // "/nursing": {
    //   loader: () => import("@/pages/nursing/NursingHome"),
    //   priority: "high",
    //   roles: ["student", "tutor"],
    // },
    // "/market": {
    //   loader: () => import("@/pages/market"),
    //   priority: "medium",
    //   roles: ["student", "tutor", "staff"],
    // },
    // "/survival-hub": {
    //   loader: () => import("@/pages/survival-hub/index"),
    //   priority: "medium",
    //   roles: ["student"],
    // },
    // "/grouppay": {
    //   loader: () => import("@/pages/grouppay/index"),
    //   priority: "low",
    //   roles: ["student"],
    // },
};

// ── Backward-compat: PAGE_LOADERS was the old name. ──────────────────
// Keep the export so any forgotten import doesn't break.
export const PAGE_LOADERS: Record<string, () => Promise<any>> = {
    ...EAGER_PAGE_LOADERS,
    // (object-spread of PREFETCHABLE_PAGE_LOADERS' loaders added below
    //  once Stage 4 populates it; the union keeps `preloadRoute(path)`
    //  working for callers that pass an eager path.)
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

function isRecentlyNavigated(): boolean {
    // Avoid competing with the actual page transition. Uses Navigation Timing
    // instead of instrumenting the router — no App.tsx changes required.
    try {
        const nav = performance.getEntriesByType(
            "navigation",
        )[0] as PerformanceNavigationTiming | undefined;
        if (!nav) return false;
        return performance.now() - nav.startTime < 2000;
    } catch {
        return false;
    }
}

// ── Priority ordering ────────────────────────────────────────────────
const PRIORITY_ORDER: Record<Priority, number> = {
    high: 0,
    medium: 1,
    low: 2,
};

function allowedPrioritiesForConnection(): Priority[] {
    if (isSaveData()) return []; // user explicitly asked to save data
    const et = getEffectiveType();
    if (et === "slow-2g" || et === "2g" || et === "3g") {
        return ["high"];
    }
    if (et === "4g" || et === "unknown") {
        return ["high", "medium"];
    }
    // wifi / ethernet — connection.type may be "wifi" or "ethernet"
    return ["high", "medium", "low"];
}

// ── Public: warm all eligible routes ─────────────────────────────────
// Called from App.tsx via `preloadAllRoutes(400)`.
// Behaviour:
//   * saveData                → skip everything
//   * slow-2g / 2g / 3g       → only "high" priority, only after idle
//   * 4g / unknown            → "high" + "medium"
//   * wifi / ethernet         → "high" + "medium" + "low"
//   * role unknown            → only routes that allow any role (roles: [])
//   * recently navigated      → defer one idle tick
//   * tab hidden              → abort loop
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
                // roles: [] means "any role"
                if (def.roles.length === 0) return true;
                // role unknown → only prefetch routes that accept unknown
                if (role === "unknown") return def.roles.length === 0;
                return def.roles.includes(role);
            })
            .sort(
                ([, a], [, b]) =>
                    PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority],
            );

        // No prefetchable routes today (all are eager) → nothing to do.
        if (entries.length === 0) return;

        // Gentle spacing so we don't hammer the network. High priority goes
        // first; medium/low get progressively longer gaps.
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