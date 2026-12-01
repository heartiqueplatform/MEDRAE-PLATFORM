// src/workbench/settings/SettingsPanel.tsx
// Themed panel for user-facing customisation. Not to be confused
// with pages/Settings.tsx which handles storage + backup + exports.
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    User, ListChecks, LayoutDashboard, Settings2, Plus, X, ChevronUp, ChevronDown, Eye, EyeOff,
} from "lucide-react";
import { useSettings } from "./useSettings";
import {
    MODULE_IDS, MODULE_LABELS, PROFILE_PRESETS,
    type ModuleId, type WorkspaceProfile, type DashboardWidgetId,
} from "./defaults";
import { useToast } from "@/components/ui/use-toast";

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
            <Label className="text-xs">{label}</Label>
            <div className="mt-1 flex flex-wrap gap-1.5">
                {items.map((it, i) => (
                    <Badge
                        key={`${it}-${i}`}
                        variant="secondary"
                        className="text-[11px] gap-1 pr-1"
                    >
                        {it}
                        <button
                            onClick={() => remove(i)}
                            className="rounded-full hover:bg-muted-foreground/20 p-0.5"
                            aria-label={`Remove ${it}`}
                        >
                            <X className="h-2.5 w-2.5" />
                        </button>
                    </Badge>
                ))}
                {items.length === 0 && (
                    <span className="text-[11px] text-muted-foreground">None yet</span>
                )}
            </div>
            <div className="mt-1.5 flex gap-1.5">
                <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); add(); }
                    }}
                    placeholder={placeholder}
                    className="h-8 text-xs rounded-lg"
                />
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2 rounded-lg shrink-0"
                    onClick={add}
                >
                    <Plus className="h-3 w-3" />
                </Button>
            </div>
        </div>
    );
}

export function SettingsPanel() {
    const { data, update } = useSettings();
    const { toast } = useToast();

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
        toast({
            title: `Switched to ${preset.label}`,
            description: "Modules updated. You can change them individually below.",
        });
    }

    // ── module toggles ────────────────────────────────────────
    async function toggleModule(id: ModuleId) {
        const has = data.enabled_modules.includes(id);
        const next = has
            ? data.enabled_modules.filter((m) => m !== id)
            : [...data.enabled_modules, id];
        // Reports is always kept enabled — it's the export hub
        await update({ enabled_modules: next, profile: "custom" });
    }

    // ── widget reorder ────────────────────────────────────────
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
        <div className="space-y-4">
            {/* ── Workspace profile ─────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <User className="h-4 w-4 text-primary" /> Workspace profile
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                        Pick a starting point. You can still toggle anything below.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        {(Object.keys(PROFILE_PRESETS) as Array<keyof typeof PROFILE_PRESETS>).map((k) => {
                            const active = data.profile === k;
                            return (
                                <button
                                    key={k}
                                    onClick={() => setProfile(k)}
                                    className={`text-left rounded-xl border p-2.5 transition-colors ${active
                                        ? "border-primary bg-primary/5"
                                        : "border-border hover:bg-muted/50"
                                        }`}
                                >
                                    <p className="text-xs font-semibold">{PROFILE_PRESETS[k].label}</p>
                                    <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">
                                        {PROFILE_PRESETS[k].description}
                                    </p>
                                </button>
                            );
                        })}
                        <button
                            onClick={() => setProfile("custom")}
                            className={`text-left rounded-xl border p-2.5 transition-colors col-span-2 ${data.profile === "custom"
                                ? "border-primary bg-primary/5"
                                : "border-border hover:bg-muted/50"
                                }`}
                        >
                            <p className="text-xs font-semibold">Custom workspace</p>
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                                All modules on. Tune everything manually.
                            </p>
                        </button>
                    </div>
                </CardContent>
            </Card>

            {/* ── Modules ───────────────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <ListChecks className="h-4 w-4 text-primary" /> Modules
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5">
                    {MODULE_IDS.map((id) => {
                        const on = data.enabled_modules.includes(id);
                        const fixed = id === "reports";
                        return (
                            <div
                                key={id}
                                className="flex items-center justify-between py-1.5 border-b border-border/40 last:border-0"
                            >
                                <span className="text-sm">{MODULE_LABELS[id]}</span>
                                {fixed ? (
                                    <Badge variant="secondary" className="text-[10px]">
                                        Always on
                                    </Badge>
                                ) : (
                                    <button
                                        onClick={() => toggleModule(id)}
                                        className={`h-5 w-9 rounded-full transition-colors relative ${on ? "bg-primary" : "bg-muted"
                                            }`}
                                        aria-label={on ? `Disable ${MODULE_LABELS[id]}` : `Enable ${MODULE_LABELS[id]}`}
                                    >
                                        <span
                                            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : "translate-x-0.5"
                                                }`}
                                        />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </CardContent>
            </Card>

            {/* ── Dashboard widgets ────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <LayoutDashboard className="h-4 w-4 text-primary" /> Dashboard widgets
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                    {sortedWidgets.map((w, i) => (
                        <div
                            key={w.id}
                            className="flex items-center gap-1 py-1.5 border-b border-border/40 last:border-0"
                        >
                            <button
                                onClick={() => toggleWidgetVisible(w.id)}
                                className="p-1 rounded hover:bg-muted"
                                aria-label={w.hidden ? "Show" : "Hide"}
                            >
                                {w.hidden
                                    ? <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                                    : <Eye className="h-3.5 w-3.5 text-primary" />}
                            </button>
                            <span className={`flex-1 text-sm ${w.hidden ? "text-muted-foreground line-through" : ""}`}>
                                {WIDGET_LABELS[w.id]}
                            </span>
                            <button
                                onClick={() => moveWidget(w.id, -1)}
                                disabled={i === 0}
                                className="p-1 rounded hover:bg-muted disabled:opacity-30"
                                aria-label="Move up"
                            >
                                <ChevronUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                                onClick={() => moveWidget(w.id, 1)}
                                disabled={i === sortedWidgets.length - 1}
                                className="p-1 rounded hover:bg-muted disabled:opacity-30"
                                aria-label="Move down"
                            >
                                <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    ))}
                </CardContent>
            </Card>

            {/* ── Custom lists ──────────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <Settings2 className="h-4 w-4 text-primary" /> Custom lists
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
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
                </CardContent>
            </Card>

            {/* ── Preferences ───────────────────────────────────── */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Preferences</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    <div>
                        <Label className="text-xs">First day of week</Label>
                        <Select
                            value={String(data.first_day_of_week)}
                            onValueChange={(v) =>
                                update({ first_day_of_week: Number(v) as 0 | 1 })
                            }
                        >
                            <SelectTrigger className="mt-1 h-10 rounded-xl">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="0">Sunday</SelectItem>
                                <SelectItem value="1">Monday</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div>
                        <Label className="text-xs">Currency</Label>
                        <Select
                            value={data.currency}
                            onValueChange={(v) => update({ currency: v })}
                        >
                            <SelectTrigger className="mt-1 h-10 rounded-xl">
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
                        <Label className="text-xs">Date format</Label>
                        <Select
                            value={data.date_format}
                            onValueChange={(v) => update({ date_format: v as any })}
                        >
                            <SelectTrigger className="mt-1 h-10 rounded-xl">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                                <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                                <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}