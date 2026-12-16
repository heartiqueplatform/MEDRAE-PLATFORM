// src/components/ProfileNameModal.tsx
// Display-name editor. Suggestions are built from the user's own profile name
// combined with medical prefixes ("Nurse John", "Dr. John", …).
// Writes to profiles.name (RLS: auth.uid() = user_id).

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { Check, Loader2, User, X, RotateCcw } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { setProfileCache, getProfileCache } from "@/lib/profileCache";
import { toast } from "sonner";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";

/* ------------------------------------------------------------------ */
/*  Prefix list — medical-themed, static                               */
/* ------------------------------------------------------------------ */

const PREFIXES = [
    "Nurse",
    "Dr.",
    "RN",
    "Sr.",
    "Clinician",
    "Medic",
    "CCN",
    "OT",
    "GN",
    "RNM",
    "CNM",
    "NP",
] as const;

const MAX_LEN = 40;

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function stripPrefix(name: string): string {
    const trimmed = (name || "").trim();
    if (!trimmed) return "";
    for (const prefix of PREFIXES) {
        const re = new RegExp(
            `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`,
            "i"
        );
        if (re.test(trimmed)) {
            return trimmed.replace(re, "").trim();
        }
    }
    return trimmed;
}

function firstWord(name: string): string {
    const trimmed = (name || "").trim();
    if (!trimmed) return "";
    return trimmed.split(/\s+/)[0];
}

/** Mirror of Header's displayName() — first 2 words. */
function headerDisplay(name: string): string {
    const trimmed = (name || "").trim();
    if (!trimmed) return "";
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "";
    return parts.slice(0, 2).join(" ");
}

/* ------------------------------------------------------------------ */
/*  Modal                                                              */
/* ------------------------------------------------------------------ */

interface ProfileNameModalProps {
    open: boolean;
    onClose: () => void;
    currentName?: string;
    userId: string;
}

export function ProfileNameModal({
    open,
    onClose,
    currentName = "",
    userId,
}: ProfileNameModalProps) {
    const [name, setName] = useState(currentName || "");
    const [saving, setSaving] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    /* Re-seed the input when the modal opens */
    useEffect(() => {
        if (open) {
            setName(currentName || "");
            requestAnimationFrame(() => {
                try { inputRef.current?.focus(); } catch { /* ignore */ }
            });
        }
    }, [open, currentName]);

    /* Suggestion list: prefix + first name.
       - If the user has a first name, suggest prefix+first.
       - If the user has no usable first name (empty, or only a bare
         prefix like "Nurse"), fall back to the bare prefixes so they
         can tap one and then type their own name after it. */
    const suggestions = useMemo(() => {
        const base = firstWord(stripPrefix(currentName || ""));
        const currentTrimmed = (currentName || "").trim();

        // If base is a bare prefix (e.g. "Nurse"), don't generate
        // "Dr. Nurse" — treat it as no base.
        const isBarePrefix =
            base.length > 0 &&
            PREFIXES.some((p) => p.toLowerCase() === base.toLowerCase());

        if (!base || isBarePrefix) {
            // Bare prefixes only — user taps one then types their name.
            return [...PREFIXES];
        }

        return PREFIXES
            .map((p) => `${p} ${base}`)
            .filter((s) => s !== currentTrimmed);
    }, [currentName]);

    const trimmed = name.trim();
    const isDirty = trimmed.length > 0 && trimmed !== (currentName || "").trim();
    const isTooLong = trimmed.length > MAX_LEN;

    const handleSave = useCallback(async () => {
        if (!userId) {
            toast.error("You need to be signed in");
            return;
        }
        if (!trimmed) {
            toast.error("Please enter a name");
            return;
        }
        if (isTooLong) {
            toast.error(`Please keep it under ${MAX_LEN} characters`);
            return;
        }
        if (!isDirty || saving) return;

        try { playSound("ui-tap"); } catch { /* ignore */ }
        try { haptic(15); } catch { /* ignore */ }

        setSaving(true);
        try {
            const { error } = await supabase
                .from("profiles")
                .update({ name: trimmed })
                .eq("user_id", userId);

            if (error) throw error;

            const existing = getProfileCache(userId) || {};
            setProfileCache(userId, { ...existing, name: trimmed });
            try {
                window.dispatchEvent(
                    new CustomEvent("profile-updated", {
                        detail: { profile: { user_id: userId, name: trimmed } },
                    })
                );
            } catch { /* ignore */ }

            toast.success("Name updated");
            if (mountedRef.current) onClose();
        } catch (err: any) {
            console.error("[ProfileNameModal] save failed:", err?.message);
            toast.error(err?.message || "Failed to update name");
        } finally {
            if (mountedRef.current) setSaving(false);
        }
    }, [userId, trimmed, isDirty, isTooLong, saving, onClose]);

    const handleClear = useCallback(() => {
        setName("");
        try { haptic(10); } catch { /* ignore */ }
        requestAnimationFrame(() => {
            try { inputRef.current?.focus(); } catch { /* ignore */ }
        });
    }, []);

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>) => {
            if (e.key === "Enter" && isDirty && !saving && !isTooLong) {
                e.preventDefault();
                handleSave();
            }
        },
        [handleSave, isDirty, saving, isTooLong]
    );

    if (!open) return null;

    const previewName = headerDisplay(trimmed);

    return (
        <CenteredModal
            open
            onClose={onClose}
            hideHeader
            noScrollBody
            maxWidthClass="max-w-md"
            maxHeight="90vh"
            bodyClassName="relative"
        >
            <div className="w-full overflow-hidden rounded-3xl">
                {/* Header */}
                <div className="flex items-center gap-2 px-3 h-12 border-0">
                    <div className="h-8 w-8 rounded-full flex items-center justify-center shrink-0 bg-indigo-50 dark:bg-indigo-500/[0.12]">
                        <User className="h-4 w-4 text-indigo-600 dark:text-indigo-400" strokeWidth={2.2} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h2 className="text-sm font-bold leading-tight truncate text-slate-900 dark:text-white">
                            Your display name
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
                            What should Medrae call you?
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Close"
                        className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5 transition-colors"
                        style={{ touchAction: "manipulation" }}
                    >
                        <X className="h-4 w-4" strokeWidth={2.5} />
                    </button>
                </div>

                {/* Body */}
                <div className="px-4 pt-3 pb-4 space-y-4">
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label
                                htmlFor="display-name"
                                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                            >
                                Name
                            </Label>
                            {name.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleClear}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                                    style={{ touchAction: "manipulation" }}
                                    aria-label="Clear name"
                                >
                                    <RotateCcw className="h-3 w-3" />
                                    Clear
                                </button>
                            )}
                        </div>
                        <Input
                            ref={inputRef}
                            id="display-name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Type your own name, e.g., Nurse John"
                            maxLength={MAX_LEN}
                            enterKeyHint="done"
                            autoComplete="name"
                            className="h-11 rounded-xl border-0 bg-slate-50 dark:bg-[#0d1117] text-base focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                            aria-invalid={isTooLong}
                        />
                        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                            <span>Type your own name, or tap a suggestion below.</span>
                            <span className="tabular-nums">{trimmed.length}/{MAX_LEN}</span>
                        </div>

                        {/* Live preview of what the header will show */}
                        {previewName && (
                            <div className="flex items-center gap-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-500/[0.08] px-3 py-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 shrink-0">
                                    Header preview
                                </span>
                                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                    {previewName}
                                </span>
                            </div>
                        )}
                    </div>

                    <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Suggestions
                        </p>
                        <div className="flex flex-wrap gap-1.5 max-h-[180px] overflow-y-auto no-scrollbar">
                            {suggestions.map((s) => {
                                const active = s === name;
                                const isBarePrefix = PREFIXES.some(
                                    (p) => p.toLowerCase() === s.toLowerCase()
                                ) && !s.includes(" ");
                                return (
                                    <button
                                        key={s}
                                        type="button"
                                        onClick={() => {
                                            if (isBarePrefix) {
                                                // Append a space so the user can
                                                // continue typing their first name.
                                                setName(`${s} `);
                                                requestAnimationFrame(() => {
                                                    try { inputRef.current?.focus(); } catch { /* ignore */ }
                                                });
                                            } else {
                                                setName(s);
                                            }
                                            try { playSound("ui-tap"); } catch { /* ignore */ }
                                            try { haptic(12); } catch { /* ignore */ }
                                        }}
                                        className={`h-8 px-3 rounded-full text-[11px] font-bold transition-colors ${active
                                            ? "bg-indigo-600 text-white"
                                            : "bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200"
                                            }`}
                                        style={{ touchAction: "manipulation" }}
                                    >
                                        {s}
                                        {isBarePrefix && (
                                            <span className="ml-1 text-slate-400 dark:text-slate-500">…</span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-tight">
                            Prefix-only suggestions are a starting point — tap one and keep typing your name.
                        </p>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-4 py-3 border-t border-slate-100 dark:border-white/[0.06] flex gap-2">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={saving}
                        className="flex-1 h-11 rounded-xl"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSave}
                        disabled={!isDirty || saving || isTooLong}
                        className="flex-1 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                        {saving ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                Saving…
                            </>
                        ) : (
                            <>
                                <Check className="h-4 w-4 mr-1.5" />
                                Save
                            </>
                        )}
                    </Button>
                </div>
            </div>
        </CenteredModal>
    );
}

export default ProfileNameModal;