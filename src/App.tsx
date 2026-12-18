// src/App.tsx

// ─────────────────────────────────────────────────────────────
// IMPORTS — external
// ─────────────────────────────────────────────────────────────
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionContextProvider } from "@supabase/auth-helpers-react";
import { useEffect, useState, useCallback, lazy, Suspense } from "react";
import { toast } from "sonner";

// ─────────────────────────────────────────────────────────────
// IMPORTS — internal: core libs / providers
// ─────────────────────────────────────────────────────────────
import { supabase } from "./lib/supabaseClient";
import { initSound, loadSound } from "@/lib/soundManager";
import { AuthProvider, useAuth } from "@/context/AuthProvider";
import { ConnectivityProvider } from "@/context/ConnectivityContext";
import { UserRoleProvider } from "./context/UserRoleContext";
import { DrawerProvider } from "./contexts/DrawerContext";
import { SidebarProvider } from "@/components/ui/sidebar";

// ─────────────────────────────────────────────────────────────
// IMPORTS — internal: shell / layout / global UI (stay eager)
// ─────────────────────────────────────────────────────────────
import GlobalRealtimeListener from "@/components/GlobalRealtimeListener";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Footer } from "@/components/Footer";
import { BottomBar } from "@/components/ui/BottomBar";
import { NavProgressBar } from "@/navigation/NavProgressBar";
import { preloadAllRoutes } from "@/navigation/routePreload";
import RouteScrollManager from "@/components/RouteScrollManager";
import { RoutePrefetcher } from "@/components/RoutePrefetcher";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { DashboardLayout } from "./components/layout/DashboardLayout";
import { MusicPlayerProvider } from "@/components/MusicPlayerProvider";
import FloatingStreakCandle from "./components/FloatingStreakCandle";
import { ProfileIncompleteChecker } from "./components/ProfileIncompleteChecker";
import { GlobalDuelManager } from "./components/duel/GlobalDuelManager";
import { AdminNotificationPanel } from "@/components/AdminNotificationPanel";
import MaintenanceNotice from "./components/MaintenanceNotice";
import InstallPrompt from "@/components/pwa/InstallPrompt";
import UploadProgressPill from "./lib/UploadProgressPill";
import { HolidayPartyRibbon } from "./components/holiday";
import { OfflineOverlay } from "@/components/system/OfflineOverlay";
import { ReferralOverlay } from "@/components/referral/ReferralOverlay";
import { useReferralOverlayTrigger } from "@/hooks/useReferralOverlayTrigger";
import AIChatWidget from "@/components/AIChatWidget";
import StreakCandleWelcome from "@/components/FloatingStreakCandle";

// ─────────────────────────────────────────────────────────────
// IMPORTS — auth guards + LandingGate (stay eager — shell)
// ─────────────────────────────────────────────────────────────
import PublicOnlyRoute from "@/auth/PublicOnlyRoute";
import PrivateRoute from "@/auth/PrivateRoute";
import StaffOnlyRoute from "@/auth/StaffOnlyRoute";
import LandingGate from "./components/LandingGate";

// ─────────────────────────────────────────────────────────────
// IMPORTS — workbench (already lazy internally — keep as-is)
// ─────────────────────────────────────────────────────────────
import { workbenchRoutes } from "./workbench/routes";

// ─────────────────────────────────────────────────────────────
// IMPORTS — lazy route imports (single source of truth)
// ─────────────────────────────────────────────────────────────
import * as RI from "@/navigation/routeImports";
import MarketHistory from "./pages/market/MarketHistory";

// ─────────────────────────────────────────────────────────────
// LAZY COMPONENTS — every route component now code-split
// ─────────────────────────────────────────────────────────────

// Auth / public
const Login = lazy(RI.LoginImport);
const Register = lazy(RI.RegisterImport);
const ResetPassword = lazy(RI.ResetPasswordImport);
const AuthCallback = lazy(RI.AuthCallbackImport);
const RedirectToRoleDashboard = lazy(RI.RedirectToRoleDashboardImport);
const RedirectHandler = lazy(RI.RedirectHandlerImport);
const NotFound = lazy(RI.NotFoundImport);

// Landing
const StudentLanding = lazy(RI.StudentLandingImport);
const StaffLanding = lazy(RI.StaffLandingImport);
const TutorLanding = lazy(RI.TutorLandingImport);
const MedraeCoinsLanding = lazy(RI.MedraeCoinsLandingImport);
const WorkbenchLanding = lazy(RI.WorkbenchLandingImport);

// SEO
const NCKExamRevisionPage = lazy(RI.NCKExamRevisionImport);
const NCKExamQuestionsPage = lazy(RI.NCKExamQuestionsImport);
const NCKPastPapersPage = lazy(RI.NCKPastPapersImport);
const KRCHNRevisionPage = lazy(RI.KRCHNRevisionImport);
const NCKExamPreparationPage = lazy(RI.NCKExamPreparationImport);
const NursingRevisionKenyaPage = lazy(RI.NursingRevisionKenyaImport);
const MedraeNursingMeritCupPage = lazy(RI.MedraeNursingMeritCupImport);

// Dashboards
const StudentDashboard = lazy(RI.StudentDashboardImport);
const TutorDashboard = lazy(RI.TutorDashboardImport);
const StaffDashboard = lazy(RI.StaffDashboardImport);

// Main features
const Index = lazy(RI.IndexImport);
const Feed = lazy(RI.FeedImport);
const QuizPage = lazy(RI.QuizPageImport);
const MedraeQuizzes = lazy(RI.MedraeQuizzesImport);
const NscDashboardPage = lazy(RI.NscDashboardImport);
const NscOnboardingPage = lazy(RI.NscOnboardingImport);
const NscChecklistPage = lazy(RI.NscChecklistImport);
const NscPerformancePage = lazy(RI.NscPerformanceImport);
const NscWrappedPage = lazy(RI.NscWrappedImport);
const NscAchievementsPage = lazy(RI.NscAchievementsImport);
const WrappedPage = lazy(RI.WrappedImport);
const MedTube = lazy(RI.MedTubeImport);
const AIAssistant = lazy(RI.AIAssistantImport);
const Calendar = lazy(RI.CalendarImport);
const StudyProgress = lazy(RI.StudyProgressImport);
const Resources = lazy(RI.ResourcesImport);
const Notifications = lazy(RI.NotificationsImport);
const Announcements = lazy(RI.AnnouncementsImport);
const Feedback = lazy(RI.FeedbackImport);
const Settings = lazy(RI.SettingsImport);
const Subscription = lazy(RI.SubscriptionImport);
const Profile = lazy(RI.ProfileImport);
const MyMistakes = lazy(RI.MyMistakesImport);
const AssessmentNotes = lazy(RI.AssessmentNotesImport);
const HelpCenter = lazy(RI.HelpCenterImport);
const MenuPage = lazy(RI.MenuPageImport);
const Guide = lazy(RI.GuideImport);
const ContributePage = lazy(RI.ContributeImport);
const SwitchAccount = lazy(RI.SwitchAccountImport);
const StreakRestore = lazy(RI.StreakRestoreImport);
const LinkGenerator = lazy(RI.LinkGeneratorImport);
const StudentAnalyticsPage = lazy(RI.StudentAnalyticsImport);
const StudentCoinsPage = lazy(RI.StudentCoinsImport);
const CoinsAdminPage = lazy(RI.CoinsAdminImport);
const WalletLearnPage = lazy(RI.WalletLearnImport);
const CookiePolicyPage = lazy(RI.CookiePolicyImport);
const TermsPage = lazy(RI.TermsImport);
const PrivacyPolicyPage = lazy(RI.PrivacyPolicyImport);
const ChallengePage = lazy(RI.ChallengeImport);
const AdminPodcastTest = lazy(RI.AdminPodcastTestImport);
const ListenPage = lazy(RI.ListenPageImport);

// Survival hub
const SurvivalLayout = lazy(RI.SurvivalLayoutImport);
const SurvivalHubDashboard = lazy(RI.SurvivalHubImport);
const HousingPage = lazy(RI.HousingImport);
const HospitalsPage = lazy(RI.HospitalsImport);
const PlacementsPage = lazy(RI.PlacementsImport);
const AddHousingPage = lazy(RI.AddHousingImport);
const AddPlacementPage = lazy(RI.AddPlacementImport);
const PlacementDetailPage = lazy(RI.PlacementDetailImport);
const ExamBuddiesPage = lazy(RI.ExamBuddiesImport);
const ExamCenters = lazy(RI.ExamCentersImport);
const ReviewsPage = lazy(RI.ReviewsImport);

// Exams & simulation
const ExamCandidateInfo = lazy(RI.ExamCandidateInfoImport);
const ExamInstructions = lazy(RI.ExamInstructionsImport);
const ExamAccessPage = lazy(RI.ExamAccessImport);
const StudentResultsPage = lazy(RI.StudentResultsImport);
const ResultsListPage = lazy(RI.ResultsListImport);
const TutorExamList = lazy(RI.TutorExamListImport);
const TutorExamDetails = lazy(RI.TutorExamDetailsImport);
const TutorLiveMonitor = lazy(RI.TutorLiveMonitorImport);
const TutorResultsPage = lazy(RI.TutorResultsImport);
const CandidateInfo = lazy(RI.SimCandidateInfoImport);
const InstructionPage = lazy(RI.SimInstructionImport);
const SimulationPage = lazy(RI.SimulationImport);

// Assessments
const AssessmentHome = lazy(RI.AssessmentHomeImport);
const AssessmentQuestion = lazy(RI.AssessmentQuestionImport);
const AssessmentResults = lazy(RI.AssessmentResultsImport);
const AssessmentHistory = lazy(RI.AssessmentHistoryImport);

// Last minute
const LastMinuteHome = lazy(RI.LastMinuteHomeImport);
const LastMinuteGate = lazy(RI.LastMinuteGateImport);
const LastMinuteReader = lazy(RI.LastMinuteReaderImport);

// Nursing
const NursingHome = lazy(RI.NursingHomeImport);
const NursingSemester = lazy(RI.NursingSemesterImport);
const NursingModule = lazy(RI.NursingModuleImport);
const NursingUnit = lazy(RI.NursingUnitImport);
const NursingQuiz = lazy(RI.NursingQuizImport);
const TopicSearch = lazy(RI.TopicSearchImport);
const ProgressPage = lazy(RI.NursingProgressImport);
const UnitSearch = lazy(RI.UnitSearchImport);

// Live classes
const LiveClassesDashboard = lazy(RI.LiveClassesDashboardImport);
const CreateClass = lazy(RI.CreateClassImport);
const MyClasses = lazy(RI.MyClassesImport);
const ClassDetails = lazy(RI.ClassDetailsImport);

// GroupPay
const GroupPayHome = lazy(RI.GroupPayHomeImport);
const CreateGroupPage = lazy(RI.CreateGroupImport);
const GroupDetailsPage = lazy(RI.GroupDetailsImport);

// Market
const MarketFeed = lazy(RI.MarketFeedImport);
const CreateListingPage = lazy(RI.CreateListingImport);
const MyListings = lazy(RI.MyListingsImport);
const ListingDetail = lazy(RI.ListingDetailImport);

// NELDES
const NeldesScrollScreen = lazy(RI.NeldesScrollImport);

// Staff CPD pages
const CpdDashboard = lazy(RI.CpdDashboardImport);
const CpdCatalogPage = lazy(RI.CpdCatalogImport);
const CpdActivityDetailPage = lazy(RI.CpdActivityDetailImport);
const CpdPlayerPage = lazy(RI.CpdPlayerImport);
const CpdAssessmentPage = lazy(RI.CpdAssessmentImport);
const CpdAssessmentResultsPage = lazy(RI.CpdAssessmentResultsImport);
const CpdMyProgressPage = lazy(RI.CpdMyProgressImport);
const CpdCertificatesPage = lazy(RI.CpdCertificatesImport);
const CpdCertificateViewPage = lazy(RI.CpdCertificateViewImport);
const CpdVerifyPage = lazy(RI.CpdVerifyImport);
const CpdBookmarksPage = lazy(RI.CpdBookmarksImport);

// Staff CPD admin
const AdminLayout = lazy(RI.CpdAdminLayoutImport);
const AdminHomePage = lazy(RI.CpdAdminHomeImport);
const ActivitiesListPage = lazy(RI.CpdAdminActivitiesImport);
const ActivityEditorPage = lazy(RI.CpdAdminActivityEditorImport);
const QuestionsPage = lazy(RI.CpdAdminQuestionsImport);
const CompletionsPage = lazy(RI.CpdAdminCompletionsImport);
const PeriodsPage = lazy(RI.CpdAdminPeriodsImport);

// Staff CPD standalone
const ContributorReviewsPage = lazy(RI.ContributorReviewsImport);
const ContributorApplyPage = lazy(RI.ContributorApplyImport);
const MedraeCoinsPolicyPage = lazy(RI.MedraeCoinsPolicyImport);
const CpdRedeemPage = lazy(RI.CpdRedeemImport);
const RedemptionsPage = lazy(RI.RedemptionsImport);
const CoinConfigPage = lazy(RI.CoinConfigImport);

// Bot
const MedraeBot = lazy(() =>
  import("./components/MedraeBot").then((m) => ({ default: m.default }))
);

// Podcast stack
const MusicPlayer = lazy(() =>
  import("@/components/MusicPlayer").then((m) => ({ default: m.MusicPlayer }))
);
const NowPlayingBar = lazy(() =>
  import("@/components/NowPlayingBar").then((m) => ({ default: m.NowPlayingBar }))
);

// ═══════════════════════════════════════════════════════════════
// PAGE FALLBACK
// ═══════════════════════════════════════════════════════════════
const PageFallback = () => (
  <div className="fixed inset-0 flex items-center justify-center bg-background">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
  </div>
);

// ═══════════════════════════════════════════════════════════════
// PROFILE CACHE
// ═══════════════════════════════════════════════════════════════
const PROFILE_CACHE_KEY = "app_user_profile_cache";
const CACHE_DURATION = 24 * 60 * 60 * 1000;

const isOfflineHint = () =>
  typeof navigator !== "undefined" && navigator.onLine === false;

const getCachedProfile = () => {
  try {
    const cached = localStorage.getItem(PROFILE_CACHE_KEY);
    if (!cached) return null;
    const { data, timestamp } = JSON.parse(cached);
    if (isOfflineHint()) return data;
    if (Date.now() - timestamp < CACHE_DURATION) return data;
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
    localStorage.setItem(
      PROFILE_CACHE_KEY,
      JSON.stringify({ data: profile, timestamp: Date.now() })
    );
  } catch (error) {
    console.error("Failed to cache profile:", error);
  }
};

// ═══════════════════════════════════════════════════════════════
// REACT QUERY
// ═══════════════════════════════════════════════════════════════
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      onError: (error: any) => {
        toast.error("Something went wrong", {
          description:
            error?.message || "Failed to fetch data. Please try again.",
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

// ═══════════════════════════════════════════════════════════════
// ROUTE GATE CONSTANTS
// ═══════════════════════════════════════════════════════════════
const FULLSCREEN_BOTTOMBAR_HIDDEN = [
  "/medtube", "/market", "/survival-hub", "/quiz", "/Medrae-quizzes",
  "/subscription", "/grouppay", "/settings", "/feedback", "/help",
  "/profile", "/notifications", "/announcements", "/resources",
  "/assessment-notes", "/last-minute", "/challenge", "/assessments",
  "/exam", "/cpd", "/wallet", "/wallet/admin", "/contribute", "/neldes",
  "/share", "/workbench", "/simulation", "/quiz-simulation", "/listen",
];

const FOOTER_HIDDEN_PREFIXES = [
  "/switch-account", "/reset-password", "/menu", "/listen", "/terms",
  "/privacy", "/chat", "/medtube", "/quiz", "/404", "/quiz-simulation",
  "/simulation", "/subscription", "/grouppay", "/settings", "/feedback",
  "/help", "/profile", "/notifications", "/announcements", "/exam",
  "/survival-hub", "/live-classes", "/nursing/quiz", "/streak/restore",
  "/share", "/neldes", "/workbench", "/wrapped", "/challenge", "/nsc",
  "/contribute", "/market",
];

const PLAYER_HIDDEN_PREFIXES = [
  "/quiz-simulation", "/simulation", "/exam", "/tutor/exams", "/listen",
];

// ═══════════════════════════════════════════════════════════════
// AI WRAPPER
// ═══════════════════════════════════════════════════════════════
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

// ═══════════════════════════════════════════════════════════════
// BOTTOM BAR WRAPPER
// ═══════════════════════════════════════════════════════════════
const BottomBarWrapper = () => {
  const location = useLocation();
  const publicPaths = ["/", "/login", "/register"];

  const FullscreenAware = () => {
    const inner = useLocation();
    if (FULLSCREEN_BOTTOMBAR_HIDDEN.some((p) => inner.pathname.startsWith(p)))
      return null;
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

  if (typeof window !== "undefined" && window.innerWidth < 768) return null;

  const showBottomBar = !publicPaths.includes(location.pathname);
  if (!showBottomBar) return null;
  return <BottomBar unreadCount={0} unreadAnnouncements={0} />;
};

// ═══════════════════════════════════════════════════════════════
// FOOTER GATE
// ═══════════════════════════════════════════════════════════════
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
      window.removeEventListener(
        "referral-popup-visibility",
        onReferralVisibility
      );
  }, []);

  useEffect(() => {
    if (!user) {
      setShellReady(false);
      return;
    }
    setPlayerOpen(false);
    const t = setTimeout(() => setShellReady(true), 80);
    return () => clearTimeout(t);
  }, [user, location.pathname]);

  if (!user) return null;
  if (!shellReady) return null;
  if (playerOpen) return null;
  if (referralOpen) return null;
  if (FOOTER_HIDDEN_PREFIXES.some((p) => location.pathname.startsWith(p)))
    return null;
  return <Footer />;
};

// ═══════════════════════════════════════════════════════════════
// GLOBAL MUSIC PLAYER GATE
// ═══════════════════════════════════════════════════════════════
const GlobalMusicPlayerGate = () => {
  const location = useLocation();
  const [playerOpen, setPlayerOpen] = useState(false);

  useEffect(() => {
    const handlePlayerVisibility = (e: Event) => {
      const detail = (e as CustomEvent<{ open: boolean }>).detail;
      setPlayerOpen(!!detail?.open);
    };
    window.addEventListener("music-player-visibility", handlePlayerVisibility);
    return () =>
      window.removeEventListener(
        "music-player-visibility",
        handlePlayerVisibility
      );
  }, []);

  if (PLAYER_HIDDEN_PREFIXES.some((p) => location.pathname.startsWith(p)))
    return null;
  if (location.pathname.startsWith("/listen")) return null;

  return (
    <>
      {!playerOpen && (
        <ErrorBoundary label="NowPlayingBar" fallback={null}>
          <Suspense fallback={null}>
            <NowPlayingBar />
          </Suspense>
        </ErrorBoundary>
      )}
      <ErrorBoundary label="MusicPlayer" fallback={null}>
        <Suspense fallback={null}>
          <MusicPlayer />
        </Suspense>
      </ErrorBoundary>
    </>
  );
};

// ═══════════════════════════════════════════════════════════════
// PWA UPDATE TOAST LISTENER
// ═══════════════════════════════════════════════════════════════
// 🆕 Listens for `pwa-sw-updated` from main.tsx (which itself comes
// from sw.ts's activate postMessage) → shows a friendly "Update
// available" toast. The user decides when to reload so they don't
// lose a quiz mid-answer.
const PWAUpdateListener = () => {
  useEffect(() => {
    const onSwUpdated = () => {
      // Don't spam the toast if user is currently in an exam
      const isInExam =
        window.location.pathname.includes("/exam") ||
        window.location.pathname.includes("/simulation");

      if (isInExam) {
        console.log("[App] PWA update delayed — user in exam");
        return;
      }

      toast.success("Update available", {
        description: "A new version of Medrae is ready. Tap to refresh.",
        duration: 8000,
        action: {
          label: "Reload",
          onClick: () => {
            // Use the exposed __pwa API from main.tsx so the SW
            // takes over cleanly before we reload
            const api = (window as any).__pwa;
            if (api?.updateApp) {
              api.updateApp();
            } else {
              window.location.reload();
            }
          },
        },
      });
    };

    window.addEventListener("pwa-sw-updated", onSwUpdated);
    return () => window.removeEventListener("pwa-sw-updated", onSwUpdated);
  }, []);

  return null;
};

// ═══════════════════════════════════════════════════════════════
// APP CONTENT
// ═══════════════════════════════════════════════════════════════
const AppContent = () => {
  const { user, loading } = useAuth();
  const [forceLogout, setForceLogout] = useState(false);

  const overlay = useReferralOverlayTrigger({ userId: user?.id ?? null });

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

  const [profile, setProfile] = useState<any>(() =>
    typeof window !== "undefined" ? getCachedProfileAny() : null
  );

  const fetchUserProfile = useCallback(async () => {
    if (!user) return;

    const anyCache = getCachedProfileAny();
    if (anyCache) setProfile(anyCache);

    const fresh = getCachedProfile();
    if (fresh) return;
    if (isOfflineHint()) return;

    try {
      const { data: profileData, error } = await supabase
        .from("profiles")
        .select("user_id, name, username, role, avatar_url, institution")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!error && profileData) {
        setProfile(profileData);
        setCachedProfile(profileData);
      }
    } catch (err) {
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
      ["ui-tap", "/sounds/Uitap.mp3"],
    ];
    soundFiles.forEach(([name, src]) => {
      const audio = loadSound(name, src);
      if (audio) audio.load();
    });
    initSound();
  }, []);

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

    performHeartbeat();
    const interval = setInterval(performHeartbeat, 60_000);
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
        console.warn("[App] badge update failed:", err);
      }
    };

    updateBadge();
    const onVis = () => {
      if (!document.hidden) updateBadge();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [user]);

  useEffect(() => {
    preloadAllRoutes(400);
  }, []);

  return (
    <>
      <DrawerProvider>
        {forceLogout && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999]">
            <div className="max-w-md w-full bg-white dark:bg-gray-900 shadow-lg rounded-2xl p-6 text-center mx-4">
              <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">
                Session Ended
              </h2>
              <p className="mt-3 text-gray-700 dark:text-gray-300 text-sm leading-relaxed">
                For your security, we've recently upgraded our system. Your
                previous session has been ended. Please log in again to
                continue using your account safely.
              </p>
              <button
                onClick={() => window.location.reload()}
                className="mt-5 px-6 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors duration-200"
              >
                Log In Again
              </button>
              <p className="mt-3 text-gray-500 dark:text-gray-400 text-xs">
                If you did not log out, we recommend changing your password
                immediately to keep your account secure.
              </p>
              <p className="mt-2 text-gray-500 dark:text-gray-400 text-xs">
                Make sure to always use only one account. Multiple accounts
                may lead to being banned.
              </p>
            </div>
          </div>
        )}

        <SessionContextProvider supabaseClient={supabase}>
          <QueryClientProvider client={queryClient}>
            <GlobalRealtimeListener />
            <NavProgressBar />
            <AdminNotificationPanel />

            {/* 🆕 PWA update toast listener — must be inside providers so it can use sonner */}
            <PWAUpdateListener />

            <TooltipProvider>
              <Toaster />
              <Sonner />
              <SidebarProvider>
                <MusicPlayerProvider>
                  <UserRoleProvider>
                    <GlobalDuelManager />
                    <StreakCandleWelcome />

                    <AIWrapper>
                      <RouteScrollManager />
                      <RoutePrefetcher />
                      <MaintenanceNotice />

                      <ErrorBoundary label="Routes">
                        <Suspense fallback={<PageFallback />}>
                          <Routes>
                            {/* ── Public ── */}
                            <Route path="/go/:code" element={<RedirectHandler />} />
                            <Route path="/" element={<LandingGate />} />
                            <Route path="/for/student" element={<StudentLanding />} />
                            <Route path="/for/staff" element={<StaffLanding />} />
                            <Route path="/for/tutor" element={<TutorLanding />} />
                            <Route path="/medrae-coins" element={<MedraeCoinsLanding />} />
                            <Route path="/for/workbench" element={<WorkbenchLanding />} />

                            {/* ── Auth ── */}
                            <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
                            <Route path="/register" element={<PublicOnlyRoute><Register /></PublicOnlyRoute>} />
                            <Route path="/redirect" element={<RedirectToRoleDashboard />} />
                            <Route path="/reset-password" element={<ResetPassword />} />
                            <Route path="/auth/callback" element={<AuthCallback />} />

                            {/* ── SEO ── */}
                            <Route path="/nck-exam-revision" element={<NCKExamRevisionPage />} />
                            <Route path="/nck-exam-questions" element={<NCKExamQuestionsPage />} />
                            <Route path="/nck-past-papers" element={<NCKPastPapersPage />} />
                            <Route path="/krchn-revision" element={<KRCHNRevisionPage />} />
                            <Route path="/nck-exam-preparation" element={<NCKExamPreparationPage />} />
                            <Route path="/nursing-revision-kenya" element={<NursingRevisionKenyaPage />} />
                            <Route path="/medrae-nursing-merit-cup" element={<MedraeNursingMeritCupPage />} />
                            <Route path="/admin/podcast-test" element={<AdminPodcastTest />} />
                            <Route path="/dashboard" element={<RedirectToRoleDashboard />} />

                            {/* ── Persistent Dashboard Layout ── */}
                            <Route element={<PrivateRoute><DashboardLayout /></PrivateRoute>}>
                              <Route path="/dashboard/student" element={null} />
                              <Route path="/dashboard/tutor" element={<TutorDashboard />} />
                              <Route path="/dashboard/staff" element={<StaffDashboard />} />
                              <Route path="/analytics" element={<StudentAnalyticsPage />} />

                              <Route
                                path="/listen"
                                element={
                                  <Suspense
                                    fallback={<div className="fixed inset-0 bg-[#0d1117]" />}
                                  >
                                    <ListenPage />
                                  </Suspense>
                                }
                              />

                              <Route path="/menu" element={<MenuPage />} />
                              <Route path="/ai-assistant" element={<AIAssistant />} />
                              <Route path="/calendar" element={<Calendar />} />
                              <Route path="/feed" element={null} />
                              <Route path="/streak/restore" element={<StreakRestore />} />
                              <Route path="/guide" element={<Guide />} />
                            </Route>

                            {/* ── Survival Hub ── */}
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

                            {/* ── Workbench ── */}
                            {workbenchRoutes}

                            {/* ── Staff CPD module ── */}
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
                            <Route path="/cpd/admin" element={<StaffOnlyRoute><AdminLayout /></StaffOnlyRoute>}>
                              <Route index element={<AdminHomePage />} />
                              <Route path="activities" element={<ActivitiesListPage />} />
                              <Route path="activities/:id" element={<ActivityEditorPage />} />
                              <Route path="contributors" element={<ContributorReviewsPage />} />
                              <Route path="questions" element={<QuestionsPage />} />
                              <Route path="completions" element={<CompletionsPage />} />
                              <Route path="periods" element={<PeriodsPage />} />
                              <Route path="redemptions" element={<RedemptionsPage />} />
                              <Route path="coin-config" element={<CoinConfigPage />} />
                            </Route>

                            {/* ── Full-screen independent pages ── */}
                            <Route path="/medtube" element={<PrivateRoute><MedTube /></PrivateRoute>} />
                            <Route path="/quiz" element={<PrivateRoute><QuizPage /></PrivateRoute>} />
                            <Route path="/Medrae-quizzes" element={<PrivateRoute><MedraeQuizzes /></PrivateRoute>} />
                            <Route path="/nsc/achievements" element={<PrivateRoute><NscAchievementsPage /></PrivateRoute>} />
                            <Route path="/nsc" element={<PrivateRoute><NscDashboardPage /></PrivateRoute>} />
                            <Route path="/nsc/onboarding" element={<PrivateRoute><NscOnboardingPage /></PrivateRoute>} />
                            <Route path="/nsc/checklist" element={<PrivateRoute><NscChecklistPage /></PrivateRoute>} />
                            <Route path="/nsc/performance" element={<PrivateRoute><NscPerformancePage /></PrivateRoute>} />
                            <Route path="/nsc/wrapped" element={<PrivateRoute><NscWrappedPage /></PrivateRoute>} />
                            <Route path="/wrapped" element={<PrivateRoute><WrappedPage /></PrivateRoute>} />
                            <Route path="/simulation/candidate" element={<PrivateRoute><CandidateInfo /></PrivateRoute>} />
                            <Route path="/quiz-simulation/candidate" element={<PrivateRoute><CandidateInfo /></PrivateRoute>} />
                            <Route path="/quiz-simulation/instructions" element={<PrivateRoute><InstructionPage /></PrivateRoute>} />
                            <Route path="/progress" element={<StudyProgress />} />
                            <Route path="/challenge" element={<PrivateRoute><ChallengePage /></PrivateRoute>} />

                            {/* ── Market ── */}
                            <Route path="/market" element={<PrivateRoute><MarketFeed user={user} profile={profile} /></PrivateRoute>} />
                            <Route path="/market/create" element={<PrivateRoute><CreateListingPage user={user} profile={profile} /></PrivateRoute>} />
                            <Route path="/market/my-listings" element={<PrivateRoute><MyListings /></PrivateRoute>} />
                            <Route path="/market/:id" element={<PrivateRoute><ListingDetail /></PrivateRoute>} />
                            <Route path="/market/history" element={<PrivateRoute><MarketHistory /></PrivateRoute>} />

                            {/* ── Assessments ── */}
                            <Route path="/assessments" element={<PrivateRoute><AssessmentHome /></PrivateRoute>} />
                            <Route path="/assessments/search" element={<PrivateRoute><AssessmentHome /></PrivateRoute>} />
                            <Route path="/assessments/history" element={<PrivateRoute><AssessmentHistory /></PrivateRoute>} />
                            <Route path="/assessments/:slug" element={<PrivateRoute><AssessmentQuestion /></PrivateRoute>} />
                            <Route path="/assessments/:slug/results/:attemptId" element={<PrivateRoute><AssessmentResults /></PrivateRoute>} />

                            {/* ── Nursing ── */}
                            <Route path="/nursing" element={<PrivateRoute><NursingHome /></PrivateRoute>} />
                            <Route path="/nursing/:yearId" element={<PrivateRoute><NursingSemester /></PrivateRoute>} />
                            <Route path="/nursing/:yearId/:semId" element={<PrivateRoute><NursingModule /></PrivateRoute>} />
                            <Route path="/nursing/:yearId/:semId/:moduleId" element={<PrivateRoute><NursingUnit /></PrivateRoute>} />
                            <Route path="/nursing/quiz/:topicId" element={<PrivateRoute><NursingQuiz /></PrivateRoute>} />
                            <Route path="/nursing/search" element={<PrivateRoute><TopicSearch /></PrivateRoute>} />
                            <Route path="/nursing/progress" element={<PrivateRoute><ProgressPage /></PrivateRoute>} />
                            <Route path="/nursing/unit-search" element={<PrivateRoute><UnitSearch /></PrivateRoute>} />

                            {/* ── User pages ── */}
                            <Route path="/my-mistakes" element={<PrivateRoute><MyMistakes /></PrivateRoute>} />
                            <Route path="/switch-account" element={<PrivateRoute><SwitchAccount /></PrivateRoute>} />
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

                            {/* ── GroupPay ── */}
                            <Route path="/grouppay" element={<PrivateRoute><GroupPayHome /></PrivateRoute>} />
                            <Route path="/grouppay/create" element={<PrivateRoute><CreateGroupPage /></PrivateRoute>} />
                            <Route path="/grouppay/:id" element={<PrivateRoute><GroupDetailsPage /></PrivateRoute>} />

                            {/* ── Legal / settings ── */}
                            <Route path="/settings" element={<PrivateRoute><Settings /></PrivateRoute>} />
                            <Route path="/terms" element={<TermsPage />} />
                            <Route path="/cookies" element={<CookiePolicyPage />} />
                            <Route path="/privacy" element={<PrivacyPolicyPage />} />

                            {/* ── Simulation / Exam ── */}
                            <Route path="/simulation/:paper_id" element={<SimulationPage />} />
                            <Route path="/exam/access/:paper_id" element={<ExamAccessPage />} />
                            <Route path="/neldes" element={<PrivateRoute><NeldesScrollScreen /></PrivateRoute>} />
                            <Route path="/exam" element={<Navigate to="/exam/candidate" />} />
                            <Route path="/exam/candidate" element={<PrivateRoute><ExamCandidateInfo /></PrivateRoute>} />
                            <Route path="/exam/instructions/:paper_id" element={<PrivateRoute><ExamInstructions /></PrivateRoute>} />
                            <Route path="/exam/access/:paper_id" element={<PrivateRoute><ExamAccessPage /></PrivateRoute>} />
                            <Route path="/exam/:paper_id/results" element={<PrivateRoute><StudentResultsPage /></PrivateRoute>} />
                            <Route path="/exam/results" element={<PrivateRoute><ResultsListPage /></PrivateRoute>} />
                            <Route path="/share" element={<PrivateRoute><LinkGenerator /></PrivateRoute>} />

                            {/* ── Tutor exam control ── */}
                            <Route path="/tutor/exams" element={<PrivateRoute><TutorExamList /></PrivateRoute>} />
                            <Route path="/tutor/exams/:paper_id" element={<PrivateRoute><TutorExamDetails /></PrivateRoute>} />
                            <Route path="/tutor/exams/:paper_id/live" element={<PrivateRoute><TutorLiveMonitor /></PrivateRoute>} />
                            <Route path="/tutor/exams/:paper_id/results" element={<PrivateRoute><TutorResultsPage /></PrivateRoute>} />

                            {/* ── Live classes ── */}
                            <Route path="/my-classes" element={<MyClasses />} />
                            <Route path="/live-classes/:id" element={<ClassDetails />} />
                            <Route path="/live-classes" element={<LiveClassesDashboard />} />
                            <Route path="/live-classes/create" element={<CreateClass />} />

                            {/* ── 404 ── */}
                            <Route path="/404" element={<NotFound />} />
                            <Route path="*" element={<Navigate to="/404" replace />} />
                          </Routes>
                        </Suspense>
                      </ErrorBoundary>

                      <GlobalMusicPlayerGate />

                      {!loading && (
                        <>
                          <ErrorBoundary label="Footer" fallback={null}>
                            <FooterGate user={user} />
                          </ErrorBoundary>
                          <ErrorBoundary label="InstallPrompt" fallback={null}>
                            <InstallPrompt />
                          </ErrorBoundary>
                          <ErrorBoundary label="BottomBar" fallback={null}>
                            <BottomBarWrapper />
                          </ErrorBoundary>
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

      <UploadProgressPill />
      <HolidayPartyRibbon
        userName={profile?.name ?? user?.email?.split("@")[0]}
      />
      <OfflineOverlay />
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