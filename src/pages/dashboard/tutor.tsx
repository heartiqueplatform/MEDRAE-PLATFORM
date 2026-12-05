// src/pages/TutorDashboard.tsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useUser } from "@supabase/auth-helpers-react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "sonner";
import type { ProfileLite } from "@/pages/dashboard/tutor.session"
import { TUTOR_SNAPSHOTS, TUTOR_HYDRATED } from "@/pages/dashboard/tutor.session";

import {
  TutorHeader,
  TutorStatsRow,
  TutorDashboardSkeleton,
  ClassList,
  CreateClassSheet,
  SendAnnouncementSheet,
  AddStudentsCard,
  CohortStudentList,
  ConnectCards,
  type ClassRowData,
  type CohortStudent,
  type LinkedStudent,
} from "@/components/tutor";

import CohortAnnouncement from "@/components/tutor/CohortAnnouncement";
import DailyStatus from "@/components/DailyStatus";
import { TermsButton } from "@/components/ui/TermsButton";
import TutorQuickAction from "@/components/exams/TutorQuickAction";
import { TutorShare } from "@/components/exams/TutorShare";
import { UserProfileModal } from "@/components/UserProfileModal";

import { fetchWithDedupe, lsGet, lsSet, cacheInvalidate } from "@/lib/tutor/cache";
import { tap } from "@/lib/tutor/tap";

import { DailyDose } from "@/components/DailyDose";
import { UniversalMusicFab } from "@/components/UniversalMusicFab";
import { WorkbenchDailyBrief } from "@/components/workbench/WorkbenchDailyBrief";

// ---------------------------------------------------------------
// Types (server shapes)
// ---------------------------------------------------------------
interface RawLinkedRow {
  id: string;
  student_id: string;
  block: string;
  year: number;
  semester: number;
  profiles:
  | { name: string | null; username: string | null; avatar_url: string | null }
  | { name: string | null; username: string | null; avatar_url: string | null }[]
  | null;
}

interface TutorClass {
  id: string;
  tutor_id: string;
  block: string;
  year: number;
  semester: number;
  class_name: string | null;
  is_active: boolean;
  student_count?: number;
}


const PROFILE_TTL = 5 * 60 * 1000;
const CLASSES_TTL = 30 * 60 * 1000; // longer, so offline boot still has data
const LINKED_TTL = 30 * 60 * 1000;

// ---------------------------------------------------------------
// Network resilience
// ---------------------------------------------------------------
const NETWORK_TIMEOUT_MS = 8000;

function withTimeout<T>(p: PromiseLike<T> | Promise<T>, ms = NETWORK_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("network-timeout")), ms);
    Promise.resolve(p).then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

// Cache keys (localStorage, via lsGet/lsSet)
const K_PROFILE = (uid: string) => `profile:${uid}`;
const K_CLASSES = (uid: string) => `classes:${uid}`;
const K_LINKED = (uid: string) => `linked:${uid}`;

// ===============================================================
// PAGE
// ===============================================================
export default function TutorDashboard() {
  const user = useUser();
  const userId = user?.id ?? null;

  // Read the session snapshot synchronously so initial state is ready.
  const snapshot = userId ? TUTOR_SNAPSHOTS.get(userId) : undefined;
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [profile, setProfile] = useState<ProfileLite | null>(snapshot?.profile ?? null);
  const [streak, setStreak] = useState(snapshot?.streak ?? 0);
  const [bestStreak, setBestStreak] = useState(snapshot?.bestStreak ?? 0);

  const [classes, setClasses] = useState<ClassRowData[]>(snapshot?.classes ?? []);
  const [loadingClasses, setLoadingClasses] = useState(!snapshot);

  const [linked, setLinked] = useState<LinkedStudent[]>(snapshot?.linked ?? []);
  const [loadingLinked, setLoadingLinked] = useState(!snapshot);

  const [composeOpen, setComposeOpen] = useState(false);
  const [booting, setBooting] = useState(() => {
    if (!userId) return true;
    return !TUTOR_HYDRATED.has(userId) && !TUTOR_SNAPSHOTS.has(userId);
  });
  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ClassRowData | null>(null);
  const [announceClass, setAnnounceClass] = useState<ClassRowData | null>(null);
  const [openStudentId, setOpenStudentId] = useState<string | null>(null);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // ---------------------------------------------------------------
  // PROFILE + STREAK
  // ---------------------------------------------------------------
  const loadProfile = useCallback(async () => {
    if (!userId) return;
    const key = K_PROFILE(userId);
    const cached = lsGet<ProfileLite>(key, PROFILE_TTL);
    if (cached && mounted.current) setProfile(cached);

    try {
      const { data, error } = await withTimeout(
        supabase
          .from("profiles")
          .select("name, institution")
          .eq("user_id", userId)
          .single(),
      );
      if (error) throw error;
      const p = { name: data?.name ?? null, institution: data?.institution ?? null };
      if (mounted.current) setProfile(p);
      lsSet(key, p);
    } catch {
      /* non-fatal */
    }
  }, [userId]);

  const loadStreak = useCallback(async () => {
    if (!userId) return;
    try {
      const today = new Date().toISOString().split("T")[0];
      const { data } = await withTimeout(
        supabase
          .from("login_activity")
          .select("streak, best_streak, login_date")
          .eq("user_id", userId)
          .order("login_date", { ascending: false })
          .limit(1),
      );

      const last = data?.[0];
      let nextStreak = 1;
      let nextBest = 1;
      if (last) {
        const diff = Math.floor(
          (new Date(today).getTime() - new Date(last.login_date).getTime()) / 86400000,
        );
        if (diff === 0) {
          nextStreak = last.streak ?? 1;
          nextBest = last.best_streak ?? nextStreak;
        } else if (diff === 1) {
          nextStreak = (last.streak ?? 0) + 1;
          nextBest = Math.max(last.best_streak ?? 0, nextStreak);
        } else {
          nextStreak = 1;
          nextBest = last.best_streak ?? 1;
        }
      }

      if (mounted.current) {
        setStreak(nextStreak);
        setBestStreak(nextBest);
      }

      withTimeout(
        supabase.from("login_activity").upsert(
          { user_id: userId, login_date: today, streak: nextStreak, best_streak: nextBest },
          { onConflict: "user_id,login_date" },
        ),
      ).catch(() => { /* cosmetic */ });
    } catch {
      /* cosmetic */
    }
  }, [userId]);

  // ---------------------------------------------------------------
  // CLASSES + LINKED STUDENTS
  // ---------------------------------------------------------------
  const loadClasses = useCallback(async () => {
    if (!userId) return;
    setLoadingClasses(true);

    const key = K_CLASSES(userId);
    const cached = lsGet<ClassRowData[]>(key, CLASSES_TTL);
    if (cached && cached.length > 0 && mounted.current) setClasses(cached);

    try {
      const data = await fetchWithDedupe(
        `class:list:${userId}`,
        async () => {
          const { data: classRows, error } = await withTimeout(
            supabase
              .from("tutor_classes")
              .select("id, tutor_id, block, year, semester, class_name, is_active")
              .eq("tutor_id", userId)
              .eq("is_active", true)
              .order("year", { ascending: false })
              .order("semester", { ascending: false })
              .order("block", { ascending: true }),
          );
          if (error) throw error;

          const ids = (classRows ?? []).map((c) => c.id);
          const counts = new Map<string, number>();
          if (ids.length > 0) {
            const { data: links } = await withTimeout(
              supabase
                .from("tutor_students")
                .select("block, year, semester")
                .eq("tutor_id", userId),
            );
            for (const l of links ?? []) {
              const k = `b:${l.block}|y:${l.year}|s:${l.semester}`;
              counts.set(k, (counts.get(k) ?? 0) + 1);
            }
          }
          return (classRows ?? []).map<TutorClass>((c) => ({
            ...c,
            student_count: counts.get(`b:${c.block}|y:${c.year}|s:${c.semester}`) ?? 0,
          }));
        },
        PROFILE_TTL,
      );

      const mapped: ClassRowData[] = data.map((c) => ({
        id: c.id,
        block: c.block,
        year: c.year,
        semester: c.semester,
        class_name: c.class_name,
        student_count: c.student_count,
      }));

      if (mounted.current) setClasses(mapped);
      lsSet(key, mapped);
    } catch (e: any) {
      const hadCache = lsGet<ClassRowData[]>(key, CLASSES_TTL);
      if (!hadCache || hadCache.length === 0) {
        toast.error(
          e?.message === "network-timeout"
            ? "Network slow — showing saved data"
            : (e?.message ?? "Failed to load classes"),
        );
      }
    } finally {
      if (mounted.current) setLoadingClasses(false);
    }
  }, [userId]);

  const loadLinked = useCallback(async () => {
    if (!userId) return;
    setLoadingLinked(true);

    const key = K_LINKED(userId);
    const cached = lsGet<LinkedStudent[]>(key, LINKED_TTL);
    if (cached && cached.length > 0 && mounted.current) setLinked(cached);

    try {
      const { data, error } = await withTimeout(
        supabase
          .from("tutor_students")
          .select(
            `id, student_id, block, year, semester,
             profiles!tutor_students_student_id_fkey(name, username, avatar_url)`,
          )
          .eq("tutor_id", userId)
          .order("block", { ascending: true })
          .order("year", { ascending: true })
          .order("semester", { ascending: true }),
      );
      if (error) throw error;

      const flat: LinkedStudent[] = (data ?? []).map((r: RawLinkedRow) => {
        const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
        return {
          id: r.id,
          student_id: r.student_id,
          block: r.block,
          year: r.year,
          semester: r.semester,
          name: p?.name ?? null,
          username: p?.username ?? null,
          avatar_url: p?.avatar_url ?? null,
        };
      });

      if (mounted.current) setLinked(flat);
      lsSet(key, flat);
    } catch (e: any) {
      const hadCache = lsGet<LinkedStudent[]>(key, LINKED_TTL);
      if (!hadCache || hadCache.length === 0) {
        toast.error(
          e?.message === "network-timeout"
            ? "Network slow — showing saved students"
            : (e?.message ?? "Failed to load students"),
        );
      }
    } finally {
      if (mounted.current) setLoadingLinked(false);
    }
  }, [userId]);

  // ---------------------------------------------------------------
  // BOOT — first-time only; subsequent mounts refresh silently.
  // ---------------------------------------------------------------
  useEffect(() => {
    if (!userId) return;
    const isFirstBoot = !TUTOR_HYDRATED.has(userId);

    let alive = true;
    const hardStop = setTimeout(() => {
      if (alive && mounted.current && isFirstBoot) {
        if (!navigator.onLine) setOffline(true);
        setBooting(false);
        TUTOR_HYDRATED.add(userId);
      }
    }, NETWORK_TIMEOUT_MS + 2000);

    (async () => {
      await Promise.allSettled([withTimeout(loadProfile()), withTimeout(loadStreak())]);
      if (!alive) return;

      await Promise.allSettled([withTimeout(loadClasses()), withTimeout(loadLinked())]);

      if (alive && mounted.current) {
        if (!navigator.onLine) setOffline(true);
        if (isFirstBoot) {
          setBooting(false);
          TUTOR_HYDRATED.add(userId);
        }
        clearTimeout(hardStop);
      }
    })();

    return () => {
      alive = false;
      clearTimeout(hardStop);
    };
  }, [userId, loadProfile, loadStreak, loadClasses, loadLinked]);

  // ---------------------------------------------------------------
  // KEEP SESSION SNAPSHOT IN SYNC (for instant remounts)
  // ---------------------------------------------------------------
  useEffect(() => {
    if (!userId) return;
    TUTOR_SNAPSHOTS.set(userId, {
      profile,
      streak,
      bestStreak,
      classes,
      linked,
      savedAt: Date.now(),
    });
  }, [userId, profile, streak, bestStreak, classes, linked]);

  // ---------------------------------------------------------------
  // ONLINE / OFFLINE RECOVERY
  // ---------------------------------------------------------------
  useEffect(() => {
    if (typeof window === "undefined") return;

    const goOnline = () => {
      setOffline(false);
      Promise.allSettled([
        withTimeout(loadProfile()),
        withTimeout(loadStreak()),
        withTimeout(loadClasses()),
        withTimeout(loadLinked()),
      ]);
    };
    const goOffline = () => setOffline(true);

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    if (!navigator.onLine) setOffline(true);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [loadProfile, loadStreak, loadClasses, loadLinked]);

  // ---------------------------------------------------------------
  // CLEAR SNAPSHOT WHEN USER CHANGES
  // ---------------------------------------------------------------
  const prevUserRef = useRef<string | null>(userId);
  useEffect(() => {
    if (prevUserRef.current && prevUserRef.current !== userId) {
      TUTOR_SNAPSHOTS.delete(prevUserRef.current);
      TUTOR_HYDRATED.delete(prevUserRef.current);
    }
    prevUserRef.current = userId;
  }, [userId]);

  // ---------------------------------------------------------------
  // DERIVED
  // ---------------------------------------------------------------
  const membershipByClass = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const c of classes) {
      const key = `b:${c.block}|y:${c.year}|s:${c.semester}`;
      const set = new Set<string>();
      for (const s of linked) {
        if (`b:${s.block}|y:${s.year}|s:${s.semester}` === key) set.add(s.student_id);
      }
      m.set(c.id, set);
    }
    return m;
  }, [classes, linked]);

  const totalStudents = linked.length;

  // ---------------------------------------------------------------
  // ACTIONS
  // ---------------------------------------------------------------
  const refreshAfterMutation = useCallback(async () => {
    cacheInvalidate("class:");
    await Promise.allSettled([withTimeout(loadClasses()), withTimeout(loadLinked())]);
  }, [loadClasses, loadLinked]);

  const handleDeleteClass = useCallback(
    async (cls: ClassRowData) => {
      const prevClasses = classes;
      const prevLinked = linked;

      setClasses((c) => c.filter((x) => x.id !== cls.id));
      setLinked((l) =>
        l.filter(
          (s) => !(s.block === cls.block && s.year === cls.year && s.semester === cls.semester),
        ),
      );

      try {
        await withTimeout(
          supabase
            .from("tutor_students")
            .delete()
            .eq("tutor_id", userId)
            .eq("block", cls.block)
            .eq("year", cls.year)
            .eq("semester", cls.semester),
        );

        const { error } = await withTimeout(
          supabase.from("tutor_classes").delete().eq("id", cls.id).eq("tutor_id", userId),
        );
        if (error) throw error;

        cacheInvalidate("class:");
        toast.success("Class deleted");
      } catch (e: any) {
        if (mounted.current) { setClasses(prevClasses); setLinked(prevLinked); }
        toast.error(e?.message ?? "Failed to delete");
      }
    },
    [classes, linked, userId],
  );

  const handleRemoveStudent = useCallback(
    async (student: CohortStudent) => {
      const prev = linked;
      setLinked((l) => l.filter((s) => s.student_id !== student.student_id));
      try {
        const { error } = await withTimeout(
          supabase
            .from("tutor_students")
            .delete()
            .eq("tutor_id", userId)
            .eq("student_id", student.student_id),
        );
        if (error) throw error;

        cacheInvalidate("class:");
        toast.success("Student removed");
        loadClasses();
      } catch (e: any) {
        if (mounted.current) setLinked(prev);
        toast.error(e?.message ?? "Failed to remove");
      }
    },
    [linked, userId, loadClasses],
  );

  // ---------------------------------------------------------------
  // RENDER
  // ---------------------------------------------------------------
  if (!userId) return <TutorDashboardSkeleton />;
  if (booting) return <TutorDashboardSkeleton />;

  return (
    <div className="min-h-screen bg-transparent">
      <TutorHeader
        name={profile?.name ?? "Tutor"}
        classCount={classes.length}
        studentCount={totalStudents}
        streak={streak}
      />

      <main className="max-w-3xl mx-auto px-2 py-2 space-y-2 pb-24">
        {offline && (
          <div className="mb-2 flex items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[12px] leading-snug text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/20">
            <span className="mt-0.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
            <span>
              You're offline — showing saved data. Some details may be out of date.{" "}
              <button
                onClick={() => {
                  Promise.allSettled([
                    withTimeout(loadProfile()),
                    withTimeout(loadStreak()),
                    withTimeout(loadClasses()),
                    withTimeout(loadLinked()),
                  ]);
                }}
                className="underline underline-offset-2 hover:no-underline"
              >
                Retry
              </button>
            </span>
          </div>
        )}

        <TutorStatsRow streak={streak} bestStreak={bestStreak} studentCount={totalStudents} />
        <WorkbenchDailyBrief />
        <TutorQuickAction />
        <TutorShare />

        <ClassList
          classes={classes}
          loading={loadingClasses}
          onNew={() => { setEditing(null); setCreateOpen(true); }}
          onMessage={(c) => { setAnnounceClass(c); tap(); }}
          onEdit={(c) => { setEditing(c); setCreateOpen(true); }}
          onDelete={handleDeleteClass}
        />

        <AddStudentsCard
          tutorId={userId}
          institution={profile?.institution ?? null}
          classes={classes}
          membershipByClass={membershipByClass}
          onInstitutionChanged={() => { loadProfile(); refreshAfterMutation(); }}
          onAdded={refreshAfterMutation}
        />

        <CohortStudentList
          linked={linked}
          loading={loadingLinked}
          onOpenStudent={(s) => { tap(); setOpenStudentId(s.student_id); }}
          onRemoveStudent={handleRemoveStudent}
        />

        <CohortAnnouncement
          linkedStudents={linked.map((l) => ({
            student_id: l.student_id,
            block: l.block,
            year: l.year,
            semester: l.semester,
            profiles: { name: l.name, username: l.username },
          }))}
          onCompose={() => { tap(); setComposeOpen(true); }}
        />
        <DailyDose onOpenPlayer={() => (window as any).__studifyOpen?.()} />
        <DailyStatus />
        <ConnectCards />

        <TermsButton />
      </main>

      {/* ─────────────────── SHEETS ─────────────────── */}
      <CreateClassSheet
        open={createOpen}
        tutorId={userId}
        editing={editing}
        onClose={() => { setCreateOpen(false); setEditing(null); }}
        onSaved={refreshAfterMutation}
      />

      <SendAnnouncementSheet
        open={!!announceClass || composeOpen}
        tutorId={userId}
        cls={announceClass}
        classes={classes}
        onClose={() => { setAnnounceClass(null); setComposeOpen(false); }}
        onSent={() => { /* toast in sheet */ }}
      />

      <UserProfileModal userId={openStudentId} onClose={() => setOpenStudentId(null)} />
      <UniversalMusicFab scrollRef={mainScrollRef} />

    </div>
  );
}