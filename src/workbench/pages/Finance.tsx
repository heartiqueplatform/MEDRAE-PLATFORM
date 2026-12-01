// src/workbench/pages/Finance.tsx
// ─────────────────────────────────────────────────────────────
// Finance — monthly income / expenses.
// Design contract: no borders, no shadcn Dialog (SheetPanel),
// tokens only, tabular-nums on all money, calm whitespace.
// ─────────────────────────────────────────────────────────────
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type FinanceEntry } from "../db/schema";
import { createRecord, updateRecord, softDeleteRecord } from "../db/repo";
import {
    Plus, Trash2, Wallet, ArrowUpRight, ArrowDownRight,
    ChevronLeft, ChevronRight,
} from "lucide-react";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "../components/EmptyState";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
    SheetPanel, SheetField, SheetGrid, SheetFooter,
} from "../components/SheetPanel";
import { useToast } from "@/components/ui/use-toast";
import {
    CARD, CARD_HERO, ROW_FLAT,
    BTN_PRIMARY, BTN_SOFT, BTN_GHOST, BTN_DANGER,
    H3, META, PILL, INPUT, TEXTAREA,
} from "../ui/tokens";

const INCOME_CATEGORIES = [
    "Basic salary", "Allowances", "Overtime", "Night shift earnings",
    "Extra shifts", "Other income",
];
const EXPENSE_CATEGORIES = [
    "Transport", "Food", "Professional", "Education", "Rent", "Other expense",
];

const dateInput = (ms: number): string => {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const fromDateInput = (v: string): number =>
    v ? new Date(`${v}T00:00:00`).getTime() : Date.now();

type FormState = {
    kind: "income" | "expense";
    category: string;
    amount: string;
    currency: string;
    entry_date: string;
    notes: string;
};

const emptyForm = (): FormState => ({
    kind: "income",
    category: "Basic salary",
    amount: "",
    currency: "KES",
    entry_date: dateInput(Date.now()),
    notes: "",
});

// ── tinted icon chip used in the hero + rows ────────────────
function IconChip({
    tone, children,
}: {
    tone: "emerald" | "rose" | "primary";
    children: React.ReactNode;
}) {
    const map = {
        emerald: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
        rose: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
        primary: "bg-primary/10 text-primary",
    } as const;
    return (
        <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${map[tone]}`}>
            {children}
        </div>
    );
}

export default function FinancePage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const uid = user?.id ?? "";
    const [params] = useSearchParams();

    const [cursor, setCursor] = useState(() => {
        const d = new Date();
        return { year: d.getFullYear(), month: d.getMonth() };
    });
    const [editorOpen, setEditorOpen] = useState(params.get("new") === "1");
    const [editing, setEditing] = useState<FinanceEntry | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm());
    const [busy, setBusy] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<FinanceEntry | null>(null);

    const monthStart = new Date(cursor.year, cursor.month, 1).getTime();
    const monthEnd = new Date(cursor.year, cursor.month + 1, 1).getTime();

    const entries = useLiveQuery(
        () =>
            uid
                ? db.finance
                    .where("user_id")
                    .equals(uid)
                    .filter(
                        (e) =>
                            !e.deleted_at &&
                            e.entry_date >= monthStart &&
                            e.entry_date < monthEnd,
                    )
                    .toArray()
                    .then((rows) => rows.sort((a, b) => b.entry_date - a.entry_date))
                : Promise.resolve([]),
        [uid, monthStart, monthEnd],
    ) ?? [];

    const totals = useMemo(() => {
        let income = 0;
        let expenses = 0;
        for (const e of entries) {
            if (e.kind === "income") income += e.amount;
            else expenses += e.amount;
        }
        return { income, expenses, balance: income - expenses };
    }, [entries]);

    const currency = entries[0]?.currency || "KES";
    const fmt = (n: number) =>
        `${currency} ${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

    function openNew(kind: "income" | "expense" = "income") {
        setEditing(null);
        const base = emptyForm();
        base.kind = kind;
        base.category = kind === "income" ? "Basic salary" : "Transport";
        setForm(base);
        setEditorOpen(true);
    }

    function openEdit(e: FinanceEntry) {
        setEditing(e);
        setForm({
            kind: e.kind,
            category: e.category,
            amount: String(e.amount),
            currency: e.currency,
            entry_date: dateInput(e.entry_date),
            notes: e.notes,
        });
        setEditorOpen(true);
    }

    async function handleSave() {
        const amount = parseFloat(form.amount);
        if (!amount || amount <= 0) {
            toast({ title: "Enter a valid amount", variant: "destructive" });
            return;
        }
        if (!uid) return;
        setBusy(true);
        try {
            const payload = {
                kind: form.kind,
                category: form.category,
                amount,
                currency: form.currency,
                entry_date: fromDateInput(form.entry_date),
                notes: form.notes,
                source_shift_id: null,
            };
            if (editing) {
                await updateRecord("finance", editing.id, payload);
            } else {
                await createRecord("finance", uid, payload);
            }
            setEditorOpen(false);
            toast({ title: editing ? "Entry updated" : "Entry added" });
        } catch (err: any) {
            toast({
                title: "Could not save",
                description: err?.message ?? "Try again.",
                variant: "destructive",
            });
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete() {
        if (!confirmDelete) return;
        setBusy(true);
        try {
            await softDeleteRecord("finance", confirmDelete.id);
            setConfirmDelete(null);
            toast({ title: "Entry deleted" });
        } finally {
            setBusy(false);
        }
    }

    const monthLabel = new Date(cursor.year, cursor.month, 1)
        .toLocaleDateString(undefined, { month: "long", year: "numeric" });

    const categories = form.kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const balanceTone =
        totals.balance > 0
            ? "text-emerald-600 dark:text-emerald-400"
            : totals.balance < 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-foreground";

    return (
        <div className="space-y-4 pb-6">
            {/* ── Month switcher + New ─────────────────────────── */}
            <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-0.5">
                    <button
                        onClick={() =>
                            setCursor((c) => {
                                const m = c.month - 1;
                                return m < 0
                                    ? { year: c.year - 1, month: 11 }
                                    : { year: c.year, month: m };
                            })
                        }
                        aria-label="Previous month"
                        className={BTN_GHOST}
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className={`${H3} min-w-[140px] text-center tabular-nums`}>
                        {monthLabel}
                    </span>
                    <button
                        onClick={() =>
                            setCursor((c) => {
                                const m = c.month + 1;
                                return m > 11
                                    ? { year: c.year + 1, month: 0 }
                                    : { year: c.year, month: m };
                            })
                        }
                        aria-label="Next month"
                        className={BTN_GHOST}
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>
                </div>

                <button
                    onClick={() => openNew("income")}
                    className={`${BTN_PRIMARY} h-9 px-3 text-xs flex items-center gap-1`}
                >
                    <Plus className="h-4 w-4" />
                    New
                </button>
            </div>

            {/* ── Balance hero ─────────────────────────────────── */}
            <section className={`${CARD_HERO} p-5 space-y-4`}>
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <IconChip tone="primary">
                            <Wallet className="h-4 w-4" />
                        </IconChip>
                        <div>
                            <p className={META}>This month</p>
                            <p className={`${H3} mt-0.5`}>Balance</p>
                        </div>
                    </div>
                    <span className={`text-xl font-semibold tabular-nums ${balanceTone}`}>
                        {totals.balance >= 0 ? "+" : "−"}
                        {fmt(Math.abs(totals.balance))}
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-2.5">
                        <IconChip tone="emerald">
                            <ArrowUpRight className="h-3.5 w-3.5" />
                        </IconChip>
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/70">
                                Income
                            </p>
                            <p className="text-sm font-semibold tabular-nums truncate">
                                {fmt(totals.income)}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                        <IconChip tone="rose">
                            <ArrowDownRight className="h-3.5 w-3.5" />
                        </IconChip>
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/70">
                                Expenses
                            </p>
                            <p className="text-sm font-semibold tabular-nums truncate">
                                {fmt(totals.expenses)}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* ── Add buttons ──────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-2">
                <button
                    onClick={() => openNew("income")}
                    className={`${BTN_SOFT} flex items-center justify-center gap-1.5 text-xs`}
                >
                    <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Add income
                </button>
                <button
                    onClick={() => openNew("expense")}
                    className={`${BTN_SOFT} flex items-center justify-center gap-1.5 text-xs`}
                >
                    <ArrowDownRight className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                    Add expense
                </button>
            </div>

            {/* ── Entries list ─────────────────────────────────── */}
            {entries.length === 0 ? (
                <EmptyState
                    icon={Wallet}
                    title="No entries this month"
                    description="Track income and expenses to see your monthly balance."
                    actionLabel="Add entry"
                    onAction={() => openNew("income")}
                />
            ) : (
                <ul className="space-y-1.5">
                    {entries.map((e) => {
                        const isIncome = e.kind === "income";
                        return (
                            <li key={e.id} className={`${CARD} p-3 flex items-center gap-3`}>
                                <IconChip tone={isIncome ? "emerald" : "rose"}>
                                    {isIncome ? (
                                        <ArrowUpRight className="h-4 w-4" />
                                    ) : (
                                        <ArrowDownRight className="h-4 w-4" />
                                    )}
                                </IconChip>

                                <button
                                    onClick={() => openEdit(e)}
                                    className="flex-1 min-w-0 text-left rounded-lg hover:bg-muted/40 active:bg-muted/60 transition-colors px-1 py-0.5"
                                >
                                    <div className="flex items-center gap-2">
                                        <p className="text-sm font-medium truncate">
                                            {e.category}
                                        </p>
                                        <span className={`${PILL} bg-muted/60 text-muted-foreground tabular-nums shrink-0`}>
                                            {new Date(e.entry_date).toLocaleDateString(undefined, {
                                                day: "numeric",
                                                month: "short",
                                            })}
                                        </span>
                                    </div>
                                    {e.notes && (
                                        <p className={`${META} truncate mt-0.5`}>{e.notes}</p>
                                    )}
                                </button>

                                <div className="text-right shrink-0">
                                    <p
                                        className={`text-sm font-semibold tabular-nums ${isIncome
                                            ? "text-emerald-600 dark:text-emerald-400"
                                            : "text-foreground"
                                            }`}
                                    >
                                        {isIncome ? "+" : "−"}
                                        {fmt(e.amount)}
                                    </p>
                                </div>

                                <button
                                    onClick={() => setConfirmDelete(e)}
                                    aria-label="Delete entry"
                                    className={BTN_DANGER}
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {/* ── Editor (SheetPanel, not Dialog) ──────────────── */}
            <SheetPanel
                open={editorOpen}
                onOpenChange={setEditorOpen}
                title={
                    editing
                        ? "Edit entry"
                        : form.kind === "income"
                            ? "Add income"
                            : "Add expense"
                }
                description={
                    editing
                        ? "Update the details below."
                        : "Log it once — it stays on this device."
                }
                footer={
                    <SheetFooter>
                        <button
                            onClick={() => setEditorOpen(false)}
                            disabled={busy}
                            className={`${BTN_SOFT} flex-1 disabled:opacity-50 disabled:pointer-events-none`}
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={busy}
                            className={`${BTN_PRIMARY} flex-1 disabled:opacity-50 disabled:pointer-events-none`}
                        >
                            {busy ? "Saving…" : editing ? "Save" : "Add"}
                        </button>
                    </SheetFooter>
                }
            >
                <div className="space-y-4 pb-2">
                    {/* kind toggle — segmented, no border */}
                    <div className="flex gap-1 p-0.5 rounded-xl bg-muted/60">
                        {(["income", "expense"] as const).map((k) => {
                            const active = form.kind === k;
                            return (
                                <button
                                    key={k}
                                    type="button"
                                    onClick={() =>
                                        setForm((f) => ({
                                            ...f,
                                            kind: k,
                                            category:
                                                k === "income" ? "Basic salary" : "Transport",
                                        }))
                                    }
                                    className={`flex-1 text-xs font-medium py-1.5 rounded-lg transition-colors capitalize
                                        ${active
                                            ? "bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                                            : "text-muted-foreground hover:text-foreground"
                                        }`}
                                >
                                    {k}
                                </button>
                            );
                        })}
                    </div>

                    <SheetField label="Amount">
                        <Input
                            type="number"
                            inputMode="decimal"
                            value={form.amount}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, amount: e.target.value }))
                            }
                            placeholder="0"
                            autoFocus
                            className={`${INPUT} mt-1 tabular-nums`}
                        />
                    </SheetField>

                    <SheetGrid>
                        <SheetField label="Category">
                            <Select
                                value={form.category}
                                onValueChange={(v) =>
                                    setForm((f) => ({ ...f, category: v }))
                                }
                            >
                                <SelectTrigger className={`${INPUT} mt-1 w-full`}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {categories.map((c) => (
                                        <SelectItem key={c} value={c}>
                                            {c}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </SheetField>

                        <SheetField label="Currency">
                            <Select
                                value={form.currency}
                                onValueChange={(v) =>
                                    setForm((f) => ({ ...f, currency: v }))
                                }
                            >
                                <SelectTrigger className={`${INPUT} mt-1 w-full`}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="KES">KES</SelectItem>
                                    <SelectItem value="USD">USD</SelectItem>
                                    <SelectItem value="EUR">EUR</SelectItem>
                                    <SelectItem value="GBP">GBP</SelectItem>
                                </SelectContent>
                            </Select>
                        </SheetField>
                    </SheetGrid>

                    <SheetField label="Date">
                        <Input
                            type="date"
                            value={form.entry_date}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, entry_date: e.target.value }))
                            }
                            className={`${INPUT} mt-1 tabular-nums`}
                        />
                    </SheetField>

                    <SheetField label="Notes" hint="Optional.">
                        <Textarea
                            value={form.notes}
                            onChange={(e) =>
                                setForm((f) => ({ ...f, notes: e.target.value }))
                            }
                            rows={2}
                            className={`${TEXTAREA} mt-1`}
                        />
                    </SheetField>
                </div>
            </SheetPanel>

            <ConfirmDialog
                open={!!confirmDelete}
                onOpenChange={(v) => !v && setConfirmDelete(null)}
                title="Delete this entry?"
                onConfirm={handleDelete}
                busy={busy}
            />
        </div>
    );
}