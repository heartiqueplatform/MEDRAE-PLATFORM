// src/pages/CandidateInfo.tsx
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import {
  User,
  School,
  BookOpen,
  Fingerprint,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  WifiOff,
} from "lucide-react";
import { playSound } from "@/lib/soundManager";
import { haptic } from "@/lib/haptics";
import { useAuth } from "@/context/AuthProvider";
import { useConnectivity } from "@/context/ConnectivityContext";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

const tap = () => {
  try {
    playSound("ui-tap");
  } catch {
    /* audio blocked — ignore */
  }
  try {
    haptic(12);
  } catch {
    /* haptic unavailable — ignore */
  }
};

const CACHE_VERSION = "v1";
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 min fresh window
const CACHE_HARD_STALE_MS = 60 * 60 * 1000; // 1 hr hard stale

type CandidateInfo = {
  user_id: string;
  name?: string | null;
  institution?: string | null;
  course?: string | null;
  block?: string | null;
  nck_number?: string | null;
  role?: string | null;
};

type CacheEntry = {
  data: CandidateInfo;
  fetchedAt: number;
};

const cacheKey = (userId: string) => `candidateInfo_${CACHE_VERSION}:${userId}`;

function readCache(userId: string): CacheEntry | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.fetchedAt !== "number" ||
      !parsed.data ||
      typeof parsed.data !== "object" ||
      parsed.data.user_id !== userId
    ) {
      return null;
    }
    if (Date.now() - parsed.fetchedAt > CACHE_HARD_STALE_MS) return null;
    return parsed as CacheEntry;
  } catch {
    return null;
  }
}

function writeCache(userId: string, data: CandidateInfo): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    const entry: CacheEntry = { data, fetchedAt: Date.now() };
    localStorage.setItem(cacheKey(userId), JSON.stringify(entry));
  } catch {
    /* quota / private mode — ignore */
  }
}

function isFresh(entry: CacheEntry | null): boolean {
  if (!entry) return false;
  return Date.now() - entry.fetchedAt < CACHE_TTL_MS;
}

// Module-level in-flight dedupe keyed by userId
const inflight = new Map<string, Promise<CandidateInfo | null>>();

function fetchCandidateInfo(userId: string): Promise<CandidateInfo | null> {
  const existing = inflight.get(userId);
  if (existing) return existing;

  const p = (async (): Promise<CandidateInfo | null> => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id, name, institution, course, block, nck_number, role")
        .eq("user_id", userId)
        .single();

      if (error) {
        console.error("[CandidateInfo] fetch failed:", error.message);
        return null;
      }
      if (!data) return null;
      const normalized: CandidateInfo = {
        user_id: data.user_id ?? userId,
        name: data.name ?? null,
        institution: data.institution ?? null,
        course: data.course ?? null,
        block: data.block ?? null,
        nck_number: data.nck_number ?? null,
        role: data.role ?? null,
      };
      writeCache(userId, normalized);
      return normalized;
    } catch (err: any) {
      console.error("[CandidateInfo] unexpected error:", err?.message);
      return null;
    } finally {
      inflight.delete(userId);
    }
  })();

  inflight.set(userId, p);
  return p;
}

/* ------------------------------------------------------------------ */
/*  Page                                                               */
/* ------------------------------------------------------------------ */

export default function CandidateInfo() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isOnline } = useConnectivity();

  const [loading, setLoading] = useState(true);
  const [userData, setUserData] = useState<CandidateInfo | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(
    async (opts?: { force?: boolean }) => {
      const uid = user?.id;
      if (!uid) {
        // No auth user — cannot load. Show failed state, not skeleton.
        if (aliveRef.current) {
          setLoading(false);
          setLoadFailed(true);
        }
        return;
      }

      // 1) Cache-first: render immediately if we have a valid cache
      const cached = readCache(uid);
      if (cached && !opts?.force) {
        if (aliveRef.current) {
          setUserData(cached.data);
          setLoading(false);
          setLoadFailed(false);
        }
        if (isFresh(cached)) return; // fresh → zero network
        if (!isOnline) return; // stale + offline → keep cache
      }

      // 2) Offline with no cache → show offline state, don't hang on skeleton
      if (!isOnline) {
        if (aliveRef.current) {
          setLoading(false);
          if (!cached) setLoadFailed(true);
        }
        return;
      }

      // 3) Network fetch (deduped at module level)
      const data = await fetchCandidateInfo(uid);
      if (!aliveRef.current) return;
      if (data) {
        setUserData(data);
        setLoadFailed(false);
      } else if (!cached) {
        // No cache and fetch failed → show failed state
        setLoadFailed(true);
      }
      // If we had a cached value and fetch failed, keep showing cache.
      setLoading(false);
    },
    [user?.id, isOnline]
  );

  useEffect(() => {
    load();
  }, [load]);

  const handleStart = () => {
    tap();
    navigate("/quiz-simulation/instructions");
  };

  const handleBack = () => {
    tap();
    const role = userData?.role?.toLowerCase?.() ?? "";
    if (role === "tutor") {
      navigate("/dashboard/tutor", { replace: true });
    } else if (role === "staff") {
      navigate("/dashboard/staff", { replace: true });
    } else {
      navigate("/dashboard/student", { replace: true });
    }
  };

  const handleRetry = () => {
    tap();
    setLoading(true);
    setLoadFailed(false);
    load({ force: true });
  };

  /* ── Loading ───────────────────────────────────────── */
  if (loading && !userData) {
    return (
      <div className="fixed inset-0 flex flex-col bg-slate-50 dark:bg-[#0d1117]">
        <Header onBack={handleBack} />
        <main
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar"
          role="status"
          aria-label="Loading candidate information"
        >
          <div className="w-full max-w-md mx-auto px-4 pt-5 pb-4 space-y-2">
            <div className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-3 animate-pulse">
              <div className="h-12 w-12 rounded-xl bg-slate-100 dark:bg-white/[0.06] mx-auto" />
              <div className="h-4 w-2/3 rounded bg-slate-100 dark:bg-white/[0.06] mx-auto" />
              <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-white/[0.06] mx-auto" />
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#161b22] p-4 space-y-2 animate-pulse">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-11 rounded-xl bg-slate-100 dark:bg-white/[0.06]"
                />
              ))}
            </div>

            <div className="h-7 w-40 rounded-full bg-slate-100 dark:bg-white/[0.06] mx-auto animate-pulse" />
          </div>
        </main>
      </div>
    );
  }

  /* ── Failed / not found ────────────────────────────── */
  if (!userData) {
    const offlineNoCache = !isOnline && !readCache(user?.id ?? "");
    return (
      <div className="fixed inset-0 flex flex-col bg-slate-50 dark:bg-[#0d1117]">
        <Header onBack={handleBack} />
        <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
          <div className="flex flex-col items-center justify-center pt-20 pb-16 px-6 text-center">
            <div
              className={`h-14 w-14 rounded-full flex items-center justify-center mb-3 ${offlineNoCache
                ? "bg-slate-100 dark:bg-white/[0.06]"
                : "bg-rose-50 dark:bg-rose-400/10"
                }`}
            >
              {offlineNoCache ? (
                <WifiOff className="h-6 w-6 text-slate-500 dark:text-slate-400" />
              ) : (
                <AlertCircle className="h-6 w-6 text-rose-600 dark:text-rose-400" />
              )}
            </div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {offlineNoCache ? "You're offline" : "Data sync failed"}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[240px] leading-snug">
              {offlineNoCache
                ? "Connect to the internet to load your candidate profile."
                : "Could not load your candidate profile."}
            </p>
            <button
              onClick={handleRetry}
              disabled={!isOnline}
              className="mt-4 h-10 px-4 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-[12px] font-bold active:scale-[0.97] transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ touchAction: "manipulation" }}
            >
              Retry sync
            </button>
          </div>
        </main>
      </div>
    );
  }

  /* ── Ready ─────────────────────────────────────────── */
  return (
    <div className="fixed inset-0 flex flex-col bg-slate-50 dark:bg-[#0d1117]">
      <Header onBack={handleBack} />

      <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-md mx-auto px-4 pt-5 pb-8 space-y-3 safe-bottom">
          <section className="rounded-2xl bg-white dark:bg-[#161b22] p-4 text-center space-y-3">
            <div className="h-12 w-12 rounded-xl bg-blue-50 dark:bg-blue-400/10 flex items-center justify-center mx-auto">
              <ShieldCheck className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 leading-none mb-1">
                Step 1 of 3
              </p>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                Identity verification
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                Confirm your profile to begin the simulation.
              </p>
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#161b22] p-3 space-y-2">
            <InfoField
              icon={<User className="h-3.5 w-3.5" />}
              iconTone="blue"
              label="Candidate name"
              value={userData.name}
            />
            <InfoField
              icon={<School className="h-3.5 w-3.5" />}
              iconTone="slate"
              label="Institution"
              value={userData.institution}
            />
            <InfoField
              icon={<BookOpen className="h-3.5 w-3.5" />}
              iconTone="slate"
              label="Program"
              value={userData.course}
            />
            <InfoField
              icon={<Fingerprint className="h-3.5 w-3.5" />}
              iconTone="slate"
              label="Block"
              value={userData.block}
            />
            <InfoField
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              iconTone="emerald"
              label="NCK number"
              value={userData.nck_number}
              highlight
            />
          </section>

          <div className="flex justify-center pt-1">
            <span className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
              </span>
              Identity confirmed · Ready
            </span>
          </div>

          <div className="pt-2">
            <button
              onClick={handleStart}
              className="w-full h-11 rounded-xl bg-blue-600 text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform"
              style={{ touchAction: "manipulation" }}
            >
              Confirm & continue
              <ArrowRight className="h-4 w-4" />
            </button>
            <p className="text-center text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500 mt-2">
              Secure exam environment
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Header (memoized — no re-render on parent state changes)          */
/* ------------------------------------------------------------------ */

const Header = memo(function Header({ onBack }: { onBack: () => void }) {
  return (
    <header className="shrink-0 flex items-center gap-2 px-2 h-14 bg-white dark:bg-[#0d1117] border-0 z-30 safe-top mb-3">
      <button
        onClick={onBack}
        aria-label="Go back to dashboard"
        className="h-10 w-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-white/5"
        style={{ touchAction: "manipulation" }}
      >
        <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
      </button>
      <div className="flex-1 min-w-0">
        <h1 className="text-base font-bold leading-tight truncate text-slate-900 dark:text-white">
          Candidate info
        </h1>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate">
          Verify your profile
        </p>
      </div>
    </header>
  );
});

/* ------------------------------------------------------------------ */
/*  InfoField (memoized)                                              */
/* ------------------------------------------------------------------ */

const InfoField = memo(function InfoField({
  icon,
  iconTone,
  label,
  value,
  highlight = false,
}: {
  icon: React.ReactNode;
  iconTone: "blue" | "slate" | "emerald";
  label: string;
  value?: string | null;
  highlight?: boolean;
}) {
  const toneClass = {
    blue: "text-blue-600 dark:text-blue-400",
    slate: "text-slate-400 dark:text-slate-500",
    emerald: "text-emerald-600 dark:text-emerald-400",
  }[iconTone];

  return (
    <div className="flex items-center gap-2.5 px-1 py-1">
      <div className={`shrink-0 ${toneClass}`}>{icon}</div>

      <p className="shrink-0 w-[90px] text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-tight">
        {label}
      </p>

      <div
        className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-[12px] font-bold truncate tabular-nums ${highlight
          ? "bg-blue-50 dark:bg-blue-400/10 text-blue-700 dark:text-blue-300"
          : "bg-slate-50 dark:bg-[#0d1117] text-slate-700 dark:text-slate-200"
          }`}
      >
        {value || "Not recorded"}
      </div>
    </div>
  );
});