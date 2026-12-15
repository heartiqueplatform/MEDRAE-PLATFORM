// src/components/school-wars/SchoolStudentsSheet.tsx
"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Loader2, ChevronRight, UserX, Star, Trophy } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { supabase } from "@/lib/supabaseClient";
import { UserAvatar } from "@/components/ui/avatar";
import {
    prettyLabel,
    readStudentsCache,
    writeStudentsCache,
    isStudentsCacheFresh,
    type LeaderboardRow,
    type SchoolStudent,
} from "@/lib/school-wars/schoolWarsCache";

interface Props {
    open: boolean;
    onClose: () => void;
    school: LeaderboardRow | null;
    onPickStudent: (userId: string) => void;
    userId: string | null | undefined;
}

export function SchoolStudentsSheet({
    open,
    onClose,
    school,
    onPickStudent,
    userId,
}: Props) {
    const [students, setStudents] = useState<SchoolStudent[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isOffline, setIsOffline] = useState(
        typeof navigator !== "undefined" ? !navigator.onLine : false
    );

    const inFlightRef = useRef(false);

    // Offline listeners
    useEffect(() => {
        const on = () => setIsOffline(false);
        const off = () => setIsOffline(true);
        window.addEventListener("online", on);
        window.addEventListener("offline", off);
        return () => {
            window.removeEventListener("online", on);
            window.removeEventListener("offline", off);
        };
    }, []);

    const fetchStudents = useCallback(
        async (institution: string, uid: string) => {
            if (inFlightRef.current) return;
            inFlightRef.current = true;
            try {
                const { data, error: err } = await supabase.rpc(
                    "get_school_students",
                    { p_institution: institution }
                );
                if (err) throw err;

                const list: SchoolStudent[] = ((data ?? []) as any[]).map(
                    (s) => ({
                        userid: s.userid,
                        name: s.name || "Student",
                        avatar_url: s.avatar_url || null,
                        stars: Number(s.stars) || 0,
                        avg_score: Number(s.avg_score) || 0,
                        attempts: Number(s.attempts) || 0,
                    })
                );

                writeStudentsCache(uid, institution, list);
                setStudents(list);
                setError(null);
            } catch (e: any) {
                console.warn("[SchoolStudents] load failed:", e);
                // Cache-first: only show error if we have nothing to render.
                // If a cached list is already on screen, keep it and stay silent.
                setError(e?.message || "Could not load students");
            } finally {
                inFlightRef.current = false;
                setLoading(false);
            }
        },
        []
    );

    // Cache-first load: paint from localStorage immediately,
    // refresh in background only if stale.
    useEffect(() => {
        if (!open || !school) return;

        const institution = school.institution;

        // Reset error when switching schools
        setError(null);

        // Try cache (user-scoped). If no user, skip cache and fetch.
        if (userId) {
            const cached = readStudentsCache(userId, institution);
            if (cached) {
                setStudents(cached.data);
                setLoading(false);

                // Fresh → done. No RPC.
                if (isStudentsCacheFresh(cached)) return;
                // Stale → refresh silently. Keep cached on screen.
                if (!isOffline) fetchStudents(institution, userId);
                return;
            }
        }

        // No cache → must fetch (only if online)
        if (isOffline) {
            // No cache, offline → empty state with offline error copy
            setStudents([]);
            setLoading(false);
            setError("offline");
            return;
        }

        setLoading(true);
        // If we don't have a user id yet, still try the fetch — it doesn't
        // need userId; caching just won't happen until userId resolves.
        if (userId) {
            fetchStudents(institution, userId);
        } else {
            // Fallback: fetch without caching (first render before auth resolves).
            (async () => {
                try {
                    const { data, error: err } = await supabase.rpc(
                        "get_school_students",
                        { p_institution: institution }
                    );
                    if (err) throw err;
                    const list: SchoolStudent[] = ((data ?? []) as any[]).map(
                        (s) => ({
                            userid: s.userid,
                            name: s.name || "Student",
                            avatar_url: s.avatar_url || null,
                            stars: Number(s.stars) || 0,
                            avg_score: Number(s.avg_score) || 0,
                            attempts: Number(s.attempts) || 0,
                        })
                    );
                    setStudents(list);
                } catch (e: any) {
                    setError(e?.message || "Could not load students");
                } finally {
                    setLoading(false);
                }
            })();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, school?.institution, userId]);

    // Retry handler for the error state
    const handleRetry = useCallback(() => {
        if (!school) return;
        setError(null);
        setLoading(true);
        if (userId && !isOffline) {
            fetchStudents(school.institution, userId);
        } else if (isOffline) {
            setLoading(false);
            setError("offline");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [school, userId, isOffline, fetchStudents]);

    if (!school) return null;
    const label = prettyLabel(school.institution, school.institution_label);

    return (
        <CenteredModal
            open={open}
            onClose={onClose}
            title={label}
            subtitle={
                loading
                    ? "Loading students…"
                    : `${students.length} student${students.length === 1 ? "" : "s"}${school.has_activity
                        ? ` · ${school.school_score.toFixed(1)}% avg`
                        : ""
                    } · rank #${school.rank}`
            }
            maxWidthClass="max-w-lg"
            maxHeight="86vh"
        >
            <div className="px-2 pb-4">
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-2">
                        <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Loading students…
                        </p>
                    </div>
                ) : error && students.length === 0 ? (
                    <div className="py-16 text-center px-4">
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {error === "offline"
                                ? "You're offline. Reconnect to load students."
                                : error}
                        </p>
                        {!isOffline && (
                            <button
                                onClick={handleRetry}
                                className="mt-3 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                            >
                                Try again
                            </button>
                        )}
                    </div>
                ) : students.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 gap-3 px-4">
                        <div className="w-12 h-12 rounded-full flex items-center justify-center bg-slate-100 dark:bg-white/[0.06]">
                            <UserX className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                        </div>
                        <p className="text-sm text-slate-500 dark:text-slate-400 text-center leading-relaxed">
                            No students registered for {label} yet.
                            <br />
                            Be the first — set your institution and take a quiz.
                        </p>
                    </div>
                ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                        {students.map((s, idx) => (
                            <li key={s.userid}>
                                <button
                                    onClick={() => onPickStudent(s.userid)}
                                    className="w-full flex items-center gap-3 px-2 py-3 text-left rounded-xl hover:bg-slate-50 dark:hover:bg-white/[0.03] active:bg-slate-100 dark:active:bg-white/[0.06] transition-colors"
                                >
                                    <span className="w-5 text-center text-[11px] font-bold text-slate-400 tabular-nums shrink-0">
                                        {idx + 1}
                                    </span>
                                    <UserAvatar
                                        src={s.avatar_url}
                                        name={s.name}
                                        size="md"
                                        alt={s.name}
                                        className="shrink-0 ring-1 ring-slate-200 dark:ring-white/10"
                                    />
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                            {s.name}
                                        </p>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 flex-wrap">
                                            <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                                            {s.stars} star{s.stars === 1 ? "" : "s"}
                                            {s.attempts > 0 && (
                                                <>
                                                    <span className="text-slate-300 dark:text-slate-600">
                                                        ·
                                                    </span>
                                                    {s.attempts} quiz
                                                    {s.attempts === 1 ? "" : "zes"}
                                                </>
                                            )}
                                            {s.attempts === 0 && (
                                                <>
                                                    <span className="text-slate-300 dark:text-slate-600">
                                                        ·
                                                    </span>
                                                    <span className="italic">
                                                        no activity yet
                                                    </span>
                                                </>
                                            )}
                                        </p>
                                    </div>
                                    {s.attempts > 0 && (
                                        <span className="shrink-0 text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                                            {s.avg_score.toFixed(1)}%
                                        </span>
                                    )}
                                    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}

                {!loading && !error && students.length > 0 && (
                    <div className="mt-3 px-2 flex items-center gap-1.5 justify-center">
                        <Trophy className="w-3 h-3 text-amber-500" />
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            Sorted by stars · then average score
                        </p>
                    </div>
                )}
            </div>
        </CenteredModal>
    );
}