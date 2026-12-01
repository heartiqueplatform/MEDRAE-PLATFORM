// src/workbench/pages/Reports.tsx
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db } from "../db/schema";
import {
    importWorkbenchJson, pickJsonFile, type ImportSummary,
} from "../exports/jsonImport";
import {
    tasksToCsv, shiftsToCsv, financeToCsv, clinicalLogToCsv, eventsToCsv,
    downloadTextFile,
} from "../exports/csv";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
    FileText, Download, Upload, FileJson, FileSpreadsheet, Loader2,
    CheckCircle2, XCircle, User, Award, Briefcase, Clock,
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

type RangeKey = "this-month" | "last-month" | "this-year" | "all" | "custom";

function rangeToMs(key: RangeKey, fromStr: string, toStr: string): { from: number; to: number } {
    const now = new Date();
    if (key === "this-month") {
        return {
            from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
            to: new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime(),
        };
    }
    if (key === "last-month") {
        return {
            from: new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(),
            to: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
        };
    }
    if (key === "this-year") {
        return {
            from: new Date(now.getFullYear(), 0, 1).getTime(),
            to: new Date(now.getFullYear() + 1, 0, 1).getTime(),
        };
    }
    if (key === "custom" && fromStr && toStr) {
        return {
            from: new Date(`${fromStr}T00:00:00`).getTime(),
            to: new Date(`${toStr}T23:59:59`).getTime(),
        };
    }
    return { from: 0, to: Date.now() + 86400000 };
}

const todayInput = () => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export default function ReportsPage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const uid = user?.id ?? "";

    const [range, setRange] = useState<RangeKey>("this-month");
    const [fromStr, setFromStr] = useState(todayInput());
    const [toStr, setToStr] = useState(todayInput());
    const [busy, setBusy] = useState<string | null>(null);
    const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
    const [importOpen, setImportOpen] = useState(false);

    const { from, to } = useMemo(
        () => rangeToMs(range, fromStr, toStr),
        [range, fromStr, toStr],
    );

    // ── Load data in range ───────────────────────────────────
    const data = useLiveQuery(
        async () => {
            if (!uid) return null;
            const [tasks, shifts, placements, clinicalLogs, goals, notes, events, finance, documents] = await Promise.all([
                db.tasks.where("user_id").equals(uid).filter((t) => !t.deleted_at).toArray(),
                db.shifts.where("user_id").equals(uid).filter((s) => !s.deleted_at && s.start_at >= from && s.start_at < to).toArray(),
                db.placements.where("user_id").equals(uid).filter((p) => !p.deleted_at).toArray(),
                db.clinical_logs.where("user_id").equals(uid).filter((l) => !l.deleted_at && l.activity_date >= from && l.activity_date < to).toArray(),
                db.goals.where("user_id").equals(uid).filter((g) => !g.deleted_at).toArray(),
                db.notes.where("user_id").equals(uid).filter((n) => !n.deleted_at && n.updated_at >= from && n.updated_at < to).toArray(),
                db.events.where("user_id").equals(uid).filter((e) => !e.deleted_at && e.start_at >= from && e.start_at < to).toArray(),
                db.finance.where("user_id").equals(uid).filter((f) => !f.deleted_at && f.entry_date >= from && f.entry_date < to).toArray(),
                db.documents.where("user_id").equals(uid).filter((d) => !d.deleted_at).toArray(),
            ]);
            return { tasks, shifts, placements, clinicalLogs, goals, notes, events, finance, documents };
        },
        [uid, from, to],
    );

    // ── derived stats ────────────────────────────────────────
    const stats = useMemo(() => {
        if (!data) return null;
        const tasksDone = data.tasks.filter((t) => t.status === "completed").length;
        const taskTotal = data.tasks.length;
        const totalHours = data.shifts.reduce((s, x) => s + x.total_hours, 0);
        const nights = data.shifts.filter((s) => s.is_night).length;
        const overtime = data.shifts.reduce((s, x) => s + x.overtime_hours, 0);
        const clinicalCount = data.clinicalLogs.length;
        const goalsActive = data.goals.filter((g) => g.status === "active").length;
        const goalsDone = data.goals.filter((g) => g.status === "completed").length;
        const income = data.finance.filter((f) => f.kind === "income").reduce((s, x) => s + x.amount, 0);
        const expense = data.finance.filter((f) => f.kind === "expense").reduce((s, x) => s + x.amount, 0);
        return { tasksDone, taskTotal, totalHours, nights, overtime, clinicalCount, goalsActive, goalsDone, income, expense };
    }, [data]);

    const rangeLabel = useMemo(() => {
        if (range === "all") return "All time";
        if (range === "custom") return `${fromStr} → ${toStr}`;
        const f = new Date(from);
        if (range === "this-year") return `Year ${f.getFullYear()}`;
        return f.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    }, [range, from, fromStr, toStr]);

    // ── PDF builders ─────────────────────────────────────────
    async function generatePortfolioPdf() {
        if (!data) return;
        setBusy("portfolio");
        try {
            const { buildPdf, downloadPdf, fmtDate, fmtHours } = await import("../exports/pdf");
            const name =
                (user as any)?.user_metadata?.name ||
                (user as any)?.email?.split("@")[0] ||
                "Medrae user";

            const sections: any[] = [];

            // Profile
            sections.push({ kind: "heading", text: "Professional profile" });
            sections.push({
                kind: "keyvalue",
                pairs: [
                    ["Name", name],
                    ["Role", (user as any)?.user_metadata?.role ?? "Nurse"],
                    ["Generated", new Date().toLocaleDateString()],
                ],
            });

            // Placements
            if (data.placements.length > 0) {
                sections.push({ kind: "heading", text: "Clinical placements" });
                sections.push({
                    kind: "table",
                    head: ["Institution", "Department", "Dates", "Hours", "Status"],
                    rows: data.placements.map((p) => [
                        p.facility || p.institution,
                        p.department,
                        `${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}`,
                        `${p.completed_hours.toFixed(0)} / ${p.required_hours.toFixed(0)}`,
                        p.status,
                    ]),
                });
            }

            // Clinical logbook
            if (data.clinicalLogs.length > 0) {
                sections.push({ kind: "heading", text: "Clinical experience log" });
                sections.push({
                    kind: "table",
                    head: ["Date", "Activity", "Competency", "Level", "Verification"],
                    rows: data.clinicalLogs.map((l) => [
                        fmtDate(l.activity_date),
                        l.title,
                        l.competency || l.category,
                        l.experience_level,
                        l.verification.replace("_", " "),
                    ]),
                });
            }

            // Shifts
            if (data.shifts.length > 0) {
                sections.push({ kind: "heading", text: "Work experience" });
                sections.push({
                    kind: "table",
                    head: ["Date", "Facility", "Department", "Type", "Hours"],
                    rows: data.shifts.map((s) => [
                        fmtDate(s.shift_date),
                        s.facility || "—",
                        s.department || "—",
                        s.shift_type,
                        fmtHours(s.total_hours),
                    ]),
                });
            }

            // Goals
            if (data.goals.length > 0) {
                sections.push({ kind: "heading", text: "Professional development" });
                sections.push({
                    kind: "table",
                    head: ["Goal", "Category", "Progress", "Status"],
                    rows: data.goals.map((g) => [g.title, g.category, `${g.progress}%`, g.status]),
                });
            }

            const pdf = buildPdf({
                title: "Professional Portfolio",
                subtitle: `Date range: ${rangeLabel}`,
                userName: name,
                userTitle: "Nursing professional",
                sections,
            });

            downloadPdf(pdf, `medrae-portfolio-${Date.now()}.pdf`);
            toast({ title: "Portfolio PDF ready" });
        } finally {
            setBusy(null);
        }
    }

    async function generateShiftReportPdf() {
        if (!data) return;
        setBusy("shifts");
        try {
            const { buildPdf, downloadPdf, fmtDate, fmtHours } = await import("../exports/pdf");
            const name =
                (user as any)?.user_metadata?.name ||
                (user as any)?.email?.split("@")[0] ||
                "Medrae user";
            const pdf = buildPdf({
                title: "Shift report",
                subtitle: `${rangeLabel} · Not an official payroll record`,
                userName: name,
                sections: [
                    {
                        kind: "keyvalue",
                        pairs: [
                            ["Total hours", fmtHours(stats?.totalHours ?? 0)],
                            ["Night shifts", String(stats?.nights ?? 0)],
                            ["Overtime hours", fmtHours(stats?.overtime ?? 0)],
                        ],
                    },
                    {
                        kind: "table",
                        caption: "Shift history",
                        head: ["Date", "Facility", "Department", "Type", "Start", "End", "Hours", "Night"],
                        rows: data.shifts
                            .sort((a, b) => a.shift_date - b.shift_date)
                            .map((s) => [
                                fmtDate(s.shift_date),
                                s.facility,
                                s.department,
                                s.shift_type,
                                new Date(s.start_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
                                new Date(s.end_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
                                fmtHours(s.total_hours),
                                s.is_night ? "Yes" : "—",
                            ]),
                    },
                ],
            });
            downloadPdf(pdf, `medrae-shift-report-${Date.now()}.pdf`);
            toast({ title: "Shift report ready" });
        } finally {
            setBusy(null);
        }
    }

    async function generateClinicalReportPdf() {
        if (!data) return;
        setBusy("clinical");
        try {
            const { buildPdf, downloadPdf, fmtDate } = await import("../exports/pdf");
            const name =
                (user as any)?.user_metadata?.name ||
                (user as any)?.email?.split("@")[0] ||
                "Medrae user";
            const pdf = buildPdf({
                title: "Clinical activity report",
                subtitle: rangeLabel,
                userName: name,
                sections: [
                    { kind: "heading", text: "Summary" },
                    {
                        kind: "keyvalue",
                        pairs: [
                            ["Activities recorded", String(data.clinicalLogs.length)],
                            ["Independent", String(data.clinicalLogs.filter((l) => l.experience_level === "independent").length)],
                            ["Supervised", String(data.clinicalLogs.filter((l) => l.experience_level === "supervised").length)],
                        ],
                    },
                    {
                        kind: "heading",
                        text: "Detailed log",
                    },
                    {
                        kind: "table",
                        head: ["Date", "Activity", "Level", "Verification", "Reflection"],
                        rows: data.clinicalLogs.map((l) => [
                            fmtDate(l.activity_date),
                            l.title,
                            l.experience_level,
                            l.verification.replace("_", " "),
                            l.reflection || "—",
                        ]),
                    },
                ],
            });
            downloadPdf(pdf, `medrae-clinical-${Date.now()}.pdf`);
            toast({ title: "Clinical report ready" });
        } finally {
            setBusy(null);
        }
    }

    // ── CSV exports ──────────────────────────────────────────
    function exportTasksCsv() {
        if (!data) return;
        downloadTextFile(tasksToCsv(data.tasks), `workbench-tasks-${Date.now()}.csv`);
        toast({ title: "Tasks CSV exported" });
    }
    function exportShiftsCsv() {
        if (!data) return;
        downloadTextFile(shiftsToCsv(data.shifts), `workbench-shifts-${Date.now()}.csv`);
        toast({ title: "Shifts CSV exported" });
    }
    function exportFinanceCsv() {
        if (!data) return;
        downloadTextFile(financeToCsv(data.finance), `workbench-finance-${Date.now()}.csv`);
        toast({ title: "Finance CSV exported" });
    }
    function exportClinicalCsv() {
        if (!data) return;
        downloadTextFile(clinicalLogToCsv(data.clinicalLogs), `workbench-clinical-${Date.now()}.csv`);
        toast({ title: "Clinical CSV exported" });
    }
    function exportEventsCsv() {
        if (!data) return;
        downloadTextFile(eventsToCsv(data.events), `workbench-events-${Date.now()}.csv`);
        toast({ title: "Events CSV exported" });
    }

    // ── JSON import ──────────────────────────────────────────
    async function handleImportClick() {
        const file = await pickJsonFile();
        if (!file) return;
        if (!uid) return;
        setBusy("import");
        try {
            const summary = await importWorkbenchJson(file, uid, { mode: "skip-dupes" });
            setImportSummary(summary);
            setImportOpen(true);
        } catch (err: any) {
            toast({
                title: "Import failed",
                description: err?.message ?? "Unknown error",
                variant: "destructive",
            });
        } finally {
            setBusy(null);
        }
    }

    if (!data || !stats) {
        return (
            <div className="flex items-center justify-center py-16">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-lg font-semibold tracking-tight">Reports & exports</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                    All exports run on this device. No upload to any server.
                </p>
            </div>

            {/* Date range */}
            <Card className="rounded-2xl">
                <CardContent className="p-3 space-y-2">
                    <Label className="text-xs">Report period</Label>
                    <Select value={range} onValueChange={(v) => setRange(v as RangeKey)}>
                        <SelectTrigger className="h-10 rounded-xl">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="this-month">This month</SelectItem>
                            <SelectItem value="last-month">Last month</SelectItem>
                            <SelectItem value="this-year">This year</SelectItem>
                            <SelectItem value="all">All time</SelectItem>
                            <SelectItem value="custom">Custom range</SelectItem>
                        </SelectContent>
                    </Select>
                    {range === "custom" && (
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <Label className="text-[10px]">From</Label>
                                <Input
                                    type="date"
                                    value={fromStr}
                                    onChange={(e) => setFromStr(e.target.value)}
                                    className="h-9 rounded-lg text-xs"
                                />
                            </div>
                            <div>
                                <Label className="text-[10px]">To</Label>
                                <Input
                                    type="date"
                                    value={toStr}
                                    onChange={(e) => setToStr(e.target.value)}
                                    className="h-9 rounded-lg text-xs"
                                />
                            </div>
                        </div>
                    )}
                    <p className="text-[10px] text-muted-foreground">
                        Showing: <strong>{rangeLabel}</strong>
                    </p>
                </CardContent>
            </Card>

            {/* Summary stats */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm">This period</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                    <div>
                        <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Tasks</p>
                        <p className="text-lg font-semibold tabular-nums">
                            {stats.tasksDone}/{stats.taskTotal}
                        </p>
                    </div>
                    <div>
                        <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Shifts</p>
                        <p className="text-lg font-semibold tabular-nums">
                            {data.shifts.length} · {stats.totalHours.toFixed(0)}h
                        </p>
                    </div>
                    <div>
                        <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Clinical</p>
                        <p className="text-lg font-semibold tabular-nums">
                            {stats.clinicalCount}
                        </p>
                    </div>
                    <div>
                        <p className="text-[10px] uppercase text-muted-foreground tracking-wide">Balance</p>
                        <p className={`text-lg font-semibold tabular-nums ${stats.income - stats.expense >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600"}`}>
                            {(stats.income - stats.expense).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </p>
                    </div>
                </CardContent>
            </Card>

            {/* PDF exports */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" /> PDF reports
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                    <Button
                        onClick={generatePortfolioPdf}
                        disabled={!!busy}
                        className="w-full h-11 rounded-xl justify-start"
                    >
                        {busy === "portfolio" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <User className="h-4 w-4 mr-2" />}
                        Professional portfolio
                        <span className="ml-auto text-[10px] opacity-70">All modules</span>
                    </Button>
                    <Button
                        onClick={generateShiftReportPdf}
                        disabled={!!busy || data.shifts.length === 0}
                        variant="outline"
                        className="w-full h-11 rounded-xl justify-start"
                    >
                        {busy === "shifts" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Clock className="h-4 w-4 mr-2" />}
                        Shift & hours report
                        <span className="ml-auto text-[10px] opacity-70">{data.shifts.length}</span>
                    </Button>
                    <Button
                        onClick={generateClinicalReportPdf}
                        disabled={!!busy || data.clinicalLogs.length === 0}
                        variant="outline"
                        className="w-full h-11 rounded-xl justify-start"
                    >
                        {busy === "clinical" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Award className="h-4 w-4 mr-2" />}
                        Clinical activity report
                        <span className="ml-auto text-[10px] opacity-70">{data.clinicalLogs.length}</span>
                    </Button>
                </CardContent>
            </Card>

            {/* CSV */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 text-primary" /> CSV data
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2">
                    <Button
                        onClick={exportTasksCsv}
                        disabled={data.tasks.length === 0}
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl text-xs justify-between"
                    >
                        Tasks <span className="opacity-60">{data.tasks.length}</span>
                    </Button>
                    <Button
                        onClick={exportShiftsCsv}
                        disabled={data.shifts.length === 0}
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl text-xs justify-between"
                    >
                        Shifts <span className="opacity-60">{data.shifts.length}</span>
                    </Button>
                    <Button
                        onClick={exportClinicalCsv}
                        disabled={data.clinicalLogs.length === 0}
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl text-xs justify-between"
                    >
                        Clinical <span className="opacity-60">{data.clinicalLogs.length}</span>
                    </Button>
                    <Button
                        onClick={exportFinanceCsv}
                        disabled={data.finance.length === 0}
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl text-xs justify-between"
                    >
                        Finance <span className="opacity-60">{data.finance.length}</span>
                    </Button>
                    <Button
                        onClick={exportEventsCsv}
                        disabled={data.events.length === 0}
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-xl text-xs justify-between col-span-2"
                    >
                        Calendar events <span className="opacity-60">{data.events.length}</span>
                    </Button>
                </CardContent>
            </Card>

            {/* Import */}
            <Card className="rounded-2xl">
                <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                        <FileJson className="h-4 w-4 text-primary" /> Import backup
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                    <Button
                        onClick={handleImportClick}
                        disabled={!!busy}
                        variant="outline"
                        className="w-full h-11 rounded-xl"
                    >
                        {busy === "import" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                        Import a JSON backup
                    </Button>
                    <p className="text-[10px] text-muted-foreground leading-relaxed">
                        Existing records are kept. Duplicates with the same ID are skipped by default.
                        All imported records are validated before they're saved.
                    </p>
                </CardContent>
            </Card>

            {/* Import summary */}
            <Dialog open={importOpen} onOpenChange={setImportOpen}>
                <DialogContent className="rounded-2xl max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="text-base">Import summary</DialogTitle>
                    </DialogHeader>
                    {importSummary && (
                        <div className="space-y-2 text-sm">
                            <div className="flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                <span>{importSummary.added} added</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Download className="h-4 w-4 text-muted-foreground" />
                                <span>{importSummary.skipped} skipped (already present)</span>
                            </div>
                            {importSummary.errors.length > 0 && (
                                <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-2">
                                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                                        <XCircle className="h-3.5 w-3.5" />
                                        {importSummary.errors.length} skipped with errors
                                    </p>
                                    <ul className="mt-1 space-y-0.5 max-h-32 overflow-y-auto text-[10px] text-muted-foreground">
                                        {importSummary.errors.slice(0, 10).map((e, i) => (
                                            <li key={i}>
                                                <strong>{e.entity}</strong>
                                                {e.index !== undefined && `[${e.index}]`}: {e.reason}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <p className="text-[10px] text-muted-foreground pt-1">
                                Imported records will sync to cloud on your next backup (premium only).
                            </p>
                        </div>
                    )}
                    <DialogFooter>
                        <Button
                            onClick={() => setImportOpen(false)}
                            className="w-full rounded-xl h-10"
                        >
                            Done
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}