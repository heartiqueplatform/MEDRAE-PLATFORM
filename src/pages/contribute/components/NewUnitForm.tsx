// src/pages/contribute/components/NewUnitForm.tsx

"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import type { DraftQuiz } from "../types";

export function NewUnitForm({
    draft,
    onChange,
}: {
    draft: DraftQuiz;
    onChange: (patch: Partial<DraftQuiz>) => void;
}) {
    const [codeTaken, setCodeTaken] = useState(false);

    useEffect(() => {
        const code = draft.unit_code.trim();
        if (!code) {
            setCodeTaken(false);
            return;
        }

        let cancelled = false;
        const t = setTimeout(async () => {
            const { data, error } = await supabase
                .from("quizzes")
                .select("id")
                .eq("unit_code", code)
                .maybeSingle();

            if (cancelled) return;
            if (error) {
                console.warn("[NewUnitForm] code check failed:", error);
                setCodeTaken(false);
                return;
            }
            setCodeTaken(!!data);
        }, 400);

        return () => {
            cancelled = true;
            clearTimeout(t);
        };
    }, [draft.unit_code]);

    /* Shared field styles — soft fill, no border, no shadow */
    const fieldBase =
        "w-full mt-1.5 px-3.5 rounded-xl " +
        "bg-slate-100/70 dark:bg-white/[0.05] " +
        "text-[13px] text-slate-900 dark:text-white outline-none " +
        "placeholder:text-slate-400 dark:placeholder:text-slate-500 " +
        "transition-colors";

    const fieldInput = `${fieldBase} h-11`;
    const fieldTextarea = `${fieldBase} py-2.5 resize-none leading-relaxed`;

    const fieldError =
        "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 " +
        "placeholder:text-rose-400 dark:placeholder:text-rose-400/70";

    const labelClass =
        "text-[12px] font-semibold text-slate-700 dark:text-slate-300";

    const Required = () => <span className="text-rose-500">*</span>;

    return (
        <div className="space-y-5">
            {/* Title */}
            <div>
                <label className={labelClass}>
                    Unit title <Required />
                </label>
                <input
                    value={draft.title}
                    onChange={(e) => onChange({ title: e.target.value })}
                    placeholder="e.g. Pediatric Emergency Care"
                    className={fieldInput}
                />
            </div>

            {/* Description */}
            <div>
                <label className={labelClass}>Description</label>
                <textarea
                    value={draft.description}
                    onChange={(e) => onChange({ description: e.target.value })}
                    placeholder="Briefly describe what this unit covers…"
                    rows={3}
                    className={fieldTextarea}
                />
            </div>

            {/* Course */}
            <div>
                <label className={labelClass}>
                    Course <Required />
                </label>
                <input
                    value={draft.course}
                    onChange={(e) => onChange({ course: e.target.value })}
                    placeholder="e.g. Maternal & Child Health"
                    className={fieldInput}
                />
            </div>

            {/* Unit */}
            <div>
                <label className={labelClass}>
                    Unit name <Required />
                </label>
                <input
                    value={draft.unit}
                    onChange={(e) => onChange({ unit: e.target.value })}
                    placeholder="e.g. Abnormal Midwifery"
                    className={fieldInput}
                />
            </div>

            {/* Unit code (dup-checked) */}
            <div>
                <label className={labelClass}>
                    Unit code <Required />
                </label>
                <input
                    value={draft.unit_code}
                    onChange={(e) => onChange({ unit_code: e.target.value })}
                    placeholder="e.g. HNX2-017"
                    className={`${fieldInput} ${codeTaken ? fieldError : ""}`}
                />
                {codeTaken && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1.5 leading-snug">
                        That unit code already exists. Go back and choose
                        "Add to an existing unit" instead.
                    </p>
                )}
            </div>

            {/* Topic */}
            <div>
                <label className={labelClass}>Topic</label>
                <input
                    value={draft.topic}
                    onChange={(e) => onChange({ topic: e.target.value })}
                    placeholder="e.g. Pancreatic Disorders"
                    className={fieldInput}
                />
            </div>

            {/* Image URL */}
            <div>
                <label className={labelClass}>Cover image URL</label>
                <input
                    value={draft.image_url}
                    onChange={(e) => onChange({ image_url: e.target.value })}
                    placeholder="https://…"
                    className={fieldInput}
                />
            </div>

            {/* Free toggle — custom, borderless */}
            <button
                type="button"
                onClick={() => onChange({ is_free: !draft.is_free })}
                className="w-full flex items-center gap-3 rounded-xl p-3
                           bg-slate-100/70 dark:bg-white/[0.05]
                           text-left transition-colors
                           active:scale-[0.99]"
                style={{ touchAction: "manipulation" }}
                aria-pressed={draft.is_free}
            >
                <span
                    className={`relative inline-flex h-6 w-10 shrink-0 rounded-full
                                transition-colors
                                ${draft.is_free
                            ? "bg-blue-600"
                            : "bg-slate-300 dark:bg-white/15"
                        }`}
                >
                    <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white
                                    transition-transform
                                    ${draft.is_free ? "translate-x-[1.125rem]" : "translate-x-0.5"}`}
                    />
                </span>
                <span className="flex-1 text-[13px] text-slate-700 dark:text-slate-300">
                    Free unit{" "}
                    <span className="text-slate-400 dark:text-slate-500">
                        (no coins required)
                    </span>
                </span>
            </button>
        </div>
    );
}