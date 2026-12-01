// src/workbench/settings/SettingsPanel.tsx
// Themed panel for user-facing customisation. Not to be confused
// with pages/Settings.tsx which handles storage + backup + exports.
import { useState, type ComponentType } from "react";
import { Input } from "@/components/ui/input";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    User, ListChecks, LayoutDashboard, Settings2, Plus, X,
    ChevronUp, ChevronDown, Eye, EyeOff,
} from "lucide-react";
import { useSettings } from "./useSettings";
import {
    MODULE_IDS, MODULE_LABELS, PROFILE_PRESETS,
    type ModuleId, type WorkspaceProfile, type DashboardWidgetId,
} from "./defaults";
import {
    CARD, BTN_GHOST, LABEL, INPUT,
} from "../ui/tokens";

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
    greeting: "Greeting",
    overdue: "Overdue banner",
    tasks: "Today's tasks",
    shifts: "Upcoming shifts",
    events: "Upcoming events",
    goals: "Active goals",
    notes: "Recent notes",
    shortcuts: "Module shortcuts",
};

// ── Toggle switch — the one true toggle ────────────────────
function ToggleSwitch({
    on,
    onToggle,
    label,
    disabled,
}: {
    on: boolean;
    onToggle: () => void;
    label: string;
    disabled?: boolean;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={label}
            disabled={disabled}
            onClick={onToggle}
            className={`relative h-6 w-10 rounded-full shrink-0 transition-colors duration-200 ${on ? "bg-primary" : "bg-muted-foreground/25"
                } ${disabled ? "opacity-50 pointer-events-none" : "active:scale-[0.96]"}`}
        >
            <span
                className={`absolute top-0.5 left-0 h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform duration-200 ease-out ${on ? "translate-x-[18px]" : "translate-x-0.5"
                    }`}
            />
        </button>
    );
}

// ── Section header ─────────────────────────────────────────
function SectionHeader({
    icon: Icon,
    title,
    description,
}: {
    icon: ComponentType<{ className?: string }>;
    title: string;
    description?: string;
}) {
    return (
        <div className="flex items-center gap-2.5 mb-3">
            <div className="h-7 w-7 rounded-full bg-primary/10 dark:bg-primary/15 flex items-center justify-center shrink-0">
                <Icon className="h-3.5 w-3.5 text-primary" />
            </div>
            <div className="min-w-0">
                <p className="text-sm font-semibold tracking-tight leading-none">
                    {title}
                </p>
                {description && (
                    <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                        {description}
                    </p>
                )}
            </div>
        </div>
    );
}

// ── Generic list editor ────────────────────────────────────
function ListEditor({
    label, items, onChange, placeholder,
}: {
    label: string;
    items: string[];
    onChange: (next: string[]) => void;
    placeholder?: string;
}) {
    const [draft, setDraft] = useState("");
    const add = () => {
        const v = draft.trim();
        if (!v) return;
        if (items.includes(v)) { setDraft(""); return; }
        onChange([...items, v]);
        setDraft("");
    };
    const remove = (i: number) => onChange(items.filter((_, idx) => idx !== i));

    return (
        <div>
            <p className="text-[11px] font-medium text-muted-foreground px-0.5 mb-1.5">
                {label}
            </p>
            <div className="flex flex-wrap gap-1.5">
                {items.map((it, i) => (
                    <span
                        key={`${it}-${i}`}
                        className="inline-flex items-center gap-1 rounded-full bg-muted/60 pl-2.5 pr-1 py-0.5 text-[11px] font-medium text-foreground"
                    >
                        {it}
                        <button
                            type="button"
                            onClick={() => remove(i)}
                            className="h-4 w-4 rounded-full flex items-center justify-center text-muted-foreground/70 hover:bg-muted-foreground/20 hover:text-foreground transition-colors"
                            aria-label={`Remove ${it}`}
                        >
                            <X className="h-2.5 w-2.5" />
                        </button>
                    </span>
                ))}
                {items.length === 0 && (
                    <span className="text-[11px] text-muted-foreground/70 italic">
                        None yet
                    </span>
                )}
            </div>
            <div className="mt-2 flex gap-1.5">
                <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); add(); }
                    }}
                    placeholder={placeholder}
                    className={`${INPUT} h-9 text-xs`}
                />
                <button
                    type="button"
                    onClick={add}
                    aria-label="Add"
                    className={`${BTN_GHOST} h-9 w-9 bg-muted/50 hover:bg-muted`}
                >
                    <Plus className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
}

export function SettingsPanel() {
    const { data, update } = useSettings();

    // ── workspace profile ─────────────────────────────────────
    async function setProfile(p: WorkspaceProfile) {
        if (p === "custom") {
            await update({ profile: p });
            return;
        }
        const preset = PROFILE_PRESETS[p];
        await update({
            profile: p,
            enabled_modules: preset.modules,
        });
    }

    async function toggleModule(id: ModuleId) {
        const has = data.enabled_modules.includes(id);
        const next = has
            ? data.enabled_modules.filter((m) => m !== id)
            : [...data.enabled_modules, id];
        await update({ enabled_modules: next, profile: "custom" });
    }

    function moveWidget(id: DashboardWidgetId, dir: -1 | 1) {
        const sorted = [...data.dashboard_widgets].sort((a, b) => a.order - b.order);
        const idx = sorted.findIndex((w) => w.id === id);
        const target = idx + dir;
        if (target < 0 || target >= sorted.length) return;
        const [moved] = sorted.splice(idx, 1);
        sorted.splice(target, 0, moved);
        update({
            dashboard_widgets: sorted.map((w, i) => ({ ...w, order: i })),
        });
    }

    function toggleWidgetVisible(id: DashboardWidgetId) {
        update({
            dashboard_widgets: data.dashboard_widgets.map((w) =>
                w.id === id ? { ...w, hidden: !w.hidden } : w,
            ),
        });
    }

    const sortedWidgets = [...data.dashboard_widgets].sort((a, b) => a.order - b.order);

    return (
        <div className="space-y-5">
            {/* ── Workspace profile ─────────────────────────────── */}
            <div className={`${CARD} p-4`}>
                <SectionHeader
                    icon={User}
                    title="Workspace profile"
                    description="Pick a starting point. You can still toggle anything below."
                />
                <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(PROFILE_PRESETS) as Array<keyof typeof PROFILE_PRESETS>).map((k) => {
                        const active = data.profile === k;
                        return (
                            <button
                                key={k}
                                onClick={() => setProfile(k)}
                                className={`text-left rounded-2xl p-3 transition-all active:scale-[0.98] ${active
                                    ? "bg-primary/10 dark:bg-primary/15"
                                    : "bg-muted/40 hover:bg-muted/60"
                                    }`}
                            >
                                <div className="flex items-center gap-1.5 mb-1">
                                    <span
                                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${active ? "bg-primary" : "bg-muted-foreground/40"
                                            }`}
                                    />
                                    <p className={`text-xs font-semibold ${active ? "text-primary" : "text-foreground"}`}>
                                        {PROFILE_PRESETS[k].label}
                                    </p>
                                </div>
                                <p className="text-[10px] text-muted-foreground leading-relaxed">
                                    {PROFILE_PRESETS[k].description}
                                </p>
                            </button>
                        );
                    })}
                    <button
                        onClick={() => setProfile("custom")}
                        className={`col-span-2 text-left rounded-2xl p-3 transition-all active:scale-[0.98] ${data.profile === "custom"
                            ? "bg-primary/10 dark:bg-primary/15"
                            : "bg-muted/40 hover:bg-muted/60"
                            }`}
                    >
                        <div className="flex items-center gap-1.5 mb-1">
                            <span
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${data.profile === "custom" ? "bg-primary" : "bg-muted-foreground/40"
                                    }`}
                            />
                            <p className={`text-xs font-semibold ${data.profile === "custom" ? "text-primary" : "text-foreground"}`}>
                                Custom workspace
                            </p>
                        </div>
                        <p className="text-[10px] text-muted-foreground leading-relaxed">
                            All modules on. Tune everything manually.
                        </p>
                    </button>
                </div>
            </div>

            {/* ── Modules ───────────────────────────────────────── */}
            <div className={`${CARD} p-4`}>
                <SectionHeader
                    icon={ListChecks}
                    title="Modules"
                    description="Choose what appears in your sidebar."
                />
                <div className="space-y-0.5">
                    {MODULE_IDS.map((id) => {
                        const on = data.enabled_modules.includes(id);
                        const fixed = id === "reports";
                        return (
                            <div
                                key={id}
                                className="flex items-center justify-between py-2.5 px-1"
                            >
                                <span className="text-sm">{MODULE_LABELS[id]}</span>
                                {fixed ? (
                                    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-muted/60 text-muted-foreground">
                                        Always on
                                    </span>
                                ) : (
                                    <ToggleSwitch
                                        on={on}
                                        onToggle={() => toggleModule(id)}
                                        label={on ? `Disable ${MODULE_LABELS[id]}` : `Enable ${MODULE_LABELS[id]}`}
                                    />
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* ── Dashboard widgets ────────────────────────────── */}
            <div className={`${CARD} p-4`}>
                <SectionHeader
                    icon={LayoutDashboard}
                    title="Dashboard widgets"
                    description="Reorder or hide widgets on your home screen."
                />
                <div className="space-y-0.5">
                    {sortedWidgets.map((w, i) => (
                        <div
                            key={w.id}
                            className="flex items-center gap-1.5 py-2 px-1"
                        >
                            <button
                                onClick={() => toggleWidgetVisible(w.id)}
                                className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors shrink-0"
                                aria-label={w.hidden ? "Show" : "Hide"}
                            >
                                {w.hidden
                                    ? <EyeOff className="h-3.5 w-3.5" />
                                    : <Eye className="h-3.5 w-3.5 text-primary" />}
                            </button>
                            <span
                                className={`flex-1 text-sm ${w.hidden
                                    ? "text-muted-foreground/70 line-through"
                                    : "text-foreground"
                                    }`}
                            >
                                {WIDGET_LABELS[w.id]}
                            </span>
                            <button
                                onClick={() => moveWidget(w.id, -1)}
                                disabled={i === 0}
                                className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors disabled:opacity-25 disabled:pointer-events-none shrink-0"
                                aria-label="Move up"
                            >
                                <ChevronUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                                onClick={() => moveWidget(w.id, 1)}
                                disabled={i === sortedWidgets.length - 1}
                                className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors disabled:opacity-25 disabled:pointer-events-none shrink-0"
                                aria-label="Move down"
                            >
                                <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            {/* ── Custom lists ──────────────────────────────────── */}
            <div className={`${CARD} p-4`}>
                <SectionHeader
                    icon={Settings2}
                    title="Custom lists"
                    description="Categories, types and folders used across the app."
                />
                <div className="space-y-4">
                    <ListEditor
                        label="Task categories"
                        items={data.task_categories}
                        onChange={(v) => update({ task_categories: v })}
                        placeholder="e.g. Clinical"
                    />
                    <ListEditor
                        label="Event categories"
                        items={data.event_categories}
                        onChange={(v) => update({ event_categories: v })}
                        placeholder="e.g. cpd"
                    />
                    <ListEditor
                        label="Shift types"
                        items={data.shift_types}
                        onChange={(v) => update({ shift_types: v })}
                        placeholder="e.g. night"
                    />
                    <ListEditor
                        label="Placement departments"
                        items={data.placement_departments}
                        onChange={(v) => update({ placement_departments: v })}
                        placeholder="e.g. ICU"
                    />
                    <ListEditor
                        label="Competency categories"
                        items={data.competency_categories}
                        onChange={(v) => update({ competency_categories: v })}
                        placeholder="e.g. Wound care"
                    />
                    <ListEditor
                        label="Note folders"
                        items={data.note_folders}
                        onChange={(v) => update({ note_folders: v })}
                        placeholder="e.g. Clinical learning"
                    />
                    <ListEditor
                        label="Goal categories"
                        items={data.goal_categories}
                        onChange={(v) => update({ goal_categories: v })}
                        placeholder="e.g. Career"
                    />
                    <ListEditor
                        label="Income categories"
                        items={data.finance_income_categories}
                        onChange={(v) => update({ finance_income_categories: v })}
                        placeholder="e.g. Overtime"
                    />
                    <ListEditor
                        label="Expense categories"
                        items={data.finance_expense_categories}
                        onChange={(v) => update({ finance_expense_categories: v })}
                        placeholder="e.g. Transport"
                    />
                </div>
            </div>

            {/* ── Preferences ───────────────────────────────────── */}
            <div className={`${CARD} p-4`}>
                <SectionHeader icon={Settings2} title="Preferences" />
                <div className="space-y-3">
                    <div>
                        <p className="text-[11px] font-medium text-muted-foreground px-0.5 mb-1.5">
                            First day of week
                        </p>
                        <Select
                            value={String(data.first_day_of_week)}
                            onValueChange={(v) =>
                                update({ first_day_of_week: Number(v) as 0 | 1 })
                            }
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="0">Sunday</SelectItem>
                                <SelectItem value="1">Monday</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div>
                        <p className="text-[11px] font-medium text-muted-foreground px-0.5 mb-1.5">
                            Currency
                        </p>
                        <Select
                            value={data.currency}
                            onValueChange={(v) => update({ currency: v })}
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="KES">KES (Kenyan Shilling)</SelectItem>
                                <SelectItem value="USD">USD</SelectItem>
                                <SelectItem value="EUR">EUR</SelectItem>
                                <SelectItem value="GBP">GBP</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div>
                        <p className="text-[11px] font-medium text-muted-foreground px-0.5 mb-1.5">
                            Date format
                        </p>
                        <Select
                            value={data.date_format}
                            onValueChange={(v) => update({ date_format: v as any })}
                        >
                            <SelectTrigger className={`${INPUT} w-full`}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                                <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                                <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            </div>
        </div>
    );
}