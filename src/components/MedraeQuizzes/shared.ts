export type CategoryType =
    | "all" | "saved" | "paper1" | "paper2" | "practice"
    | "medical" | "fun" | "nclex" | "help";

export const ACCENT_GRADIENTS: Record<string, string> = {
    blue: "from-blue-500 to-blue-700",
    emerald: "from-emerald-500 to-emerald-700",
    rose: "from-rose-500 to-rose-700",
    amber: "from-amber-500 to-amber-700",
    purple: "from-purple-500 to-purple-700",
    gray: "from-gray-600 to-gray-800",
    slate: "from-slate-500 to-slate-700",
    indigo: "from-indigo-500 to-indigo-700",
    teal: "from-teal-500 to-teal-700",
    cyan: "from-cyan-500 to-cyan-700",
    sky: "from-sky-400 to-cyan-600",
    yellow: "from-yellow-400 to-amber-600",
};

export const getAccentGradient = (accent?: string | null) =>
    ACCENT_GRADIENTS[(accent ?? "blue").toLowerCase()] ?? ACCENT_GRADIENTS.blue;

export const getLevelVariant = (level: string) => {
    switch ((level ?? "").toLowerCase()) {
        case "beginner": return "default";
        case "intermediate": return "secondary";
        case "advanced": return "destructive";
        case "foundation": return "outline";
        default: return "outline";
    }
};

export const getQuizTypeColor = (type: string) => {
    switch (type?.toLowerCase()) {
        case "mcq": return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300";
        case "short": return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
        case "assignment": return "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300";
        case "riddle": return "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300";
        case "guide": return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300";
        default: return "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
    }
};

export const getRoleLabel = (role?: string | null) => {
    switch ((role ?? "").toLowerCase()) {
        case "tutor": return "Tutor";
        case "staff": return "Staff";
        default: return "Student";
    }
};

// ── started-units: module-level cache + localStorage ──
// Reading localStorage on every card render is expensive on low-end phones.
// Cache the parsed Set once; update both the Set and localStorage on write.

let startedUnitsCache: Set<string> | null = null;

function loadStartedUnits(): Set<string> {
    if (startedUnitsCache) return startedUnitsCache;
    try {
        const raw = typeof localStorage !== "undefined"
            ? localStorage.getItem("startedUnits")
            : null;
        const arr = raw ? JSON.parse(raw) : [];
        startedUnitsCache = new Set(Array.isArray(arr) ? arr : []);
    } catch {
        startedUnitsCache = new Set();
    }
    return startedUnitsCache;
}

export const hasStartedQuiz = (unitCode: string): boolean => {
    if (!unitCode) return false;
    return loadStartedUnits().has(unitCode);
};

export const markUnitStarted = (unitCode: string): void => {
    if (!unitCode) return;
    const set = loadStartedUnits();
    if (set.has(unitCode)) return;
    set.add(unitCode);
    try {
        if (typeof localStorage !== "undefined") {
            localStorage.setItem("startedUnits", JSON.stringify(Array.from(set)));
        }
    } catch {
        /* quota / private mode — in-memory cache still reflects the mark */
    }
};