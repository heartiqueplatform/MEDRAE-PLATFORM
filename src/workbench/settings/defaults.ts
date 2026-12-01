// src/workbench/settings/defaults.ts
export type WorkspaceProfile = "student" | "nurse" | "new_grad" | "custom";

export const MODULE_IDS = [
    "tasks", "calendar", "shifts", "placements", "clinical-log",
    "notes", "goals", "documents", "finance", "reports",
] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

export const MODULE_LABELS: Record<ModuleId, string> = {
    tasks: "Tasks",
    calendar: "Calendar",
    shifts: "Shifts",
    placements: "Placements",
    "clinical-log": "Clinical logbook",
    notes: "Notes",
    goals: "Goals",
    documents: "Documents",
    finance: "Finance",
    reports: "Reports",
};

export const DEFAULT_TASK_CATEGORIES = [
    "Clinical", "Academic", "Professional", "Personal", "Career",
    "Administrative", "Financial",
];

export const DEFAULT_EVENT_CATEGORIES = [
    "placement", "shift", "exam", "assignment", "cpd",
    "interview", "appointment", "training", "leave", "other",
];

export const DEFAULT_SHIFT_TYPES = [
    "day", "morning", "evening", "night", "double", "on_call", "custom",
];

export const DEFAULT_DEPARTMENTS = [
    "Medical", "Surgical", "Maternity", "Paediatrics", "Theatre", "ICU",
    "Emergency", "Renal", "Psychiatry", "Community health", "Other",
];

export const DEFAULT_COMPETENCY_CATEGORIES = [
    "Patient assessment", "Medication administration", "Wound care",
    "Infection prevention", "Maternal care", "Newborn care",
    "Emergency care", "Documentation", "Patient education",
    "Clinical procedures", "Other",
];

export const DEFAULT_NOTE_FOLDERS = [
    "Clinical learning", "Academic", "Career", "Personal",
    "Professional", "Ideas",
];

export const DEFAULT_GOAL_CATEGORIES = [
    "Clinical", "Academic", "Career", "Personal", "Financial", "Professional",
];

export const DEFAULT_FINANCE_INCOME = [
    "Basic salary", "Allowances", "Overtime", "Night shift earnings",
    "Extra shifts", "Other income",
];

export const DEFAULT_FINANCE_EXPENSE = [
    "Transport", "Food", "Professional", "Education", "Rent", "Other expense",
];

export type DashboardWidgetId =
    | "greeting" | "overdue" | "tasks" | "shifts" | "events"
    | "goals" | "notes" | "shortcuts";

export const DEFAULT_DASHBOARD_WIDGETS: {
    id: DashboardWidgetId;
    order: number;
    hidden: boolean;
}[] = [
        { id: "greeting", order: 0, hidden: false },
        { id: "overdue", order: 1, hidden: false },
        { id: "tasks", order: 2, hidden: false },
        { id: "shifts", order: 3, hidden: false },
        { id: "events", order: 4, hidden: false },
        { id: "goals", order: 5, hidden: false },
        { id: "notes", order: 6, hidden: false },
        { id: "shortcuts", order: 7, hidden: false },
    ];

export const PROFILE_PRESETS: Record<
    Exclude<WorkspaceProfile, "custom">,
    { modules: ModuleId[]; label: string; description: string }
> = {
    student: {
        label: "Nursing student",
        description: "Focus on placements, clinical logbook, and study planning.",
        modules: ["tasks", "calendar", "placements", "clinical-log", "notes", "goals", "reports", "documents"],
    },
    nurse: {
        label: "Practising nurse",
        description: "Focus on shifts, earnings, leave, documents and reports.",
        modules: ["tasks", "calendar", "shifts", "notes", "goals", "documents", "finance", "reports"],
    },
    new_grad: {
        label: "New graduate",
        description: "A balanced set: shifts, clinical logbook, goals and job prep.",
        modules: ["tasks", "calendar", "shifts", "clinical-log", "notes", "goals", "documents", "reports"],
    },
};

export type WorkbenchSettingsData = {
    profile: WorkspaceProfile;
    enabled_modules: ModuleId[];
    dashboard_widgets: { id: DashboardWidgetId; order: number; hidden: boolean }[];
    task_categories: string[];
    event_categories: string[];
    shift_types: string[];
    placement_departments: string[];
    competency_categories: string[];
    note_folders: string[];
    goal_categories: string[];
    finance_income_categories: string[];
    finance_expense_categories: string[];
    first_day_of_week: 0 | 1;
    currency: string;
    date_format: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
};

export const DEFAULT_SETTINGS: WorkbenchSettingsData = {
    profile: "custom",
    enabled_modules: [...MODULE_IDS],
    dashboard_widgets: DEFAULT_DASHBOARD_WIDGETS,
    task_categories: DEFAULT_TASK_CATEGORIES,
    event_categories: DEFAULT_EVENT_CATEGORIES,
    shift_types: DEFAULT_SHIFT_TYPES,
    placement_departments: DEFAULT_DEPARTMENTS,
    competency_categories: DEFAULT_COMPETENCY_CATEGORIES,
    note_folders: DEFAULT_NOTE_FOLDERS,
    goal_categories: DEFAULT_GOAL_CATEGORIES,
    finance_income_categories: DEFAULT_FINANCE_INCOME,
    finance_expense_categories: DEFAULT_FINANCE_EXPENSE,
    first_day_of_week: 1,
    currency: "KES",
    date_format: "DD/MM/YYYY",
};