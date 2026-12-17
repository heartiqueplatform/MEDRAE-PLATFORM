// src/components/chatroom/InteractionLauncher.tsx
// ─────────────────────────────────────────────────────────────
// Centered modal for picking an interaction type + template.
// Uses the app's shared CenteredModal (mobile sheet + desktop card).
//   • Surprise me: one-tap send, random quick type + random template
//   • Question / Challenge: fetch from bank → send immediately
//   • Other 9 types: template picker → configure → send
// ─────────────────────────────────────────────────────────────
import { useMemo, useState } from "react";
import { ChevronLeft, Send, Shuffle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import { CenteredModal } from "@/components/ui/CenteredModal";
import type { InteractionTemplate, InteractionType } from "./types";
import {
    INTERACTION_CONFIG, INTERACTION_ORDER,
    SURPRISE_ME_TYPES,
    type InteractionMode,
} from "./interactionConfig";
import type { QuestionSnapshot, ChallengeSnapshot } from "./dmHooks";

interface Props {
    open: boolean;
    onClose: () => void;
    templates: InteractionTemplate[];
    onSend: (args: {
        type: InteractionType;
        templateId: number | null;
        templatePayload: Record<string, unknown>;
        mode: InteractionMode;
        userFields?: Record<string, string>;
        note?: string;
    }) => void;
    onSendQuestion: (snapshot: QuestionSnapshot, note?: string) => Promise<void> | void;
    onSendChallenge: (snapshot: ChallengeSnapshot, note?: string) => Promise<void> | void;
    fetchRandomQuestion: () => Promise<QuestionSnapshot | null>;
    fetchRandomChallenge: () => Promise<ChallengeSnapshot | null>;
}

/**
 * Pick the best default mode for a type.
 * If the type has meaningful createFields (e.g. Make a Plan's date/time/location,
 * or This or That's options), default to "create" so the user immediately sees
 * those fields — otherwise default to "quick" (one tap) if supported, else
 * "personalize", else "create".
 */
function defaultModeFor(type: InteractionType): InteractionMode {
    const cfg = INTERACTION_CONFIG[type];
    // 1. If createFields exist and "create" mode is supported → default to create
    if (cfg.createFields && cfg.createFields.length > 0 && cfg.modes.includes("create")) {
        return "create";
    }
    // 2. Otherwise prefer quick for one-tap experience
    if (cfg.modes.includes("quick")) return "quick";
    // 3. Fall through to personalize
    if (cfg.modes.includes("personalize")) return "personalize";
    // 4. Last resort — create
    return "create";
}

export default function InteractionLauncher({
    open, onClose, templates,
    onSend, onSendQuestion, onSendChallenge,
    fetchRandomQuestion, fetchRandomChallenge,
}: Props) {
    const [pickedType, setPickedType] = useState<InteractionType | null>(null);
    const [pickedTemplate, setPickedTemplate] = useState<InteractionTemplate | null>(null);
    const [mode, setMode] = useState<InteractionMode>("quick");
    const [note, setNote] = useState("");
    const [fields, setFields] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [preparing, setPreparing] = useState<string | null>(null);

    const templatesByType = useMemo(() => {
        const map = new Map<InteractionType, InteractionTemplate[]>();
        templates.forEach((t) => {
            if (!map.has(t.type)) map.set(t.type, []);
            map.get(t.type)!.push(t);
        });
        return map;
    }, [templates]);

    const reset = () => {
        setPickedType(null);
        setPickedTemplate(null);
        setMode("quick");
        setNote("");
        setFields({});
        setBusy(false);
        setPreparing(null);
    };

    const handleClose = () => { reset(); onClose(); };

    // ── Surprise me: one tap ──────────────────────────────────
    const surpriseMe = () => {
        const eligible = SURPRISE_ME_TYPES.flatMap((t) => templatesByType.get(t) || []);
        const active = eligible.filter((t) => t.is_active);
        if (active.length === 0) return;
        const t = active[Math.floor(Math.random() * active.length)];
        try { haptic(20); } catch { }
        onSend({
            type: t.type,
            templateId: t.id,
            templatePayload: t.payload || {},
            mode: "quick",
        });
        handleClose();
    };

    // ── Question: fetch + send ────────────────────────────────
    const handleQuestionTap = async () => {
        if (busy) return;
        setBusy(true);
        setPreparing("Fetching a question…");
        try {
            try { haptic(15); } catch { }
            const snap = await fetchRandomQuestion();
            if (!snap) {
                setPreparing("No questions available");
                setTimeout(() => setPreparing(null), 1500);
                return;
            }
            await onSendQuestion(snap);
            handleClose();
        } finally {
            setBusy(false);
            setPreparing(null);
        }
    };

    // ── Challenge: fetch 10 questions + send ──────────────────
    const handleChallengeTap = async () => {
        if (busy) return;
        setBusy(true);
        setPreparing("Preparing 10 questions…");
        try {
            try { haptic(15); } catch { }
            const snap = await fetchRandomChallenge();
            if (!snap) {
                setPreparing("No challenge available");
                setTimeout(() => setPreparing(null), 1500);
                return;
            }
            await onSendChallenge(snap);
            handleClose();
        } finally {
            setBusy(false);
            setPreparing(null);
        }
    };

    const pickType = (type: InteractionType) => {
        const cfg = INTERACTION_CONFIG[type];
        if (cfg.source === "bank" && cfg.externalTable === "quiz_questions") {
            void handleQuestionTap();
            return;
        }
        if (cfg.source === "bank" && cfg.externalTable === "challenges") {
            void handleChallengeTap();
            return;
        }
        try { haptic(15); } catch { }
        setPickedType(type);
    };

    const pickTemplate = (t: InteractionTemplate) => {
        setPickedTemplate(t);
        setMode(defaultModeFor(t.type));   // ← NEW: picks "create" for Make a Plan / This or That
        setNote("");
        setFields({});
    };

    const submit = () => {
        if (!pickedType || !pickedTemplate || busy) return;
        setBusy(true);
        try {
            const cleanFields: Record<string, string> = {};
            Object.entries(fields).forEach(([k, v]) => {
                if (typeof v === "string" && v.trim()) cleanFields[k] = v.trim();
            });
            onSend({
                type: pickedType,
                templateId: pickedTemplate.id,
                templatePayload: pickedTemplate.payload || {},
                mode,
                userFields: Object.keys(cleanFields).length > 0 ? cleanFields : undefined,
                note: note.trim() || undefined,
            });
            try { haptic(30); } catch { }
            handleClose();
        } finally {
            setBusy(false);
        }
    };

    // Header title adapts per step
    const headerTitle = pickedType
        ? INTERACTION_CONFIG[pickedType].label
        : "Send an interaction";
    const headerSubtitle = pickedType
        ? INTERACTION_CONFIG[pickedType].description
        : "Pick a type — ready-made cards inside";

    return (
        <CenteredModal
            open={open}
            onClose={handleClose}
            title={headerTitle}
            subtitle={headerSubtitle}
            maxWidthClass="max-w-lg"
            maxHeight="88vh"
            locked={busy}
        >
            {/* Back button — only when a type is picked */}
            {pickedType && (
                <div className="px-4 pb-2">
                    <button
                        onClick={() => { setPickedType(null); setPickedTemplate(null); }}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.1] text-[11.5px] font-semibold transition-colors active:scale-95"
                    >
                        <ChevronLeft size={13} />
                        All types
                    </button>
                </div>
            )}

            <div className="px-4 pb-4">

                {/* ── STEP 1: TYPE GRID ─────────────────────────── */}
                {!pickedType && (
                    <>
                        <button
                            onClick={surpriseMe}
                            disabled={busy}
                            className="w-full mb-3 h-12 rounded-xl bg-gradient-to-r from-fuchsia-500 to-purple-500 text-white text-[13px] font-bold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                            {preparing ? (
                                <><Loader2 size={14} className="animate-spin" /> {preparing}</>
                            ) : (
                                <><Shuffle size={15} /> Surprise me</>
                            )}
                        </button>

                        <div className="grid grid-cols-2 gap-2">
                            {INTERACTION_ORDER.map((type) => {
                                const cfg = INTERACTION_CONFIG[type];
                                const isBank = cfg.source === "bank";
                                const hasTemplates = (templatesByType.get(type)?.length || 0) > 0;
                                const disabled = (!isBank && !hasTemplates) || busy;
                                return (
                                    <button
                                        key={type}
                                        onClick={() => pickType(type)}
                                        disabled={disabled}
                                        className={cn(
                                            "flex flex-col items-start gap-1 p-3 rounded-xl border transition-all text-left",
                                            "border-slate-100 dark:border-white/[0.06]",
                                            "hover:bg-slate-50 dark:hover:bg-white/[0.04]",
                                            "active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none",
                                            isBank && "ring-1 ring-emerald-200 dark:ring-emerald-500/30"
                                        )}
                                    >
                                        <div className="w-full flex items-center justify-between">
                                            <span className="text-lg leading-none">{cfg.emoji}</span>
                                            {isBank && (
                                                <span className="text-[8.5px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                                                    Live
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-[12px] font-bold text-slate-800 dark:text-slate-200">
                                            {cfg.label}
                                        </span>
                                        <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                                            {cfg.description}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </>
                )}

                {/* ── STEP 2: TEMPLATE PICKER ───────────────────── */}
                {pickedType && !pickedTemplate && (
                    <div className="space-y-2">
                        {(templatesByType.get(pickedType) || []).length === 0 && (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center py-8">
                                No templates available for this type yet.
                            </p>
                        )}
                        {(templatesByType.get(pickedType) || []).map((t) => (
                            <button
                                key={t.id}
                                onClick={() => pickTemplate(t)}
                                className="w-full text-left p-3 rounded-xl border border-slate-100 dark:border-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.04] active:scale-[0.98] transition-all"
                            >
                                <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-200">
                                    {t.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                    {t.body}
                                </p>
                            </button>
                        ))}
                    </div>
                )}

                {/* ── STEP 3: CONFIGURE + SEND ──────────────────── */}
                {pickedType && pickedTemplate && (
                    <div className="space-y-3">
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04]">
                            <p className="text-[12.5px] font-bold text-slate-800 dark:text-slate-200">
                                {pickedTemplate.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                {pickedTemplate.body}
                            </p>
                        </div>

                        {INTERACTION_CONFIG[pickedType].modes.length > 1 && (
                            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06]">
                                {INTERACTION_CONFIG[pickedType].modes.map((m) => (
                                    <button
                                        key={m}
                                        onClick={() => setMode(m)}
                                        className={cn(
                                            "flex-1 h-8 rounded-lg text-[11.5px] font-semibold transition-all",
                                            mode === m
                                                ? "bg-white dark:bg-[#161b22] text-slate-900 dark:text-white shadow-sm"
                                                : "text-slate-500 dark:text-slate-400"
                                        )}
                                    >
                                        {m === "quick" ? "Quick" : m === "personalize" ? "Add note" : "Customize"}
                                    </button>
                                ))}
                            </div>
                        )}

                        {mode === "personalize" && (
                            <div>
                                <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                                    Optional note
                                </label>
                                <textarea
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    placeholder="Add a short personal note…"
                                    rows={2}
                                    maxLength={200}
                                    className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[12.5px] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 border-0 outline-none resize-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-white/[0.1]"
                                />
                            </div>
                        )}

                        {mode === "create" && INTERACTION_CONFIG[pickedType].createFields && (
                            <div className="space-y-2">
                                {INTERACTION_CONFIG[pickedType].createFields!.map((f) => (
                                    <div key={f.key}>
                                        <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                                            {f.label}
                                        </label>
                                        <input
                                            type={f.kind === "date" ? "date" : f.kind === "time" ? "time" : "text"}
                                            value={fields[f.key] || ""}
                                            onChange={(e) => setFields((p) => ({ ...p, [f.key]: e.target.value }))}
                                            placeholder={f.placeholder}
                                            className="w-full h-9 px-3 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[12.5px] text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 border-0 outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-white/[0.1]"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}

                        <button
                            onClick={submit}
                            disabled={busy}
                            className="w-full h-11 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[12.5px] font-semibold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                            <Send size={14} /> Send
                        </button>
                    </div>
                )}
            </div>
        </CenteredModal>
    );
}