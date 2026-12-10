// src/pages/contribute/components/QuizMetaStep.tsx

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SelectField, type SelectOption } from "@/components/ui/SelectField";
import { supabase } from "@/lib/supabaseClient";
import type { Curriculum, DraftQuiz, Mode } from "../types";
import {
    UNIT_CODE_PREFIXES,
    joinUnitCode,
    splitUnitCode,
} from "../unitCodeOptions";

interface Props {
    draft: DraftQuiz;
    onChange: (patch: Partial<DraftQuiz>) => void;
    mode: Mode;
}

const COURSES = [
    "Nursing Fundamentals",
    "Medical-Surgical Nursing",
    "Maternal & Child Health",
    "Community Health",
    "Mental Health",
    "Pharmacology",
    "Other",
];

const COURSE_OPTIONS: SelectOption[] = COURSES.map((c) => ({
    value: c,
    label: c,
}));

const PREFIX_OPTIONS: SelectOption[] = UNIT_CODE_PREFIXES.map((p) => ({
    value: p.prefix,
    label: `${p.prefix} · ${p.label}`,
}));

/* Shared soft-fill field — no border, no shadow, no focus ring */
const FIELD =
    "w-full rounded-xl bg-slate-100/70 dark:bg-[#0d1117] px-3.5 " +
    "text-[13px] text-slate-900 dark:text-white outline-none " +
    "placeholder:text-slate-400 dark:placeholder:text-slate-500 " +
    "transition-colors";

const FIELD_INPUT = `${FIELD} h-11`;
const FIELD_TEXTAREA = `${FIELD} py-2.5 resize-none leading-relaxed`;

export function QuizMetaStep({ draft, onChange, mode }: Props) {
    const isNsc = mode === "nsc";

    /* ── Derive prefix + suffix from current unit_code ── */
    const parsed = useMemo(() => splitUnitCode(draft.unit_code), [draft.unit_code]);
    const [prefix, setPrefix] = useState<string>(parsed?.prefix ?? "HNX1-");

    const suffix = useMemo(() => {
        if (!draft.unit_code) return "";
        const trimmed = draft.unit_code.trim().toUpperCase();
        return trimmed.startsWith(prefix) ? trimmed.slice(prefix.length) : trimmed;
    }, [draft.unit_code, prefix]);

    /* ── Rebuild the full code when prefix/suffix change (new mode only) ── */
    useEffect(() => {
        if (isNsc) return;
        const composed = suffix ? joinUnitCode(prefix, suffix) : "";
        if (composed !== draft.unit_code) {
            onChange({ unit_code: composed });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [prefix, suffix, isNsc]);

    /* ── Title ↔ unit sync — kept for new mode, DISABLED for NSC ── */
    const syncingRef = useRef(false);
    useEffect(() => {
        if (isNsc) return;
        if (syncingRef.current) return;

        const title = draft.title.trim();
        const unit = draft.unit.trim();

        if (title && title !== unit) {
            syncingRef.current = true;
            onChange({ unit: title });
            queueMicrotask(() => { syncingRef.current = false; });
        } else if (unit && unit !== title) {
            syncingRef.current = true;
            onChange({ title: unit });
            queueMicrotask(() => { syncingRef.current = false; });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [draft.title, draft.unit, isNsc]);

    /* ── Live duplicate check (only in new mode with a code) ── */
    const [codeTaken, setCodeTaken] = useState(false);
    useEffect(() => {
        if (isNsc) { setCodeTaken(false); return; }
        const code = draft.unit_code.trim();
        if (!code) { setCodeTaken(false); return; }

        let cancelled = false;
        const t = setTimeout(async () => {
            const { data, error } = await supabase
                .from("quizzes")
                .select("id")
                .eq("unit_code", code)
                .maybeSingle();
            if (cancelled) return;
            if (error) { setCodeTaken(false); return; }
            setCodeTaken(!!data);
        }, 400);

        return () => { cancelled = true; clearTimeout(t); };
    }, [draft.unit_code, isNsc]);

    const selectedPrefixMeta = UNIT_CODE_PREFIXES.find((p) => p.prefix === prefix);

    return (
        <div className="space-y-5">
            {/* Info banner */}
            {isNsc ? (
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 p-4">
                    <p className="text-[11.5px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                        🩺 <strong>NSC Checklist:</strong> This item is internal. It will not appear
                        in MedraeQuizzes. Unit code is auto-assigned as <strong>NSC-NNN</strong>.
                    </p>
                </div>
            ) : (
                <div className="rounded-2xl bg-blue-50 dark:bg-blue-500/10 p-4">
                    <p className="text-[11.5px] text-blue-800 dark:text-blue-300 leading-relaxed">
                        💡 <strong>Tip:</strong> Quizzes with <strong>50+ questions</strong> earn a
                        one-time <strong>+100 coin</strong> milestone bonus.
                    </p>
                </div>
            )}

            {/* Title */}
            <Field label={isNsc ? "Item title" : "Unit title"} required>
                <input
                    value={draft.title}
                    onChange={(e) =>
                        onChange(
                            isNsc
                                ? { title: e.target.value }
                                : { title: e.target.value, unit: e.target.value }
                        )
                    }
                    placeholder={
                        isNsc ? "e.g. Abruptio placentae" : "e.g. Cardiovascular System — NCK Prep"
                    }
                    maxLength={120}
                    className={FIELD_INPUT}
                />
                <p className="text-[10px] text-right text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
                    {draft.title.length}/120
                </p>
            </Field>

            {/* Unit name — separated from title in NSC, synced in new mode */}
            <Field label={isNsc ? "Checklist item name" : "Unit name"} required>
                <input
                    value={draft.unit}
                    onChange={(e) =>
                        onChange(
                            isNsc
                                ? { unit: e.target.value }
                                : { title: e.target.value, unit: e.target.value }
                        )
                    }
                    placeholder={
                        isNsc ? "e.g. Abruptio placentae" : "e.g. Cardiology"
                    }
                    maxLength={120}
                    className={FIELD_INPUT}
                />
            </Field>

            {/* Description */}
            <Field label="Description">
                <textarea
                    value={draft.description}
                    onChange={(e) => onChange({ description: e.target.value })}
                    placeholder={
                        isNsc
                            ? "Optional — short description of this NSC checklist item"
                            : "Briefly describe what students will learn"
                    }
                    rows={3}
                    maxLength={400}
                    className={FIELD_TEXTAREA}
                />
            </Field>

            {/* Course — hidden in NSC mode */}
            {!isNsc && (
                <Field label="Course" required>
                    <SelectField
                        value={draft.course}
                        onValueChange={(v) => onChange({ course: v })}
                        options={COURSE_OPTIONS}
                        placeholder="Select course…"
                        triggerClassName="h-11 rounded-xl border-0 bg-slate-100/70 dark:bg-[#0d1117] shadow-none"
                        contentClassName="max-h-72"
                    />
                </Field>
            )}

            {/* Curriculum picker — hidden in NSC mode */}
            {!isNsc && (
                <Field label="Curriculum" required>
                    <div className="flex gap-2">
                        {(["KRCHN", "BSN"] as const).map((c) => {
                            const active = draft.curricula.includes(c);
                            return (
                                <button
                                    key={c}
                                    type="button"
                                    onClick={() => {
                                        const next: Curriculum[] = active
                                            ? draft.curricula.filter((x) => x !== c)
                                            : [...draft.curricula, c];
                                        onChange({ curricula: next });
                                    }}
                                    className={`flex-1 h-11 rounded-xl text-[13px] font-bold transition-colors
                                        ${active
                                            ? "bg-blue-600 text-white"
                                            : "bg-slate-100/70 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300"}`}
                                >
                                    {c}
                                </button>
                            );
                        })}
                    </div>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                        At least one. Pick both to share across BSN and KRCHN.
                    </p>
                </Field>
            )}

            {/* Unit code picker — hidden in NSC mode */}
            {!isNsc && (
                <Field label="Unit code" required>
                    <div className="flex gap-2">
                        <div className="w-[55%] shrink-0">
                            <SelectField
                                value={prefix}
                                onValueChange={setPrefix}
                                options={PREFIX_OPTIONS}
                                triggerClassName="h-11 rounded-xl border-0 bg-slate-100/70 dark:bg-[#0d1117] text-[12px] shadow-none"
                                contentClassName="max-h-80"
                            />
                        </div>
                        <input
                            value={suffix}
                            onChange={(e) => {
                                const cleaned = e.target.value
                                    .toUpperCase()
                                    .replace(/[^A-Z0-9]/g, "")
                                    .slice(0, 6);
                                onChange({
                                    unit_code: cleaned ? joinUnitCode(prefix, cleaned) : "",
                                });
                            }}
                            placeholder={selectedPrefixMeta?.exampleSuffix ?? "001"}
                            maxLength={6}
                            className={`${FIELD_INPUT} flex-1 font-mono uppercase ${codeTaken
                                ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                : ""
                                }`}
                        />
                    </div>

                    {draft.unit_code && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                            Will be saved as{" "}
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                                {draft.unit_code}
                            </span>
                            {selectedPrefixMeta && (
                                <>
                                    {" · "}
                                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                                        {selectedPrefixMeta.paper}
                                    </span>
                                </>
                            )}
                        </p>
                    )}

                    {codeTaken ? (
                        <p className="text-[10.5px] text-rose-600 dark:text-rose-400 mt-1.5">
                            That code already exists. Pick a different suffix or contribute to the
                            existing unit instead.
                        </p>
                    ) : (
                        selectedPrefixMeta && (
                            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5">
                                {selectedPrefixMeta.hint}
                            </p>
                        )
                    )}
                </Field>
            )}

            {/* Topic */}
            <Field label="Topic">
                <input
                    value={draft.topic}
                    onChange={(e) => onChange({ topic: e.target.value })}
                    placeholder="e.g. Heart failure, Arrhythmias"
                    maxLength={100}
                    className={FIELD_INPUT}
                />
            </Field>

            {/* Image URL */}
            <Field label="Cover image URL">
                <input
                    value={draft.image_url}
                    onChange={(e) => onChange({ image_url: e.target.value })}
                    placeholder="https://…"
                    className={FIELD_INPUT}
                />
            </Field>

            {/* Accent color — hidden in NSC */}
            {!isNsc && (
                <Field label="Accent color">
                    <div className="flex gap-2.5">
                        {["blue", "rose", "orange", "emerald", "violet"].map((c) => {
                            const swatch: Record<string, string> = {
                                blue: "bg-blue-500",
                                rose: "bg-rose-500",
                                orange: "bg-orange-500",
                                emerald: "bg-emerald-500",
                                violet: "bg-violet-500",
                            };
                            const active = draft.accent_color === c;
                            return (
                                <button
                                    key={c}
                                    type="button"
                                    onClick={() => onChange({ accent_color: c })}
                                    className={`h-9 w-9 rounded-full ${swatch[c]} transition-transform
                                        ${active
                                            ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-105"
                                            : "opacity-70"}`}
                                    aria-label={c}
                                />
                            );
                        })}
                    </div>
                </Field>
            )}

            {/* Free toggle — hidden in NSC */}
            {!isNsc && (
                <div className="flex items-center justify-between gap-3 rounded-2xl
                                bg-slate-100/70 dark:bg-white/[0.05] p-4">
                    <div className="flex-1 min-w-0">
                        <p className="text-[12.5px] font-bold text-slate-900 dark:text-white">
                            Make this quiz free
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                            Note: free status is enforced by the server for HNX1-001 through HNX1-013.
                            Other codes default to premium.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => onChange({ is_free: !draft.is_free })}
                        aria-pressed={draft.is_free}
                        className={`relative inline-flex h-6 w-10 shrink-0 rounded-full
                                    transition-colors
                                    ${draft.is_free
                                ? "bg-emerald-600"
                                : "bg-slate-300 dark:bg-white/15"
                            }`}
                        style={{ touchAction: "manipulation" }}
                    >
                        <span
                            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white
                                        transition-transform
                                        ${draft.is_free ? "translate-x-[1.125rem]" : "translate-x-0.5"}`}
                        />
                    </button>
                </div>
            )}
        </div>
    );
}

function Field({
    label, required, children,
}: { label: string; required?: boolean; children: React.ReactNode }) {
    return (
        <div className="space-y-1.5">
            <label className="text-[10.5px] font-bold uppercase tracking-wider
                              text-slate-500 dark:text-slate-400">
                {label}
                {required && <span className="text-rose-500 ml-0.5">*</span>}
            </label>
            {children}
        </div>
    );
}