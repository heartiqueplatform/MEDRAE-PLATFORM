// src/App.tsx
"use client";
import GlobalRealtimeListener from "@/components/GlobalRealtimeListener";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { SessionContextProvider } from "@supabase/auth-helpers-react";
import { supabase } from "./lib/supabaseClient";
import { MedraeQuizzes } from "@/pages/MedraeQuizzes";
import Feed from "./pages/Feed";
import { BottomBar } from "@/components/ui/BottomBar";
import { SidebarProvider } from "@/components/ui/sidebar";
import MyMistakes from "./pages/MyMistakes";
import PublicOnlyRoute from "@/auth/PublicOnlyRoute";
import PrivateRoute from "@/auth/PrivateRoute";
import { Footer } from "@/components/Footer";
import { MusicPlayerProvider } from "@/components/MusicPlayerProvider";
import { MusicPlayer } from "@/components/MusicPlayer";
import TermsPage from "./pages/TermsPage";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import MarketFeed from "./pages/market";
import CreateListingPage from "./pages/market/create";
import MyListings from "./pages/market/my-listings";
import ListingDetail from "./pages/market/[id]";
import ListenPage from "@/pages/ListenPage";
import MenuPage from "@/pages/MenuPage";
import { workbenchRoutes } from "./workbench/routes";
import WorkbenchLanding from "./pages/marketing/WorkbenchLanding";
import { NowPlayingBar } from "@/components/NowPlayingBar";
// Pages
import ChallengePage from "./pages/challenge/index";
import { AuthProvider } from "@/context/AuthProvider";
import { useAuth } from "@/context/AuthProvider";
import { NavProgressBar } from "@/navigation/NavProgressBar";
import { preloadAllRoutes } from "@/navigation/routePreload";
import AssessmentNotes from "./pages/AssessmentNotes";
import QuizPage from "./pages/QuizPage";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { AIAssistant } from "./pages/AIAssistant";
import { Calendar } from "./pages/Calendar";
import { StudyProgress } from "./pages/Progress";
import { Resources } from "./pages/Resources";
import { MedTube } from "./pages/MedTube";
// StudentAnalyticsPage - Keep as normal import for now
import StudentAnalyticsPage from "@/pages/analytics/StudentAnalyticsPage";
import StudentLanding from "./pages/landing/StudentLanding";
import StaffLanding from "./pages/landing/StaffLanding";
import TutorLanding from "./pages/landing/TutorLanding";
import { useReferralOverlayTrigger } from "@/hooks/useReferralOverlayTrigger";
import { ReferralOverlay } from "@/components/referral/ReferralOverlay";
// Import your new pages
import SurvivalHubDashboard from './pages/survival-hub/index';
import HousingPage from './pages/survival-hub/Housing';
import HospitalsPage from './pages/survival-hub/Hospitals';
import PlacementsPage from './pages/survival-hub/Placements';
// STUDENT EXAM FLOW
import RouteScrollManager from "@/components/RouteScrollManager";
import ExamCandidateInfo from "./pages/exam/CandidateInfo";
import ExamInstructions from "./pages/exam/InstructionPage";
import ExamAccessPage from "./pages/exam/ExamAccessPage";
import StudentResultsPage from "@/pages/exam/StudentResultsPage";;
import ResultsListPage from "@/pages/exam/ResultsListPage";
// TUTOR EXAM CONTROL
import TutorExamList from "./pages/exam/tutor/ExamList";
import TutorExamDetails from "./pages/exam/tutor/ExamDetails";
import TutorLiveMonitor from "./pages/exam/tutor/LiveMonitor";
import TutorResultsPage from "./pages/exam/tutor/ResultsPage";
// After the existing imports, add these:
// In your App.tsx, replace the import section with this:
import SurvivalLayout from "./pages/survival-hub/SurvivalLayout";
// After the existing imports, add these:
import {
  AssessmentHome,
  AssessmentQuestion,  // ← Changed from AssessmentChat
  AssessmentResults,
  AssessmentHistory
} from '@/pages/assessment';
import StudentCoinsPage from "@/pages/studentcoins";
import CoinsAdminPage from "@/pages/studentcoins/admin";
import { Announcements } from "./pages/Announcements";
import { Feedback } from "./pages/Feedback";
import { Settings } from "./pages/Settings";
import { Subscription } from "./pages/Subscription";
import LastMinuteHome from "./pages/last-minute/LastMinuteHome";
import LastMinuteGate from "./pages/last-minute/LastMinuteGate";
import LastMinuteReader from "./pages/last-minute/LastMinuteReader";
import { Notifications } from "./pages/Notifications";
import { AdminNotificationPanel } from "@/components/AdminNotificationPanel";
import { Profile } from "./pages/Profile";
import { RedirectToRoleDashboard } from "./pages/RedirectToRoleDashboard";
import { useEffect, useState, useRef, useCallback, lazy, Suspense } from "react";
import { initSound, loadSound } from "@/lib/soundManager";
import { NeldesScrollScreen } from "@/modules/neldes-scroll";
// SplashScreen import removed
import CandidateInfo from "@/pages/quiz-simulation/CandidateInfo";
import InstructionPage from "@/pages/quiz-simulation/InstructionPage";
import SimulationPage from "@/pages/quiz-simulation/SimulationPage";
import AIChatWidget from "@/components/AIChatWidget";
import ResetPassword from "./pages/ResetPassword";
// Add these imports at the top with other imports
import GroupPayHome from './pages/grouppay/index';
import CreateGroupPage from './pages/grouppay/create';
import GroupDetailsPage from './pages/grouppay/[id]';
// Layout
import { DashboardLayout } from "./components/layout/DashboardLayout";
import HelpCenter from "./pages/HelpCenter";
const MedraeBot = lazy(() =>
  import("./components/MedraeBot").then((m) => ({ default: m.default }))
);
// Role-based Dashboards
import StudentDashboard from "./pages/dashboard/student";
import TutorDashboard from "./pages/dashboard/tutor";
import StaffDashboard from "./pages/dashboard/staff";
import { toast } from "sonner";
import AddHousingPage from "./pages/survival-hub/AddHousing";
import ReviewsPage from "./pages/survival-hub/ReviewsPage";
import ExamCenters from "./pages/survival-hub/ExamCenters";
import AddPlacementPage from "./pages/survival-hub/AddPlacement";
import PlacementDetailPage from "./pages/survival-hub/PlacementDetail";
import ExamBuddiesPage from "./pages/survival-hub/ExamBuddiesPage";
import AuthCallback from "./pages/AuthCallback";
import FloatingStreakCandle from "./components/FloatingStreakCandle";
import { ProfileIncompleteChecker } from "./components/ProfileIncompleteChecker";
import StreakRestore from "./pages/StreakRestore";
import LinkGenerator from "./pages/LinkGenerator";
import RedirectHandler from "./pages/RedirectHandler";
import { FloatingRefreshLoader } from "./components/FloatingRefreshLoader";
import { LiveClassesDashboard } from "./pages/live-classes/LiveClassesDashboard";
import { CreateClass } from "./pages/live-classes/CreateClass";
import { MyClasses } from "./pages/live-classes/MyClasses";
import { ClassDetails } from "./pages/live-classes/ClassDetails";
import { GlobalDuelManager } from "./components/duel/GlobalDuelManager";
import NursingQuiz from "./pages/nursing/NursingQuiz";
import NursingUnit from "./pages/nursing/NursingUnit";
import NursingModule from "./pages/nursing/NursingModule";
import NursingSemester from "./pages/nursing/NursingSemester";
import NursingHome from "./pages/nursing/NursingHome";
import TopicSearch from "./pages/nursing/TopicSearch";
import ProgressPage from "./pages/nursing/ProgressPage";
import { UserRoleProvider } from "./context/UserRoleContext";
import CookiePolicyPage from "./pages/CookiePolicyPage";
import { DrawerProvider } from "./contexts/DrawerContext";
import { ConnectivityProvider } from "@/context/ConnectivityContext";
import { OfflineOverlay } from "@/components/system/OfflineOverlay";
import NCKExamRevisionPage from "./pages/seo/NCKExamRevisionPage";
import NCKExamQuestionsPage from "./pages/seo/NCKExamQuestionsPage";
import NCKPastPapersPage from "./pages/seo/NCKPastPapersPage";
import KRCHNRevisionPage from "./pages/seo/KRCHNRevisionPage";
import NCKExamPreparationPage from "./pages/seo/NCKExamPreparationPage";
import NursingRevisionKenyaPage from "./pages/seo/NursingRevisionKenyaPage";
import MedraeNursingMeritCupPage from "./pages/seo/MedraeNursingMeritCupPage";
import AdminPodcastTest from "./pages/AdminPodcastTest";
import { ErrorBoundary } from "@/components/ErrorBoundary";
// ═══════════════════════════════════════════════════════════════
// STAFF CPD MODULE (self-contained — nothing else imports from here)
// ═══════════════════════════════════════════════════════════════
import StaffOnlyRoute from "@/auth/StaffOnlyRoute";
import {
  CpdDashboard,
  CpdCatalogPage,
  CpdActivityDetailPage,
  CpdPlayerPage,
  CpdAssessmentPage,
  CpdAssessmentResultsPage,
  CpdMyProgressPage,
  CpdCertificatesPage,
  CpdCertificateViewPage,
  CpdVerifyPage,
  CpdBookmarksPage,
} from "@/staff-cpd/pages";
// ─── CPD ADMIN (folder-based, replaces the old admin.tsx) ───
import {
  AdminLayout,
  AdminHomePage,
  ActivitiesListPage,
  ActivityEditorPage,
  QuestionsPage,
  CompletionsPage,
  PeriodsPage,
} from "@/staff-cpd/admin/index";
import MaintenanceNotice from "./components/MaintenanceNotice";
import InstallPrompt from "./components/pwa/InstallPrompt";
import Guide from "./pages/Guide";
import { RoutePrefetcher } from "./components/RoutePrefetcher";
import UnitSearch from "./pages/nursing/UnitSearch";
import ContributorReviewsPage from "./staff-cpd/admin/ContributorReviewsPage";
import ContributorApplyPage from "./staff-cpd/pages/ContributorApplyPage";
import MedraeCoinsPolicyPage from "./staff-cpd/pages/MedraeCoinsPolicyPage";
import CpdRedeemPage from "./staff-cpd/pages/CpdRedeemPage";
import RedemptionsPage from "./staff-cpd/admin/RedemptionsPage";
import CoinConfigPage from "./staff-cpd/admin/CoinConfigPage";
import WalletLearnPage from "@/pages/studentcoins/learn";
import ContributePage from "./pages/contribute";
import SwitchAccount from "./pages/SwitchAccount";
import MedraeCoinsLanding from "./pages/landing/MedraeCoinsLanding";
import LandingGate from "./components/LandingGate";
import UploadProgressPill from "./lib/UploadProgressPill";
import { HolidayPartyRibbon } from "./components/holiday";
// ============================================
// CACHE CONFIGURATION
// ============================================
const PROFILE_CACHE_KEY = "app_user_profile_cache";
const CACHE_DURATION = 24 * 60 * 60 * 1000;

// 🔧 Sync offline hint — cheaper than the async probe and good
// enough for cache-read decisions.
const isOfflineHint = () =>
  typeof navigator !== "undefined" && navigator.onLine === false;

const getCachedProfile = () => {
  try {
    const cached = localStorage.getItem(PROFILE_CACHE_KEY);
    if (cached) {
      const { data, timestamp } = JSON.parse(cached);
      // 🔧 Offline: return the cached profile no matter how old.
      // The whole point of the cache is to keep the app usable
      // offline — expiring it offline defeats that.
      if (isOfflineHint()) return data;
      if (Date.now() - timestamp < CACHE_DURATION) {
        return data;
      }
    }
    return null;
  } catch {
    return null;
  }
};
const getCachedProfileAny = () => {
  try {
    const cached = localStorage.getItem(PROFILE_CACHE_KEY);
    if (!cached) return null;
    const { data } = JSON.parse(cached);
    return data ?? null;
  } catch {
    return null;
  }
};
const setCachedProfile = (profile: any) => {
  try {
    localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify({
      data: profile,
      timestamp: Date.now()
    }));
  } catch (error) {
    console.error("Failed to cache profile:", error);
  }
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      onError: (error: any) => {
        toast.error("Something went wrong", {
          description: error?.message || "Failed to fetch data. Please try again.",
        });
      },
    },
    mutations: {
      onError: (error: any) => {
        toast.error("Action failed", {
          description: error?.message || "Could not complete your request.",
        });
      },
    },
  },
});

const AIWrapper = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  const allowedPaths = ["/assessment-notes", "/resources"];
  const showChatWidget = allowedPaths.some((path) =>
    location.pathname.startsWith(path)
  );
  const [isDarkTheme, setIsDarkTheme] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    setIsDarkTheme(media.matches);
    const listener = (e: MediaQueryListEvent) => setIsDarkTheme(e.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  return (
    <>
      {children}
      {/* {showChatWidget && <AIChatWidget isDarkTheme={isDarkTheme} />} */}
    </>
  );
};

const BottomBarWrapper = () => {
  const location = useLocation();
  const publicPaths = ["/", "/login", "/register"];

  // 🆕 Fullscreen pages that own the entire viewport
  const FullscreenAware = () => {
    const location = useLocation();
    const FULLSCREEN = [
      "/medtube",
      "/market",
      "/survival-hub",
      "/quiz",
      "/Medrae-quizzes",
      "/subscription",
      "/grouppay",
      "/settings",
      "/feedback",
      "/help",
      "/profile",
      "/notifications",
      "/announcements",
      "/resources",
      "/assessment-notes",
      "/last-minute",
      "/challenge",
      "/assessments",
      "/exam",
      "/cpd",
      "/wallet",
      "/wallet/admin",
      "/contribute",
      "/neldes",
      "/share",
      "/workbench",
      "/simulation",        // 👈 ADD THIS
      "/quiz-simulation",   // 👈 AND THIS
      // 👈 one entry, all three routes
    ];
    if (FULLSCREEN.some((p) => location.pathname.startsWith(p))) return null;
    return (
      <>
        <FloatingStreakCandle />
        <ProfileIncompleteChecker />
        <Suspense fallback={null}>
          <MedraeBot />
        </Suspense>
      </>
    );
  };

  // 🆕 HIDE on mobile (phones) - only show on tablet/desktop
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return null;
  }

  const showBottomBar = !publicPaths.includes(location.pathname);
  if (!showBottomBar) return null;
  return <BottomBar unreadCount={0} unreadAnnouncements={0} />;
};
// Routes where the fixed bottom Footer should NOT appear.
// These are full-screen pages that own the whole viewport.
const FOOTER_HIDDEN_PREFIXES = [
  "/switch-account",
  "/reset-password",
  "/menu",
  "/listen",
  "/terms",
  "/privacy",
  "/chat",
  "/medtube",
  "/quiz",
  "/404",
  "/quiz-simulation",
  "/simulation",
  "/subscription",
  "/grouppay",
  "/settings",
  "/feedback",
  "/help",
  "/profile",
  "/notifications",
  "/announcements",

  "/exam",
  "/survival-hub",
  "/quiz-simulation",
  "/live-classes",
  "/nursing/quiz",
  "/streak/restore",
  "/share",
  "/neldes",
  "/workbench",
];
const FooterGate = ({ user }: { user: any }) => {
  const location = useLocation();
  const [playerOpen, setPlayerOpen] = useState(false);
  const [referralOpen, setReferralOpen] = useState(false);
  const [shellReady, setShellReady] = useState(false);

  useEffect(() => {
    const onPlayerVisibility = (e: Event) => {
      const detail = (e as CustomEvent<{ open: boolean }>).detail;
      setPlayerOpen(!!detail?.open);
    };
    window.addEventListener("music-player-visibility", onPlayerVisibility);
    return () =>
      window.removeEventListener("music-player-visibility", onPlayerVisibility);
  }, []);

  useEffect(() => {
    const onReferralVisibility = (e: Event) => {
      const detail = (e as CustomEvent<{ open: boolean }>).detail;
      setReferralOpen(!!detail?.open);
    };
    window.addEventListener("referral-popup-visibility", onReferralVisibility);
    return () =>
      window.removeEventListener("referral-popup-visibility", onReferralVisibility);
  }, []);

  useEffect(() => {
    if (!user) { setShellReady(false); return; }
    // Reset stale player state on every route change
    setPlayerOpen(false);
    const t = setTimeout(() => setShellReady(true), 80);
    return () => clearTimeout(t);
  }, [user, location.pathname]);
  if (!user) return null;
  if (!shellReady) return null;
  if (playerOpen) return null;
  if (referralOpen) return null;
  if (FOOTER_HIDDEN_PREFIXES.some((p) => location.pathname.startsWith(p))) {
    return null;
  }
  return <Footer />;
};

// Pages where the floating mini music player should NOT render.
// The PROVIDER stays mounted everywhere — only the mini UI hides here.
const PLAYER_HIDDEN_PREFIXES = [
  "/quiz-simulation",
  "/simulation",
  "/exam",          // candidate, instructions, access, results
  "/tutor/exams",   // tutor exam control (remove this line if you want the list page to keep the player)
];


const GlobalMusicPlayerGate = () => {
  const location = useLocation();
  const [playerOpen, setPlayerOpen] = useState(false);

  // Listen for the full music player opening/closing.
  useEffect(() => {
    const handlePlayerVisibility = (e: Event) => {
      const detail = (e as CustomEvent<{ open: boolean }>).detail;
      setPlayerOpen(!!detail?.open);
    };

    window.addEventListener("music-player-visibility", handlePlayerVisibility);

    return () => {
      window.removeEventListener(
        "music-player-visibility",
        handlePlayerVisibility
      );
    };
  }, []);

  if (PLAYER_HIDDEN_PREFIXES.some((p) =>
    location.pathname.startsWith(p)
  )) {
    return null;
  }

  return (
    <>
      {/* Global floating mini-player */}
      {!playerOpen && (
        <ErrorBoundary label="NowPlayingBar">
          <NowPlayingBar />
        </ErrorBoundary>
      )}

      {/* Full music player */}
      <ErrorBoundary label="MusicPlayer">
        <Suspense fallback={null}>
          <MusicPlayer />
        </Suspense>
      </ErrorBoundary>
    </>
  );
};

const AppContent = () => {
  const { user, loading } = useAuth();
  const [forceLogout, setForceLogout] = useState(false);

  // 🔔 Referral overlay — fires anywhere in the app when a referral
  //    notification arrives. Mounted once here so it survives routes.
  const overlay = useReferralOverlayTrigger({ userId: user?.id ?? null });
  // 🔔 Global security notice — shows on ANY page (/, /login, /dashboard, etc.)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem("kicked_out") === "true") {
      localStorage.removeItem("kicked_out");
      toast.error("Session ended for security", {
        description:
          "For your privacy and account safety, you were signed out because this account is now active on 2 other devices. To use it here, please log in again — this will sign out the oldest device. If this wasn't you, reset your password immediately.",
        duration: 10000,
      });
    }
  }, []);

  const [profile, setProfile] = useState<any>(() => {
    if (typeof window !== "undefined") {
      return getCachedProfileAny();  // ✅ paint from disk, any age
    }
    return null;
  });

  const fetchUserProfile = useCallback(async () => {
    if (!user) return;

    // ✅ Always hydrate from disk first — any age.
    const anyCache = getCachedProfileAny();
    if (anyCache) setProfile(anyCache);

    // ✅ TTL cache only gates the network call.
    const fresh = getCachedProfile();
    if (fresh) {
      if (isOfflineHint()) return;
      return;  // cache still fresh — skip network
    }

    // 🔧 Offline + no cache: there's nothing to fetch. Leave the
    // profile as-is (null) and let the UI render its empty state.
    // Don't attempt a network call that's guaranteed to fail.
    if (isOfflineHint()) return;

    try {
      const { data: profileData, error } = await supabase
        .from("profiles")
        .select("user_id, name, username, role, avatar_url, institution")
        .eq("user_id", user.id)
        .maybeSingle();

      // 🔧 Only set/cache on a real success. The old code did the
      // same check, but without the surrounding try/catch a thrown
      // error would surface as an unhandled rejection.
      if (!error && profileData) {
        setProfile(profileData);
        setCachedProfile(profileData);
      }
    } catch (err) {
      // Network error — cache already handled above; nothing to do.
      console.warn("[App] fetchUserProfile failed:", err);
    }
  }, [user]);

  useEffect(() => {
    fetchUserProfile();
  }, [fetchUserProfile]);

  useEffect(() => {
    const soundFiles: [string, string][] = [
      ["tap-correct", "/sounds/tap1.mp3"],
      ["tap-wrong", "/sounds/tap2.mp3"],
      ["tap", "/sounds/tap0.mp3"],
      ["start", "/sounds/start.mp3"],
      ["medrae", "/sounds/medrae.mp3"],
      ["medrae-study", "/sounds/MedraeStudy.mp3"],
      ["medrae-voice", "/sounds/MedraeVoice.mp3"],
      ["notification", "/sounds/notification.mp3"],
      ["trivia-finish", "/sounds/Trivia.mp3"],
      ["toast-sound", "/sounds/Toast.mp3"],
      ["alert-sound", "/sounds/Alert.mp3"],
      ["ui-tap", "/sounds/Uitap.mp3"]
    ];
    soundFiles.forEach(([name, src]) => {
      const audio = loadSound(name, src);
      if (audio) {
        audio.load();
      }
    });
    initSound();
  }, []);

  // 🔒 Heartbeat only — eviction is handled by token expiry (server-side)
  // 🔒 Heartbeat — keeps profiles.last_seen fresh so the online list
  //    reflects reality. Runs every 60s while the tab is visible.
  useEffect(() => {
    if (!user) return;

    const performHeartbeat = async () => {
      if (document.hidden) return;
      if (isOfflineHint()) return;

      const deviceId = localStorage.getItem("device_id");

      try {
        await supabase.rpc("handle_user_heartbeat", {
          p_user_id: user.id,
          p_device_id: deviceId || "",
        });
      } catch (err) {
        console.warn("[App] heartbeat failed:", err);
      }
    };

    // Fire once immediately on mount
    performHeartbeat();

    // 60-second interval while tab is visible
    const interval = setInterval(performHeartbeat, 60_000);

    // Fire immediately when tab regains focus
    const handleVisibility = () => {
      if (!document.hidden) performHeartbeat();
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [user]);

  useEffect(() => {
    if (!user || !("setAppBadge" in navigator)) return;

    const updateBadge = async () => {
      if (document.hidden) return;
      // 🔧 Skip when offline — the query would return `{ count: null }`
      // via the interceptor, which would clear the badge incorrectly.
      if (isOfflineHint()) return;

      try {
        const { count } = await supabase
          .from("user_mistakes")
          .select("*", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("resolved", false);

        if (count && count > 0) {
          navigator.setAppBadge(count).catch(() => { });
        } else {
          navigator.clearAppBadge?.();
        }
      } catch (err) {
        // Non-fatal.
        console.warn("[App] badge update failed:", err);
      }
    };

    updateBadge();

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateBadge();
    });

    return () => document.removeEventListener('visibilitychange', updateBadge);
  }, [user]);
  // Add a one-time preload after mount — inside AppContent
  useEffect(() => {
    // Workbench is deliberately excluded from eager preload —
    // its chunk is lazy on first visit to /workbench.
    preloadAllRoutes(400);
  }, []);
  return (
    <>
      <DrawerProvider>
        {/* 🔧 forceLogout overlay is now driven by the same `kicked_out` flag as the toast.
             Keeping the state so `setForceLogout` doesn't break other code that references it. */}
        {forceLogout && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]">
            <div className="max-w-md w-full bg-white dark:bg-gray-900 shadow-lg rounded-2xl p-6 text-center mx-4">
              <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">Session Ended</h2>
              <p className="mt-3 text-gray-700 dark:text-gray-300 text-sm leading-relaxed">
                For your security, we've recently upgraded our system. Your previous session has been ended.
                Please log in again to continue using your account safely.
              </p>
              <button
                onClick={() => window.location.reload()}
                className="mt-5 px-6 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors duration-200"
              >
                Log In Again
              </button>
              <p className="mt-3 text-gray-500 dark:text-gray-400 text-xs">
                If you did not log out, we recommend changing your password immediately to keep your account secure.
              </p>
              <p className="mt-2 text-gray-500 dark:text-gray-400 text-xs">
                ⚠️ Make sure to always use only one account. Multiple accounts may lead to being banned.
              </p>
            </div>
          </div>
        )}

        <SessionContextProvider supabaseClient={supabase}>
          <QueryClientProvider client={queryClient}>
            <GlobalRealtimeListener />
            <NavProgressBar />
            <AdminNotificationPanel />

            <TooltipProvider>
              <Toaster />
              <Sonner />
              <SidebarProvider>
                <MusicPlayerProvider>
                  <UserRoleProvider>
                    <GlobalDuelManager />
                    <AIWrapper>
                      <RouteScrollManager />
                      {/* ✅ Warm every route chunk in the background */}
                      <RoutePrefetcher />
                      {/* 🆕 MAINTENANCE OVERLAY — shows when ENABLED or ?maintenance=1 */}
                      <MaintenanceNotice />
                      <Routes>
                        <Route path="/go/:code" element={<RedirectHandler />} />

                        {/* Public Routes */}
                        <Route path="/" element={<LandingGate />} />
                        <Route path="/for/student" element={<StudentLanding />} />
                        <Route path="/for/staff" element={<StaffLanding />} />
                        <Route path="/for/tutor" element={<TutorLanding />} />
                        <Route path="/medrae-coins" element={<MedraeCoinsLanding />} />
                        <Route path="/for/workbench" element={<WorkbenchLanding />} />        {/* renamed */}

                        <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
                        <Route path="/register" element={<PublicOnlyRoute><Register /></PublicOnlyRoute>} />
                        <Route path="/redirect" element={<RedirectToRoleDashboard />} />
                        <Route path="/reset-password" element={<ResetPassword />} />
                        <Route path="/nck-exam-revision" element={<NCKExamRevisionPage />} />
                        <Route path="/nck-exam-questions" element={<NCKExamQuestionsPage />} />
                        <Route path="/nck-past-papers" element={<NCKPastPapersPage />} />
                        <Route path="/krchn-revision" element={<KRCHNRevisionPage />} />
                        <Route path="/nck-exam-preparation" element={<NCKExamPreparationPage />} />
                        <Route path="/nursing-revision-kenya" element={<NursingRevisionKenyaPage />} />
                        <Route path="/medrae-nursing-merit-cup" element={<MedraeNursingMeritCupPage />} />
                        <Route path="/admin/podcast-test" element={<AdminPodcastTest />} />
                        <Route path="/dashboard" element={<RedirectToRoleDashboard />} />

                        {/* Persistent Dashboard Layout */}
                        <Route element={<PrivateRoute><DashboardLayout /></PrivateRoute>}>
                          {/* Core dashboards */}
                          <Route path="/dashboard/student" element={null} />
                          <Route path="/dashboard/tutor" element={<TutorDashboard />} />
                          <Route path="/dashboard/staff" element={<StaffDashboard />} />

                          {/* Market pages */}



                          {/* Student Exam Flow */}






                          {/* Analytics */}
                          <Route path="/analytics" element={<StudentAnalyticsPage />} />
                          {/* 🆕 Swipe destinations — rendered inside <TabStack> via STUDENT_TABS.
    These routes exist so URL changes fire properly. The actual element
    rendering happens in TabStack, not here. */}
                          <Route path="/listen" element={null} />
                          <Route path="/menu" element={<MenuPage />} />
                          {/* Core features */}
                          {/* Core features */}

                          <Route path="/ai-assistant" element={<AIAssistant />} />
                          <Route path="/calendar" element={<Calendar />} />



                          <Route path="/feed" element={null} />



                          <Route path="/streak/restore" element={<StreakRestore />} />

                          <Route path="/guide" element={<Guide />} />


                          {/* ═══════════════════════════════════════════════════════════
                              STAFF CPD MODULE (all routes guarded by StaffOnlyRoute)
                              Students / tutors hitting these get redirected to their dashboard
                              ═══════════════════════════════════════════════════════════ */}



                        </Route>
                        <Route
                          path="/survival-hub"
                          element={<PrivateRoute><SurvivalLayout /></PrivateRoute>}
                        >

                          <Route index element={<SurvivalHubDashboard />} />
                          <Route path="exam-centers" element={<ExamCenters />} />
                          <Route path="housing" element={<HousingPage />} />
                          <Route path="hospitals" element={<HospitalsPage />} />
                          <Route path="placements" element={<PlacementsPage />} />
                          <Route path="add-housing" element={<AddHousingPage />} />
                          <Route path="reviews/:targetId" element={<ReviewsPage />} />
                          <Route path="add-placement" element={<AddPlacementPage />} />
                          <Route path="placements/:id" element={<PlacementDetailPage />} />
                          <Route path="buddies" element={<ExamBuddiesPage />} />
                        </Route>



                        {/* Workbench — full-screen, independent shell */}
                        {workbenchRoutes}
                        {/* ═══════════════════════════════════════════════════════════
    STAFF CPD MODULE — full-screen, no dashboard shell
    (moved OUT of DashboardLayout so each page owns its viewport)
    ═══════════════════════════════════════════════════════════ */}

                        {/* Nurse-facing CPD */}
                        <Route path="/cpd" element={<StaffOnlyRoute><CpdDashboard /></StaffOnlyRoute>} />
                        <Route path="/cpd/catalog" element={<StaffOnlyRoute><CpdCatalogPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/activity/:id" element={<StaffOnlyRoute><CpdActivityDetailPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/activity/:id/module/:moduleId" element={<StaffOnlyRoute><CpdPlayerPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/activity/:id/assessment" element={<StaffOnlyRoute><CpdAssessmentPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/activity/:id/assessment/:attemptId/results" element={<StaffOnlyRoute><CpdAssessmentResultsPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/progress" element={<StaffOnlyRoute><CpdMyProgressPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/certificates" element={<StaffOnlyRoute><CpdCertificatesPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/certificates/:id" element={<StaffOnlyRoute><CpdCertificateViewPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/verify/:code" element={<StaffOnlyRoute><CpdVerifyPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/apply" element={<PrivateRoute><ContributorApplyPage /></PrivateRoute>} />
                        <Route path="/cpd/coins-policy" element={<PrivateRoute><MedraeCoinsPolicyPage /></PrivateRoute>} />
                        <Route path="/cpd/redeem" element={<StaffOnlyRoute><CpdRedeemPage /></StaffOnlyRoute>} />
                        <Route path="/cpd/bookmarks" element={<StaffOnlyRoute><CpdBookmarksPage /></StaffOnlyRoute>} />
                        {/* CPD Admin — full-screen nested layout */}
                        <Route path="/cpd/admin" element={<StaffOnlyRoute><AdminLayout /></StaffOnlyRoute>}>
                          <Route index element={<AdminHomePage />} />
                          <Route path="activities" element={<ActivitiesListPage />} />
                          <Route path="activities/:id" element={<ActivityEditorPage />} />
                          <Route path="contributors" element={<ContributorReviewsPage />} />  {/* ⬅️ relative — no slash, no prefix */}
                          <Route path="questions" element={<QuestionsPage />} />
                          <Route path="completions" element={<CompletionsPage />} />
                          <Route path="periods" element={<PeriodsPage />} />
                          <Route path="redemptions" element={<RedemptionsPage />} />
                          <Route path="coin-config" element={<CoinConfigPage />} />
                        </Route>
                        {/* Full-screen / Independent Pages */}
                        <Route path="/medtube" element={<PrivateRoute><MedTube /></PrivateRoute>} />
                        <Route path="/quiz" element={<PrivateRoute><QuizPage /></PrivateRoute>} />
                        <Route path="/Medrae-quizzes" element={<PrivateRoute><MedraeQuizzes /></PrivateRoute>} />
                        {/* 🆕 Quiz Simulation — full-screen, no dashboard shell */}
                        <Route path="/simulation/candidate" element={<PrivateRoute><CandidateInfo /></PrivateRoute>} />
                        <Route path="/quiz-simulation/candidate" element={<PrivateRoute><CandidateInfo /></PrivateRoute>} />
                        <Route path="/quiz-simulation/instructions" element={<PrivateRoute><InstructionPage /></PrivateRoute>} />
                        <Route path="/progress" element={<StudyProgress />} />
                        {/* Survival Hub — full-screen, no header */}
                        <Route path="/challenge" element={<PrivateRoute><ChallengePage /></PrivateRoute>} />   {/* ← moved here */}
                        {/* Market — full-screen, no header */}
                        <Route path="/market" element={<PrivateRoute><MarketFeed user={user} profile={profile} /></PrivateRoute>} />
                        <Route path="/market/create" element={<PrivateRoute><CreateListingPage user={user} profile={profile} /></PrivateRoute>} />
                        <Route path="/market/my-listings" element={<PrivateRoute><MyListings /></PrivateRoute>} />
                        <Route path="/market/:id" element={<PrivateRoute><ListingDetail /></PrivateRoute>} />
                        {/* NURSING CURRICULUM — full-screen, same treatment as /quiz */}
                        {/* ═══════════════════════════════════════════════════════════
                            ASSESSMENTS — full-screen, standalone (like /nursing, /grouppay)
                            ═══════════════════════════════════════════════════════════ */}
                        <Route path="/assessments" element={<PrivateRoute><AssessmentHome /></PrivateRoute>} />
                        <Route path="/assessments/search" element={<PrivateRoute><AssessmentHome /></PrivateRoute>} />
                        <Route path="/assessments/history" element={<PrivateRoute><AssessmentHistory /></PrivateRoute>} />
                        <Route path="/assessments/:slug" element={<PrivateRoute><AssessmentQuestion /></PrivateRoute>} />
                        <Route path="/assessments/:slug/results/:attemptId" element={<PrivateRoute><AssessmentResults /></PrivateRoute>} />
                        <Route
                          path="/switch-account"
                          element={
                            <PrivateRoute>
                              <SwitchAccount />
                            </PrivateRoute>
                          }
                        />
                        <Route path="/nursing" element={<PrivateRoute><NursingHome /></PrivateRoute>} />
                        <Route path="/nursing/:yearId" element={<PrivateRoute><NursingSemester /></PrivateRoute>} />
                        <Route path="/nursing/:yearId/:semId" element={<PrivateRoute><NursingModule /></PrivateRoute>} />
                        <Route path="/nursing/:yearId/:semId/:moduleId" element={<PrivateRoute><NursingUnit /></PrivateRoute>} />
                        <Route path="/nursing/quiz/:topicId" element={<PrivateRoute><NursingQuiz /></PrivateRoute>} />
                        <Route path="/nursing/search" element={<PrivateRoute><TopicSearch /></PrivateRoute>} />
                        <Route path="/nursing/progress" element={<PrivateRoute><ProgressPage /></PrivateRoute>} />
                        <Route path="/nursing/unit-search" element={<PrivateRoute><UnitSearch /></PrivateRoute>} />
                        <Route path="/my-mistakes" element={<PrivateRoute><MyMistakes /></PrivateRoute>} />
                        <Route path="/quiz-simulation/instructions" element={<InstructionPage />} />
                        <Route path="/subscription" element={<PrivateRoute><Subscription /></PrivateRoute>} />
                        <Route path="/feedback" element={<PrivateRoute><Feedback /></PrivateRoute>} />
                        <Route path="/help" element={<PrivateRoute><HelpCenter /></PrivateRoute>} />
                        <Route path="/profile" element={<PrivateRoute><Profile /></PrivateRoute>} />
                        <Route path="/notifications" element={<PrivateRoute><Notifications /></PrivateRoute>} />
                        <Route path="/wallet" element={<PrivateRoute><StudentCoinsPage /></PrivateRoute>} />
                        <Route path="/wallet/admin" element={<PrivateRoute><CoinsAdminPage /></PrivateRoute>} />
                        <Route path="/wallet/learn" element={<PrivateRoute><WalletLearnPage /></PrivateRoute>} />
                        <Route path="/contribute" element={<PrivateRoute><ContributePage /></PrivateRoute>} />
                        <Route path="/resources" element={<PrivateRoute><Resources /></PrivateRoute>} />
                        <Route path="/announcements" element={<PrivateRoute><Announcements /></PrivateRoute>} />
                        <Route path="/assessment-notes" element={<PrivateRoute><AssessmentNotes /></PrivateRoute>} />
                        <Route path="/last-minute" element={<PrivateRoute><LastMinuteHome /></PrivateRoute>} />
                        <Route path="/last-minute/:slug" element={<PrivateRoute><LastMinuteGate /></PrivateRoute>} />
                        <Route path="/last-minute/:slug/read" element={<PrivateRoute><LastMinuteReader /></PrivateRoute>} />
                        {/* 🆕 GroupPay — full-screen, no sidebar */}
                        <Route path="/grouppay" element={<PrivateRoute><GroupPayHome /></PrivateRoute>} />
                        <Route path="/grouppay/create" element={<PrivateRoute><CreateGroupPage /></PrivateRoute>} />
                        <Route path="/grouppay/:id" element={<PrivateRoute><GroupDetailsPage /></PrivateRoute>} />
                        <Route path="/settings" element={<PrivateRoute><Settings /></PrivateRoute>} />
                        <Route path="/terms" element={<TermsPage />} />
                        <Route path="/cookies" element={<CookiePolicyPage />} />
                        <Route path="/simulation/:paper_id" element={<SimulationPage />} />
                        <Route path="/privacy" element={<PrivacyPolicyPage />} />
                        <Route path="/exam/access/:paper_id" element={<ExamAccessPage />} />
                        <Route path="/auth/callback" element={<AuthCallback />} />
                        <Route path="/neldes" element={<PrivateRoute><NeldesScrollScreen /></PrivateRoute>} />
                        <Route path="/exam" element={<Navigate to="/exam/candidate" />} />
                        <Route path="/exam/candidate" element={<PrivateRoute><ExamCandidateInfo /></PrivateRoute>} />
                        <Route path="/exam/instructions/:paper_id" element={<PrivateRoute><ExamInstructions /></PrivateRoute>} />
                        <Route path="/exam/access/:paper_id" element={<PrivateRoute><ExamAccessPage /></PrivateRoute>} />
                        <Route path="/exam/:paper_id/results" element={<PrivateRoute><StudentResultsPage /></PrivateRoute>} />
                        <Route path="/exam/results" element={<PrivateRoute><ResultsListPage /></PrivateRoute>} />
                        <Route path="/share" element={<PrivateRoute><LinkGenerator /></PrivateRoute>} />
                        {/* ═══════════════════════════════════════════════════════════
    TUTOR EXAM CONTROL — full-screen, no dashboard shell
    (same treatment as /nursing, /live-classes, /my-classes)
    ═══════════════════════════════════════════════════════════ */}
                        <Route path="/tutor/exams" element={<PrivateRoute><TutorExamList /></PrivateRoute>} />
                        <Route path="/tutor/exams/:paper_id" element={<PrivateRoute><TutorExamDetails /></PrivateRoute>} />
                        <Route path="/tutor/exams/:paper_id/live" element={<PrivateRoute><TutorLiveMonitor /></PrivateRoute>} />
                        <Route path="/tutor/exams/:paper_id/results" element={<PrivateRoute><TutorResultsPage /></PrivateRoute>} />
                        <Route path="/my-classes" element={<MyClasses />} />

                        <Route path="/live-classes/:id" element={<ClassDetails />} />
                        <Route path="/live-classes" element={<LiveClassesDashboard />} />
                        <Route path="/live-classes/create" element={<CreateClass />} />
                        {/* 👇 404 — dedicated URL so the Footer/BottomBar can hide it */}
                        <Route path="/404" element={<NotFound />} />
                        <Route path="*" element={<Navigate to="/404" replace />} />
                      </Routes>
                      {/* ✅ Global music player — mounted once, above routes.
                          Survives every navigation except the hidden prefixes. */}
                      <GlobalMusicPlayerGate />
                      {/* ✅ Footer — hidden on full-screen pages (overlays,
                          medtube, quiz, settings, etc.). Only shows on
                          dashboard-style routes. */}
                      {!loading && (
                        <>
                          <FooterGate user={user} />
                          <InstallPrompt />
                          <BottomBarWrapper />
                        </>
                      )}
                    </AIWrapper>
                  </UserRoleProvider>

                </MusicPlayerProvider>
              </SidebarProvider>
            </TooltipProvider>

          </QueryClientProvider>
        </SessionContextProvider>
      </DrawerProvider>
      {/* 🌐 Global upload progress pill — floating bottom-center,
          survives all route changes + modals. Auto-hides. */}
      <UploadProgressPill />
      {/* 🎄 Holiday party ribbon — Dec 1 → Dec 26, auto-activates */}
      <HolidayPartyRibbon userName={profile?.name ?? user?.email?.split("@")[0]} />
      {/* 🌐 Offline overlay — centered Lottie, closable, sits on top
          of everything (drawers, modals, toasts). Only shows when the
          ConnectivityProvider reports a real offline state. */}
      <OfflineOverlay />
      {/* 🎯 Referral overlay — mounted once at app root so it fires on
          every route. Sits above everything (z-[9999]). */}
      <ReferralOverlay
        show={overlay.show}
        variant={overlay.variant}
        onDismiss={overlay.dismiss}
      />
    </>
  );
};
const App = () => {
  return (
    <AuthProvider>
      <ConnectivityProvider>
        <AppContent />
      </ConnectivityProvider>
    </AuthProvider>
  );
};

export default App;