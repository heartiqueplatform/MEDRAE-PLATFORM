// src/pages/MedraeQuizzes.tsx
"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  Card, CardContent, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  BookOpen, ChevronRight, ChevronLeft,
  ClipboardCheck, Sparkles, Search, RefreshCw,
  HelpCircle, GraduationCap, Stethoscope,
  FileText, Globe, Bookmark, TicketPercent, Shuffle, Compass,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useUnitQuestionCount } from "@/hooks/useUnitQuestionCount";
import { useAuth } from "@/context/AuthProvider";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { motion, AnimatePresence } from "framer-motion";
import { TermsButton } from "@/components/ui/TermsButton";
import { useUnits, Unit, PaperData, Curriculum } from "../hooks/useUnits";
import {
  getCachedPremium,
  resolveSubscription,
  subscribeToSubscription,
} from "@/lib/subscription";
import { useQuizEngagement } from "@/hooks/useQuizEngagement";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { LastMinuteCard } from "@/components/last-minute/LastMinuteCard";
import { FloatingCategoryButton } from "@/components/MedraeQuizzes/FloatingCategoryButton";
import { EmptyState } from "@/components/MedraeQuizzes/EmptyState";
import { QuizContributionCard } from "@/components/MedraeQuizzes/QuizContributionCard";
import { UserProfileModal } from "@/components/UserProfileModal";
import { useConnectivity } from "@/context/ConnectivityContext";
import { CurriculumSelector } from "@/components/MedraeQuizzes/CurriculumSelector";
import { QuizSkeleton, QuizOffline } from "@/components/MedraeQuizzes/QuizSkeleton";
import { UnitCard } from "@/components/MedraeQuizzes/UnitCard";
import { UnitDetailsModal } from "@/components/MedraeQuizzes/UnitDetailsModal";
import { type CategoryType } from "@/components/MedraeQuizzes/shared";
import { QuizSearchModal } from "@/components/MedraeQuizzes/QuizSearchModal";
import { haptic } from "@/lib/haptics";
import { FloatingContributeButton } from "@/components/MedraeQuizzes/FloatingContributeButton";

// ═══════════════════════════════════════════════════════════
// LOCAL MIRROR — user-scoped
// ═══════════════════════════════════════════════════════════
const LEGACY_MIRROR_KEY = "quiz_local_mirror_v1";
const mirrorKeyFor = (userId: string) => `quiz_local_mirror_v1:${userId}`;

type LocalMirror = Record<
  string,
  { bookmarked?: boolean; rating?: number; difficultyVote?: "easy" | "ok" | "hard" }
>;

function deleteLegacyMirrorOnce() {
  if (typeof window === "undefined") return;
  try {
    if (localStorage.getItem(LEGACY_MIRROR_KEY) !== null) {
      localStorage.removeItem(LEGACY_MIRROR_KEY);
    }
  } catch { /* ignore */ }
}

function readLocalMirror(userId: string | null): LocalMirror {
  if (typeof window === "undefined") return {};
  if (!userId) return {};
  deleteLegacyMirrorOnce();
  try {
    const raw = localStorage.getItem(mirrorKeyFor(userId));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalMirror(userId: string | null, patch: LocalMirror) {
  if (typeof window === "undefined") return;
  if (!userId) return;
  try {
    const key = mirrorKeyFor(userId);
    const raw = localStorage.getItem(key);
    const current: LocalMirror = raw ? JSON.parse(raw) : {};
    const merged: LocalMirror = { ...current };
    for (const [k, v] of Object.entries(patch)) {
      merged[k] = { ...(current[k] ?? {}), ...v };
    }
    localStorage.setItem(key, JSON.stringify(merged));
  } catch { /* ignore */ }
}

// Free units cache — global (not user-specific), persisted lastFetch
const FREE_UNITS_CACHE_KEY = "freeUnits";
const FREE_UNITS_TTL = 24 * 60 * 60 * 1000;        // 24h fresh window
const FREE_UNITS_MIN_INTERVAL = 60 * 60 * 1000;    // 1h minimum between forced attempts
let freeUnitsFetchInProgress = false;

type FreeUnitsEnvelope = {
  data: string[];
  timestamp: number;
  lastFetch: number;
};

function readFreeUnitsEnvelope(): FreeUnitsEnvelope | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(FREE_UNITS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data)) return null;
    return {
      data: parsed.data,
      timestamp: Number(parsed.timestamp ?? 0),
      lastFetch: Number(parsed.lastFetch ?? parsed.timestamp ?? 0),
    };
  } catch {
    return null;
  }
}

const getCachedFreeUnits = (): string[] | null => {
  const env = readFreeUnitsEnvelope();
  if (!env) return null;
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  if (offline || Date.now() - env.timestamp < FREE_UNITS_TTL) return env.data;
  return null;
};

const setCachedFreeUnits = (data: string[]) => {
  try {
    const env: FreeUnitsEnvelope = {
      data,
      timestamp: Date.now(),
      lastFetch: Date.now(),
    };
    localStorage.setItem(FREE_UNITS_CACHE_KEY, JSON.stringify(env));
  } catch { /* ignore */ }
};

// ── Popup ──
const PopupMessage = ({
  message,
  onClose,
  isError = false,
}: {
  message: string;
  onClose: () => void;
  isError?: boolean;
}) => (
  <motion.div
    initial={{ opacity: 0, y: -20, x: 20, scale: 0.9 }}
    animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
    exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
    className={`fixed top-6 right-6 z-[100] flex items-center gap-3 px-5 py-4 rounded-2xl shadow-2xl border-2 backdrop-blur-md
      ${isError
        ? "bg-red-50/90 border-red-200 text-red-800"
        : "bg-white/90 border-blue-100 text-blue-900 dark:bg-gray-900/90 dark:border-blue-900/50 dark:text-blue-100"}`}
  >
    <div className={`p-2 rounded-xl ${isError ? "bg-red-100" : "bg-blue-50 dark:bg-blue-900/30"}`}>
      {isError
        ? <HelpCircle className="w-5 h-5 text-red-600" />
        : <Sparkles className="w-5 h-5 text-blue-500 animate-pulse" />}
    </div>
    <div className="flex flex-col">
      <p className="text-sm font-bold leading-tight">{isError ? "Oopsie!" : "All Synced!"}</p>
      <p className="text-xs font-medium opacity-80 mt-0.5">{message}</p>
    </div>
    <button
      onClick={onClose}
      className="ml-2 p-1 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
    >
      <ChevronRight className="w-4 h-4 rotate-90 opacity-50" />
    </button>
    <div className={`absolute -top-1 -left-1 w-3 h-3 rounded-full ${isError ? "bg-red-400" : "bg-blue-400"} animate-ping opacity-40`} />
  </motion.div>
);

// ── BubblePop ──
function BubblePop({ color = "#F59E0B", emoji }: { color?: string; emoji?: string }) {
  const particles = Array.from({ length: 6 });
  return (
    <span className="pointer-events-none absolute inset-0 overflow-visible z-20">
      {particles.map((_, i) => {
        const angle = (i / particles.length) * Math.PI * 2;
        const dist = 18 + (i % 3) * 4;
        const x = Math.cos(angle) * dist;
        const y = Math.sin(angle) * dist;
        return (
          <motion.span
            key={i}
            initial={{ opacity: 1, x: 0, y: 0, scale: 0.5 }}
            animate={{ opacity: 0, x, y, scale: 1.3 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] leading-none"
            style={{ color }}
          >
            {emoji ?? "•"}
          </motion.span>
        );
      })}
      <motion.span
        initial={{ opacity: 0.5, scale: 0.4 }}
        animate={{ opacity: 0, scale: 1.5 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full"
        style={{ background: color, opacity: 0.35 }}
      />
    </span>
  );
}

// ── Stories (data only) ──
const CATEGORY_STORIES: {
  id: CategoryType;
  label: string;
  avatar: string;
  ring: string;
  icon: React.ElementType;
}[] = [
    { id: "all", label: "All Units", avatar: "/pwaa-512x512.png", ring: "ring-gray-500", icon: BookOpen },
    { id: "saved", label: "Saved", avatar: "/pwaa-512x512.png", ring: "ring-emerald-500", icon: Bookmark },
    { id: "paper1", label: "Paper 1", avatar: "/indexbackground5.jpg", ring: "ring-amber-500", icon: GraduationCap },
    { id: "paper2", label: "Paper 2", avatar: "/background05.jpg", ring: "ring-blue-500", icon: FileText },
    { id: "practice", label: "Practice", avatar: "/high4.png", ring: "ring-emerald-500", icon: ClipboardCheck },
    { id: "medical", label: "Medical", avatar: "/pwaa-512x512.png", ring: "ring-rose-500", icon: Stethoscope },
    { id: "fun", label: "Fun", avatar: "/pwaa-512x512.png", ring: "ring-sky-500", icon: Sparkles },
    { id: "nclex", label: "NCLEX", avatar: "/pwaa-512x512.png", ring: "ring-purple-500", icon: Globe },
    { id: "help", label: "Help", avatar: "/pwaa-512x512.png", ring: "ring-yellow-500", icon: HelpCircle },
  ];

const CATEGORY_DESCRIPTIONS: Record<CategoryType, string> = {
  all: "View all available quizzes",
  saved: "Quizzes you bookmarked for later",
  paper1: "Core Nursing Fundamentals & Foundation Units",
  paper2: "Leadership, Research & Community Health",
  practice: "Full-length mock exams for readiness evaluation",
  medical: "Condition-specific quizzes - Hypertension, Diabetes & more",
  fun: "Take a break with nursing riddles & brain teasers",
  nclex: "International nursing standards (Coming Soon)",
  help: "Study guides, exam tips & how to make the most of each unit",
};

const CURRICULUM_STORAGE_KEY = "medrae_curriculum";

export function MedraeQuizzes() {
  // ✅ Auth from AuthProvider — the only approved source.
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [isPremium, setIsPremium] = useState<boolean>(
    () => getCachedPremium(userId) ?? false
  );
  const navigate = useNavigate();
  const home = useHomeRoute();
  const { isOnline } = useConnectivity();
  const [showHelp, setShowHelp] = useState(false);

  const [freeUnits, setFreeUnits] = useState<string[]>(
    () => getCachedFreeUnits() || []
  );
  const [activeCategory, setActiveCategory] = useState<CategoryType>("all");
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(null);
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [curriculum, setCurriculum] = useState<Curriculum>(() => {
    if (typeof window === "undefined") return "KRCHN";
    const stored = localStorage.getItem(CURRICULUM_STORAGE_KEY);
    return stored === "BSN" || stored === "KRCHN" || stored === "all" ? stored : "KRCHN";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try { localStorage.setItem(CURRICULUM_STORAGE_KEY, curriculum); } catch { }
  }, [curriculum]);

  const contentRef = useRef<HTMLDivElement | null>(null);

  const handleCurriculumChange = useCallback((next: Curriculum) => {
    playSound("tap");
    haptic(20);
    setCurriculum(next);
    contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleCreatorSelect = useCallback((id: string) => setSelectedCreatorId(id), []);
  const handleCreatorModalClose = useCallback(() => setSelectedCreatorId(null), []);

  const { papers, loading: unitsLoading, refreshUnits } = useUnits(curriculum);
  const { data: unitCounts, refreshCounts } = useUnitQuestionCount();

  const [refreshing, setRefreshing] = useState(false);
  const refreshInFlightRef = useRef(false);
  const [popup, setPopup] = useState<string | null>(null);
  const [popupError, setPopupError] = useState(false);
  const isMounted = useRef(true);

  // Popup auto-dismiss (4s) with cleanup.
  useEffect(() => {
    if (!popup) return;
    const t = setTimeout(() => setPopup(null), 4000);
    return () => clearTimeout(t);
  }, [popup]);

  const handleBack = useCallback(() => {
    playSound("tap");
    haptic(20);
    if (activeCategory !== "all") {
      setActiveCategory("all");
      contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    navigate(home, { replace: true });
  }, [navigate, home, activeCategory]);

  const {
    version: engagementVersion, hydrateStats, hydrateUserState,
    reportStart, rateQuiz, toggleBookmark, reportShare, voteDifficulty,
    getStats, getUserState,
  } = useQuizEngagement();

  // User-scoped local mirror. Re-read when the user changes (logout/login).
  const [mirror, setMirror] = useState<LocalMirror>(() => readLocalMirror(userId));
  useEffect(() => {
    setMirror(readLocalMirror(userId));
  }, [userId]);

  const [bubbleKey, setBubbleKey] = useState<string | null>(null);
  const [difficultyBubble, setDifficultyBubble] = useState<string | null>(null);

  useEffect(() => {
    if (!difficultyBubble) return;
    const t = setTimeout(() => setDifficultyBubble(null), 700);
    return () => clearTimeout(t);
  }, [difficultyBubble]);
  useEffect(() => {
    if (!bubbleKey) return;
    const t = setTimeout(() => setBubbleKey(null), 600);
    return () => clearTimeout(t);
  }, [bubbleKey]);

  const patchMirror = useCallback(
    (id: string, patch: LocalMirror[string]) => {
      setMirror((prev) => {
        const next = { ...prev, [id]: { ...(prev[id] ?? {}), ...patch } };
        writeLocalMirror(userId, next);
        return next;
      });
    },
    [userId]
  );

  const withLocal = useCallback(
    (id: string) => {
      const m = mirror[id] ?? {};
      const server = getUserState(id);
      return {
        bookmarked: m.bookmarked ?? server.bookmarked,
        rating: m.rating ?? server.rating,
        difficultyVote: m.difficultyVote ?? server.difficultyVote,
        startedAt: server.startedAt,
        completedAt: server.completedAt,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mirror, getUserState, engagementVersion]
  );

  const savedCount = useMemo(() => {
    if (!papers.length) return 0;
    let n = 0;
    papers.forEach((p) =>
      p.units.forEach((u) => {
        if (u.id && withLocal(u.id).bookmarked) n++;
      })
    );
    return n;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [papers, mirror, engagementVersion]);

  const allQuizIds = useMemo(() => {
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const ids: string[] = [];
    papers.forEach((p) =>
      p.units.forEach((u) => {
        if (u.id && UUID_RE.test(u.id)) ids.push(u.id);
      })
    );
    return ids;
  }, [papers]);

  // ✅ Stable key so a papers identity change with the same ids does NOT
  //    re-run hydrateStats/hydrateUserState.
  const allQuizIdsKey = useMemo(() => allQuizIds.join(","), [allQuizIds]);

  useEffect(() => {
    if (!allQuizIdsKey) return;
    const ids = allQuizIdsKey.split(",");
    hydrateStats(ids);
    hydrateUserState(ids);
  }, [allQuizIdsKey, hydrateStats, hydrateUserState]);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  // ── Subscription: cache-first, then rely on subscription.ts's own
  //    global online/visibility/focus/interval refresher via pub/sub.
  //    No page-level `online` listener — that was a duplicate request source.
  const fetchSubscription = useCallback(async () => {
    if (!userId) return;
    const cached = getCachedPremium(userId);
    if (cached !== null && isMounted.current) setIsPremium(cached);
    try {
      const snap = await resolveSubscription(userId);
      if (isMounted.current) setIsPremium(snap.isPremium);
    } catch {
      /* offline or failed — keep cached value */
    }
  }, [userId]);

  useEffect(() => {
    fetchSubscription();
  }, [fetchSubscription]);

  // Listen to the global subscription publisher instead of adding a
  // second `online` listener.
  useEffect(() => {
    if (!userId) return;
    const unsubscribe = subscribeToSubscription((snap) => {
      if (!isMounted.current) return;
      if (snap.userId && snap.userId !== userId) return;
      setIsPremium(snap.isPremium);
    });
    return unsubscribe;
  }, [userId]);

  // ── Free units: server-side filtered, offline-guarded, throttled
  const fetchFreeUnits = useCallback(async (force = false) => {
    // Cache-first
    const cached = getCachedFreeUnits();
    if (cached !== null && !force) {
      if (isMounted.current) setFreeUnits(cached);
      return;
    }
    // Offline with no cache → do not attempt a request.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (cached !== null && isMounted.current) setFreeUnits(cached);
      return;
    }
    // Throttle — persisted lastFetch so app restarts do not reset it.
    const env = readFreeUnitsEnvelope();
    const lastFetch = env?.lastFetch ?? 0;
    if (!force && Date.now() - lastFetch < FREE_UNITS_MIN_INTERVAL) {
      if (env && isMounted.current) setFreeUnits(env.data);
      return;
    }
    if (freeUnitsFetchInProgress) return;
    freeUnitsFetchInProgress = true;
    try {
      const { data } = await supabase
        .from("quizzes")
        .select("unit_code")
        .eq("is_active", true)
        .eq("is_free", true); // ✅ server-side filter — no full-table download
      if (data && isMounted.current) {
        const free = data
          .map((q) => q.unit_code?.trim())
          .filter(Boolean) as string[];
        setFreeUnits(free);
        setCachedFreeUnits(free);
      }
    } catch {
      const cachedFree = getCachedFreeUnits();
      if (cachedFree && isMounted.current) setFreeUnits(cachedFree);
    } finally {
      freeUnitsFetchInProgress = false;
    }
  }, []);

  useEffect(() => {
    fetchFreeUnits();
  }, [fetchFreeUnits]);

  const getQuestionCount = useCallback(
    (code: string) => {
      const unit = unitCounts?.find((u) => u.unit_code?.trim() === code.trim());
      return unit ? unit.count : 0;
    },
    [unitCounts]
  );

  const handleRefresh = async () => {
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    setRefreshing(true);
    setPopupError(false);
    try {
      await Promise.all([
        refreshCounts(),
        refreshUnits(),
        userId
          ? resolveSubscription(userId, { force: true }).then((snap) => {
            if (isMounted.current) setIsPremium(snap.isPremium);
          })
          : Promise.resolve(),
        fetchFreeUnits(true), // force
      ]);
      if (isMounted.current) {
        setPopup("All units and question counts have been refreshed successfully!");
      }
    } catch {
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      if (isMounted.current) {
        setPopupError(true);
        setPopup(
          offline
            ? "You're offline. Showing your saved data."
            : "Unable to refresh units. Please try again."
        );
      }
    } finally {
      refreshInFlightRef.current = false;
      if (isMounted.current) setRefreshing(false);
    }
  };

  const getFilteredUnitsForPaper = (units: Unit[], paperNumber: number) => {
    let filtered = units;
    if (activeCategory !== "all") {
      if (activeCategory === "saved")
        filtered = filtered.filter((unit) =>
          unit.id ? !!withLocal(unit.id).bookmarked : false
        );
      if (activeCategory === "paper1" && paperNumber !== 1 && paperNumber !== 5) return [];
      if (activeCategory === "paper2" && paperNumber !== 2) return [];
      if (activeCategory === "practice" && paperNumber !== 4) return [];
      if (activeCategory === "nclex" && paperNumber !== 99) return [];
      if (activeCategory === "medical" && paperNumber !== 5) return [];
      if (activeCategory === "fun" && paperNumber !== 1.5) return [];
      if (activeCategory === "help" && paperNumber !== 6) return [];
    }
    return filtered;
  };

  const shouldShowPaper = (paper: PaperData) =>
    getFilteredUnitsForPaper(paper.units, paper.paperNumber).length > 0;

  const getRandomUnit = () => {
    const list = papers.flatMap((p) => p.units).filter((u) => {
      if (activeCategory === "saved") return u.id ? !!withLocal(u.id).bookmarked : false;
      if (activeCategory === "paper1") return u.paperNumber === 1 || u.paperNumber === 5;
      if (activeCategory === "paper2") return u.paperNumber === 2;
      if (activeCategory === "practice") return u.paperNumber === 4;
      if (activeCategory === "nclex") return u.paperNumber === 99;
      if (activeCategory === "medical") return u.paperNumber === 5;
      if (activeCategory === "fun") return u.paperNumber === 1.5;
      if (activeCategory === "help") return u.paperNumber === 6;
      return true;
    });
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  };

  const getRecommendedUnit = () => {
    const past: string[] = JSON.parse(localStorage.getItem("submittedUnits") || "[]");
    const list = papers.flatMap((p) => p.units).filter((u) => {
      if (activeCategory === "saved") return u.id ? !!withLocal(u.id).bookmarked : false;
      if (activeCategory === "paper1") return u.paperNumber === 1 || u.paperNumber === 5;
      if (activeCategory === "paper2") return u.paperNumber === 2;
      if (activeCategory === "practice") return u.paperNumber === 4;
      if (activeCategory === "nclex") return u.paperNumber === 99;
      if (activeCategory === "medical") return u.paperNumber === 5;
      if (activeCategory === "fun") return u.paperNumber === 1.5;
      if (activeCategory === "help") return u.paperNumber === 6;
      return true;
    });
    if (past.length > 0) {
      const notCompleted = list.find((u) => !past.includes(u.code));
      if (notCompleted) return notCompleted;
    }
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  };

  // ✅ Distinct states: first-load vs loaded-empty vs offline-empty.
  const hasPapers = papers.length > 0;
  const showSkeleton = unitsLoading && !hasPapers && isOnline;
  const showOfflineEmpty = !isOnline && !hasPapers;
  const showLoadedEmpty = !unitsLoading && !hasPapers && isOnline;

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-background overflow-hidden">
      {/* Sticky top bar */}
      <header className="flex-shrink-0 w-full flex items-center gap-2 px-3 sm:px-6 py-2.5 sm:py-3
        border-b border-gray-100 dark:border-gray-800
        bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80
        z-30 safe-top">
        <button
          onClick={handleBack}
          aria-label="Go back"
          className="flex items-center justify-center h-10 w-10 rounded-full
            bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300
            hover:bg-gray-200 dark:hover:bg-gray-700
            active:scale-95 transition-all touch-manipulation shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h1 className="text-base sm:text-lg font-bold tracking-tight text-gray-900 dark:text-white truncate flex-1 min-w-0">
          Medrae Nursing Quizzes
        </h1>
        <button
          onPointerDown={(e) => {
            if (e.pointerType !== "mouse") haptic(15);
          }}
          onClick={() => {
            playSound("tap");
            haptic(15);
            setSearchOpen(true);
          }}
          aria-label="Search quizzes"
          className="flex items-center justify-center h-10 w-10 rounded-full
            bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300
            hover:bg-gray-200 dark:hover:bg-gray-700
            active:scale-95 transition-all touch-manipulation shrink-0"
        >
          <Search className="w-5 h-5" />
        </button>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          aria-label="Refresh units"
          className="hidden sm:flex items-center justify-center h-10 w-10 rounded-full
            bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300
            hover:bg-gray-200 dark:hover:bg-gray-700
            active:scale-95 transition-all touch-manipulation shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </header>

      {/* Scrolling content */}
      <div
        ref={contentRef}
        className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-clip
          no-scrollbar overscroll-contain
          px-2 sm:px-6 md:px-4 lg:px-6"
      >
        <div className="w-full max-w-full space-y-2 pb-24 safe-bottom">
          <AnimatePresence>
            {popup && (
              <PopupMessage
                message={popup}
                onClose={() => setPopup(null)}
                isError={popupError}
              />
            )}
          </AnimatePresence>

          {/* CURRICULUM SELECTOR — moved out of the Card so it is a direct
              child of the scroll container. This is what makes sticky work:
              its nearest clipping ancestor is now contentRef (overflow-y-auto),
              not the Card (overflow-hidden). */}
          <div className="sticky top-0 z-20">
            <CurriculumSelector
              curriculum={curriculum}
              onChange={handleCurriculumChange}
              papers={papers}
            />
          </div>

          {/* HERO HEADER CARD */}
          <Card className="relative overflow-hidden md:shadow-xl md:shadow-blue-500/5 transition-all rounded-none md:rounded-xl border-0 bg-transparent dark:bg-transparent border-b border-gray-100 dark:border-gray-800 md:border-b-0">
            <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/4 w-48 md:w-64 h-48 md:h-64 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />
            <CardContent className="relative space-y-3 md:space-y-4 px-0 md:px-6 pb-4 md:pb-6">

              <AnimatePresence>
                {showHelp && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="px-4 md:px-0 overflow-hidden"
                  >
                    <div className="rounded-xl bg-white dark:bg-gray-800 border-0 shadow-none p-3 space-y-2 text-xs">
                      <div className="flex gap-2">
                        <Shuffle className="w-4 h-4 text-blue-500 shrink-0" />
                        <p className="text-gray-600 dark:text-gray-300">
                          <span className="font-bold text-gray-900 dark:text-white">Random:</span> picks a surprise unit.
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Compass className="w-4 h-4 text-emerald-500 shrink-0" />
                        <p className="text-gray-600 dark:text-gray-300">
                          <span className="font-bold text-gray-900 dark:text-white">Recommend:</span> units you haven't completed.
                        </p>
                      </div>
                      <p className="text-[10px] text-gray-400 pt-1 border-t border-gray-100 dark:border-gray-700">
                        Use the header search icon to find any unit fast.
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* STORY TABS */}
              <div className="relative">
                <div className="flex overflow-x-auto scrollbar-hide gap-3 md:gap-4 pb-2 pt-1
                  -mx-0 px-4 md:mx-0 md:px-0
                  sm:flex-wrap sm:justify-center sm:overflow-visible">
                  {/* Buy Papers chip */}
                  <button
                    onClick={() => {
                      playSound("tap");
                      haptic(20);
                      navigate("/last-minute");
                    }}
                    className="flex-shrink-0 flex flex-col items-center gap-1.5 w-[68px] md:w-[76px] focus:outline-none group"
                  >
                    <div className="relative rounded-full p-[2.5px] transition-all duration-200
                      bg-gradient-to-br from-amber-400 to-orange-600
                      group-hover:from-amber-500 group-hover:to-orange-700">
                      <div className="rounded-full p-[2px] bg-background">
                        <div className="w-14 h-14 md:w-16 md:h-16 rounded-full
                          bg-gradient-to-br from-amber-400 to-orange-600
                          flex items-center justify-center">
                          <TicketPercent className="w-7 h-7 md:w-8 md:h-8 text-white" strokeWidth={2.25} />
                        </div>
                      </div>
                      <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-background" />
                    </div>
                    <span className="text-[10px] md:text-[11px] font-semibold leading-tight text-center truncate w-full
                      text-amber-700 dark:text-amber-400 group-hover:text-amber-800 dark:group-hover:text-amber-300">
                      Buy Papers
                    </span>
                  </button>

                  {CATEGORY_STORIES.map((cat) => {
                    const isActive = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => {
                          playSound("tap");
                          setActiveCategory(cat.id);
                        }}
                        className="flex-shrink-0 flex flex-col items-center gap-1.5 w-[68px] md:w-[76px] focus:outline-none group"
                      >
                        <div
                          className={`relative rounded-full p-[2.5px] transition-all duration-200
                            ${isActive
                              ? `bg-foreground ring-2 ring-offset-2 ring-offset-background ${cat.ring}`
                              : "bg-gray-200 dark:bg-gray-700 group-hover:bg-gray-300 dark:group-hover:bg-gray-600"
                            }`}
                        >
                          <div className="rounded-full p-[2px] bg-background">
                            {cat.id === "help" ? (
                              <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-yellow-100 dark:bg-yellow-900/30 flex items-center justify-center">
                                <HelpCircle className="w-7 h-7 md:w-8 md:h-8 text-yellow-600 dark:text-yellow-400" />
                              </div>
                            ) : (
                              <img
                                src={cat.avatar}
                                alt={cat.label}
                                className="w-14 h-14 md:w-16 md:h-16 rounded-full object-cover"
                              />
                            )}
                          </div>
                          {isActive && (
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-background ${cat.ring.replace("ring-", "bg-")}`}
                            />
                          )}
                        </div>
                        <span
                          className={`text-[10px] md:text-[11px] font-semibold leading-tight text-center truncate w-full
                            ${isActive
                              ? "text-foreground"
                              : "text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-200"
                            }`}
                        >
                          {cat.id === "saved" && savedCount > 0
                            ? `${cat.label} (${savedCount})`
                            : cat.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeCategory !== "all" && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-2 md:mt-3 text-center px-4 md:px-0"
                  >
                    <p className="text-[10px] md:text-[11px] text-gray-500 dark:text-gray-400">
                      {CATEGORY_DESCRIPTIONS[activeCategory]}
                    </p>
                  </motion.div>
                )}
              </div>
            </CardContent>

            {/* Dynamic Papers Rendering — distinct states */}
            {showSkeleton ? (
              <QuizSkeleton />
            ) : showOfflineEmpty ? (
              <QuizOffline />
            ) : showLoadedEmpty ? (
              <EmptyState
                variant="filter"
                onReset={() => {
                  playSound("tap");
                  setActiveCategory("all");
                  refreshUnits();
                  contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ) : (
              <>
                {papers.map((paper) => {
                  const filteredUnits = getFilteredUnitsForPaper(
                    paper.units,
                    paper.paperNumber
                  );
                  if (!shouldShowPaper(paper)) return null;

                  let headerDescription = paper.description;
                  if (paper.paperNumber === 1)
                    headerDescription = "Most frequently tested foundational nursing units";
                  else if (paper.paperNumber === 1.5)
                    headerDescription = "Take a break with nursing riddles & brain teasers";
                  else if (paper.paperNumber === 2)
                    headerDescription = "Leadership, research methodology & community health";
                  else if (paper.paperNumber === 4)
                    headerDescription = "Mixed questions for knowledge & readiness evaluation";
                  else if (paper.paperNumber === 5)
                    headerDescription = "Condition-specific quizzes - Jump directly to any medical condition";
                  else if (paper.paperNumber === 6)
                    headerDescription = "Study guides, exam tips & how to make the most of each unit";
                  else if (paper.paperNumber === 99)
                    headerDescription = "International nursing standards & RN preparation (Team working on it)";

                  return (
                    <div key={paper.paperNumber} className="space-y-3 px-[4px] md:px-0">
                      {/* PAPER HEADER */}
                      <div className="flex items-center justify-between gap-3 mt-5 md:mt-6 pb-2 border-b border-gray-100 dark:border-gray-800">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-1.5 h-8 md:h-10 rounded-full bg-${paper.color}-500 flex-shrink-0`} />
                          <div className="min-w-0">
                            <h2 className="text-lg md:text-xl font-bold text-gray-900 dark:text-white leading-tight truncate">
                              {paper.paper}
                            </h2>
                            <p className="text-[11px] md:text-xs font-medium text-gray-500 dark:text-gray-400 truncate">
                              {headerDescription}
                            </p>
                          </div>
                        </div>
                        <div className="flex-shrink-0 px-2.5 md:px-3 py-1 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border-none font-bold">
                          <span className="text-[10px] md:text-xs font-bold text-gray-700 dark:text-gray-300 whitespace-nowrap">
                            {paper.total_questions} Questions
                          </span>
                        </div>
                      </div>

                      {/* GRID */}
                      <div className="grid gap-[8px] sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 w-full">
                        {paper.paperNumber === papers[0]?.paperNumber
                          && activeCategory === "all" && (
                            <>
                              <QuizContributionCard variant="card" />
                              <LastMinuteCard
                                variant="quiz"
                                title="Full access, one subscription."
                                blurb="Premium members open every Last-Minute paper at no extra cost. Or purchase any single paper from KSh 19."
                              />
                            </>
                          )}

                        {filteredUnits.map((unit, index) => (
                          <UnitCard
                            key={unit.code}
                            unit={unit}
                            paper={paper}
                            index={index}
                            questionCount={getQuestionCount(unit.code)}
                            isUnitFree={
                              freeUnits.includes((unit.code ?? "").trim()) ||
                              !!unit.is_free
                            }
                            isPremium={isPremium}
                            stats={unit.id ? getStats(unit.id) : null}
                            bookmarked={unit.id ? !!withLocal(unit.id).bookmarked : false}
                            isHot={((unit.id ? getStats(unit.id)?.recentStarts24h : 0) ?? 0) >= 10}
                            isBubble={(key) => bubbleKey === key}
                            onSelectUnit={(u) => setSelectedUnit(u)}
                            onCreatorSelect={handleCreatorSelect}
                            onBubble={(key) => setBubbleKey(key)}
                            onReportStart={reportStart}
                            BubblePop={BubblePop}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}

                {papers.every((paper) => !shouldShowPaper(paper)) && (
                  <EmptyState
                    variant="filter"
                    onReset={() => {
                      playSound("tap");
                      setActiveCategory("all");
                      contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                )}
              </>
            )}
          </Card>

          {/* Progress & Sync Footer */}
          <Card className="mt-10 mb-8 overflow-hidden rounded-2xl border-0 bg-transparent dark:bg-transparent shadow-none px-[4px] md:px-[4px] mx-0">
            <CardHeader className="pb-2 px-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="text-base md:text-lg font-bold tracking-tight text-gray-900 dark:text-white leading-tight">
                    Your Journey
                  </CardTitle>
                  <p className="text-[11px] md:text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Progress synced in real time
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="px-0 pt-3">
              <div className="rounded-2xl bg-white dark:bg-gray-900/60 border-0 p-4 md:p-5">
                <p className="text-[13px] md:text-sm leading-relaxed text-gray-600 dark:text-gray-400">
                  Your progress, scores, and notes are securely stored and synced in real time.
                </p>
                <div className="mt-4 pt-4 flex items-center justify-between gap-3 border-0">
                  <span className="text-[11px] md:text-xs font-medium text-gray-400 dark:text-gray-500">
                    See how far you've come
                  </span>
                  <Link
                    to="/progress"
                    className="inline-flex items-center gap-1 text-[11px] md:text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 px-3 py-1.5 rounded-lg transition-colors shadow-sm shadow-blue-500/20"
                  >
                    View Progress
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* DETAILS MODAL */}
          <UnitDetailsModal
            unit={selectedUnit}
            onClose={() => setSelectedUnit(null)}
            questionCount={selectedUnit ? getQuestionCount(selectedUnit.code) : 0}
            isPremium={isPremium}
            freeUnits={freeUnits}
            getLocal={(id) => withLocal(id)}
            isBubble={(key) => bubbleKey === key}
            difficultyBubble={difficultyBubble}
            onBubble={(key) => setBubbleKey(key)}
            onDifficultyBubble={(key) => setDifficultyBubble(key)}
            onPatchMirror={patchMirror}
            onRate={rateQuiz}
            onToggleBookmark={toggleBookmark}
            onReportShare={reportShare}
            onVoteDifficulty={voteDifficulty}
            onCreatorSelect={(id) => {
              setSelectedUnit(null);
              handleCreatorSelect(id);
            }}
            BubblePop={BubblePop}
          />

          <div className="pt-2 px-4 md:px-0 flex justify-center">
            <TermsButton className="w-full" />
          </div>
        </div>
      </div>
      <FloatingContributeButton />
      <FloatingCategoryButton
        activeCategory={activeCategory}
        onSelect={(cat) => {
          setActiveCategory(cat);
          contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      <QuizSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        papers={papers}
        questionCountFor={getQuestionCount}
        onSelectUnit={(unit) => {
          playSound("tap");
          setSearchOpen(false);
          navigate(`/quiz?unit=${encodeURIComponent(unit.title)}`);
        }}
      />

      <UserProfileModal userId={selectedCreatorId} onClose={handleCreatorModalClose} />
    </div>
  );
}