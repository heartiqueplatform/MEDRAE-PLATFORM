// src/navigation/routeImports.ts
//
// Single source of truth for lazy route imports.
// Every import here is verified against the actual module's exports:
//   - default export  →  import("./X")                    (lazy handles { default })
//   - named export    →  import("./X").then(m => ({ default: m.X }))
//
// Do NOT add a raw `import("./X")` for a named-export module — lazy()
// will white-screen because it expects { default: Component }.
//
// Both `App.tsx` (lazy()) and `routePreload.ts` (prefetch) consume these
// thunks, so there is exactly one module request per chunk.

// ── Auth / public (named exports) ────────────────────────────────────
export const LoginImport = () =>
    import("@/pages/Login").then((m) => ({ default: m.Login }));
export const RegisterImport = () =>
    import("@/pages/Register").then((m) => ({ default: m.Register }));

// ── Redirects (named) ────────────────────────────────────────────────
export const RedirectToRoleDashboardImport = () =>
    import("@/pages/RedirectToRoleDashboard").then((m) => ({
        default: m.RedirectToRoleDashboard,
    }));

// ── Dashboards (default) ─────────────────────────────────────────────
export const StudentDashboardImport = () =>
    import("@/pages/dashboard/student");
export const TutorDashboardImport = () =>
    import("@/pages/dashboard/tutor");
export const StaffDashboardImport = () =>
    import("@/pages/dashboard/staff");

// ── Main features ────────────────────────────────────────────────────
export const IndexImport = () => import("@/pages/Index");
export const FeedImport = () => import("@/pages/Feed");
export const QuizPageImport = () => import("@/pages/QuizPage");

// MedraeQuizzes is NAMED
export const MedraeQuizzesImport = () =>
    import("@/pages/MedraeQuizzes").then((m) => ({ default: m.MedraeQuizzes }));

// Nsc — default
export const NscDashboardImport = () =>
    import("@/modules/nsc/pages/NscDashboardPage");
export const NscOnboardingImport = () =>
    import("@/modules/nsc/pages/NscOnboardingPage");
export const NscChecklistImport = () =>
    import("@/modules/nsc/pages/NscChecklistPage");
export const NscPerformanceImport = () =>
    import("@/modules/nsc/pages/NscPerformancePage");
export const NscWrappedImport = () =>
    import("@/modules/nsc/pages/NscWrappedPage");
export const NscAchievementsImport = () =>
    import("@/modules/nsc/pages/NscAchievementsPage");

// Wrapped — default
export const WrappedImport = () => import("@/features/wrapped/WrappedPage");

// Named — MedTube
export const MedTubeImport = () =>
    import("@/pages/MedTube").then((m) => ({ default: m.MedTube }));

// Named — AIAssistant
export const AIAssistantImport = () =>
    import("@/pages/AIAssistant").then((m) => ({ default: m.AIAssistant }));

// Named — Calendar
export const CalendarImport = () =>
    import("@/pages/Calendar").then((m) => ({ default: m.Calendar }));

// Named — StudyProgress (in pages/Progress.tsx)
export const StudyProgressImport = () =>
    import("@/pages/Progress").then((m) => ({ default: m.StudyProgress }));

// Named — Resources
export const ResourcesImport = () =>
    import("@/pages/Resources").then((m) => ({ default: m.Resources }));

// Named — Notifications
export const NotificationsImport = () =>
    import("@/pages/Notifications").then((m) => ({ default: m.Notifications }));

// Named — Announcements
export const AnnouncementsImport = () =>
    import("@/pages/Announcements").then((m) => ({ default: m.Announcements }));

// Named — Feedback
export const FeedbackImport = () =>
    import("@/pages/Feedback").then((m) => ({ default: m.Feedback }));

// Named — Settings
export const SettingsImport = () =>
    import("@/pages/Settings").then((m) => ({ default: m.Settings }));

// Named — Subscription
export const SubscriptionImport = () =>
    import("@/pages/Subscription").then((m) => ({ default: m.Subscription }));

// Named — Profile
export const ProfileImport = () =>
    import("@/pages/Profile").then((m) => ({ default: m.Profile }));

// Default — MyMistakes
export const MyMistakesImport = () => import("@/pages/MyMistakes");

// Default — AssessmentNotes
export const AssessmentNotesImport = () => import("@/pages/AssessmentNotes");

// Default — HelpCenter
export const HelpCenterImport = () => import("@/pages/HelpCenter");

// Default — MenuPage
export const MenuPageImport = () => import("@/pages/MenuPage");

// Default — Guide
export const GuideImport = () => import("@/pages/Guide");

// Default — ContributePage
export const ContributeImport = () => import("@/pages/contribute");

// Default — SwitchAccount
export const SwitchAccountImport = () => import("@/pages/SwitchAccount");

// Default — StreakRestore
export const StreakRestoreImport = () => import("@/pages/StreakRestore");

// Default — LinkGenerator
export const LinkGeneratorImport = () => import("@/pages/LinkGenerator");

// Default — StudentAnalyticsPage
export const StudentAnalyticsImport = () =>
    import("@/pages/analytics/StudentAnalyticsPage");

// Default — StudentCoinsPage
export const StudentCoinsImport = () => import("@/pages/studentcoins");

// Default — CoinsAdminPage
export const CoinsAdminImport = () => import("@/pages/studentcoins/admin");

// Default — WalletLearnPage
export const WalletLearnImport = () => import("@/pages/studentcoins/learn");

// Default — CookiePolicyPage
export const CookiePolicyImport = () => import("@/pages/CookiePolicyPage");

// Default — TermsPage
export const TermsImport = () => import("@/pages/TermsPage");

// Default — PrivacyPolicyPage
export const PrivacyPolicyImport = () => import("@/pages/PrivacyPolicyPage");

// Default — ChallengePage (challenge/index)
export const ChallengeImport = () => import("@/pages/challenge/index");

// Default — AdminPodcastTest
export const AdminPodcastTestImport = () => import("@/pages/AdminPodcastTest");

// Default — ListenPage
export const ListenPageImport = () => import("@/pages/ListenPage");

// Default — SurvivalLayout
export const SurvivalLayoutImport = () =>
    import("@/pages/survival-hub/SurvivalLayout");

// Default — SurvivalHubDashboard (survival-hub/index)
export const SurvivalHubImport = () => import("@/pages/survival-hub/index");

// Default — Survival sub-pages
export const HousingImport = () => import("@/pages/survival-hub/Housing");
export const HospitalsImport = () => import("@/pages/survival-hub/Hospitals");
export const PlacementsImport = () =>
    import("@/pages/survival-hub/Placements");
export const AddHousingImport = () =>
    import("@/pages/survival-hub/AddHousing");
export const AddPlacementImport = () =>
    import("@/pages/survival-hub/AddPlacement");
export const PlacementDetailImport = () =>
    import("@/pages/survival-hub/PlacementDetail");
export const ExamBuddiesImport = () =>
    import("@/pages/survival-hub/ExamBuddiesPage");
export const ExamCentersImport = () =>
    import("@/pages/survival-hub/ExamCenters");
export const ReviewsImport = () => import("@/pages/survival-hub/ReviewsPage");

// ── Exams & simulation ──────────────────────────────────────────────
export const ExamCandidateInfoImport = () =>
    import("@/pages/exam/CandidateInfo");
export const ExamInstructionsImport = () =>
    import("@/pages/exam/InstructionPage");
export const ExamAccessImport = () => import("@/pages/exam/ExamAccessPage");
export const StudentResultsImport = () =>
    import("@/pages/exam/StudentResultsPage");
export const ResultsListImport = () => import("@/pages/exam/ResultsListPage");
export const TutorExamListImport = () =>
    import("@/pages/exam/tutor/ExamList");
export const TutorExamDetailsImport = () =>
    import("@/pages/exam/tutor/ExamDetails");
export const TutorLiveMonitorImport = () =>
    import("@/pages/exam/tutor/LiveMonitor");
export const TutorResultsImport = () =>
    import("@/pages/exam/tutor/ResultsPage");
export const SimCandidateInfoImport = () =>
    import("@/pages/quiz-simulation/CandidateInfo");
export const SimInstructionImport = () =>
    import("@/pages/quiz-simulation/InstructionPage");
export const SimulationImport = () =>
    import("@/pages/quiz-simulation/SimulationPage");

// ── Assessments (named barrel exports) ──────────────────────────────
export const AssessmentHomeImport = () =>
    import("@/pages/assessment").then((m) => ({ default: m.AssessmentHome }));
export const AssessmentQuestionImport = () =>
    import("@/pages/assessment").then((m) => ({
        default: m.AssessmentQuestion,
    }));
export const AssessmentResultsImport = () =>
    import("@/pages/assessment").then((m) => ({
        default: m.AssessmentResults,
    }));
export const AssessmentHistoryImport = () =>
    import("@/pages/assessment").then((m) => ({
        default: m.AssessmentHistory,
    }));

// ── Last minute revision ────────────────────────────────────────────
export const LastMinuteHomeImport = () =>
    import("@/pages/last-minute/LastMinuteHome");
export const LastMinuteGateImport = () =>
    import("@/pages/last-minute/LastMinuteGate");
export const LastMinuteReaderImport = () =>
    import("@/pages/last-minute/LastMinuteReader");

// ── Nursing curriculum ──────────────────────────────────────────────
export const NursingHomeImport = () => import("@/pages/nursing/NursingHome");
export const NursingSemesterImport = () =>
    import("@/pages/nursing/NursingSemester");
export const NursingModuleImport = () =>
    import("@/pages/nursing/NursingModule");
export const NursingUnitImport = () => import("@/pages/nursing/NursingUnit");
export const NursingQuizImport = () => import("@/pages/nursing/NursingQuiz");
export const TopicSearchImport = () => import("@/pages/nursing/TopicSearch");
export const NursingProgressImport = () =>
    import("@/pages/nursing/ProgressPage");
export const UnitSearchImport = () => import("@/pages/nursing/UnitSearch");

// ── Live classes (named barrel exports) ─────────────────────────────
export const LiveClassesDashboardImport = () =>
    import("@/pages/live-classes/LiveClassesDashboard").then((m) => ({
        default: m.LiveClassesDashboard,
    }));
export const CreateClassImport = () =>
    import("@/pages/live-classes/CreateClass").then((m) => ({
        default: m.CreateClass,
    }));
export const MyClassesImport = () =>
    import("@/pages/live-classes/MyClasses").then((m) => ({
        default: m.MyClasses,
    }));
export const ClassDetailsImport = () =>
    import("@/pages/live-classes/ClassDetails").then((m) => ({
        default: m.ClassDetails,
    }));

// ── GroupPay ────────────────────────────────────────────────────────
export const GroupPayHomeImport = () => import("@/pages/grouppay/index");
export const CreateGroupImport = () => import("@/pages/grouppay/create");
export const GroupDetailsImport = () => import("@/pages/grouppay/[id]");

// ── Market ──────────────────────────────────────────────────────────
export const MarketFeedImport = () => import("@/pages/market");
export const CreateListingImport = () => import("@/pages/market/create");
export const MyListingsImport = () => import("@/pages/market/my-listings");
export const ListingDetailImport = () => import("@/pages/market/[id]");

// ── NELDES (named) ──────────────────────────────────────────────────
export const NeldesScrollImport = () =>
    import("@/modules/neldes-scroll").then((m) => ({
        default: m.NeldesScrollScreen,
    }));

// ── Staff CPD pages (named barrel) ──────────────────────────────────
export const CpdDashboardImport = () =>
    import("@/staff-cpd/pages").then((m) => ({ default: m.CpdDashboard }));
export const CpdCatalogImport = () =>
    import("@/staff-cpd/pages").then((m) => ({ default: m.CpdCatalogPage }));
export const CpdActivityDetailImport = () =>
    import("@/staff-cpd/pages").then((m) => ({
        default: m.CpdActivityDetailPage,
    }));
export const CpdPlayerImport = () =>
    import("@/staff-cpd/pages").then((m) => ({ default: m.CpdPlayerPage }));
export const CpdAssessmentImport = () =>
    import("@/staff-cpd/pages").then((m) => ({ default: m.CpdAssessmentPage }));
export const CpdAssessmentResultsImport = () =>
    import("@/staff-cpd/pages").then((m) => ({
        default: m.CpdAssessmentResultsPage,
    }));
export const CpdMyProgressImport = () =>
    import("@/staff-cpd/pages").then((m) => ({
        default: m.CpdMyProgressPage,
    }));
export const CpdCertificatesImport = () =>
    import("@/staff-cpd/pages").then((m) => ({
        default: m.CpdCertificatesPage,
    }));
export const CpdCertificateViewImport = () =>
    import("@/staff-cpd/pages").then((m) => ({
        default: m.CpdCertificateViewPage,
    }));
export const CpdVerifyImport = () =>
    import("@/staff-cpd/pages").then((m) => ({ default: m.CpdVerifyPage }));
export const CpdBookmarksImport = () =>
    import("@/staff-cpd/pages").then((m) => ({
        default: m.CpdBookmarksPage,
    }));

// ── Staff CPD admin (named barrel) ──────────────────────────────────
export const CpdAdminLayoutImport = () =>
    import("@/staff-cpd/admin/index").then((m) => ({
        default: m.AdminLayout,
    }));
export const CpdAdminHomeImport = () =>
    import("@/staff-cpd/admin/index").then((m) => ({
        default: m.AdminHomePage,
    }));
export const CpdAdminActivitiesImport = () =>
    import("@/staff-cpd/admin/index").then((m) => ({
        default: m.ActivitiesListPage,
    }));
export const CpdAdminActivityEditorImport = () =>
    import("@/staff-cpd/admin/index").then((m) => ({
        default: m.ActivityEditorPage,
    }));
export const CpdAdminQuestionsImport = () =>
    import("@/staff-cpd/admin/index").then((m) => ({
        default: m.QuestionsPage,
    }));
export const CpdAdminCompletionsImport = () =>
    import("@/staff-cpd/admin/index").then((m) => ({
        default: m.CompletionsPage,
    }));
export const CpdAdminPeriodsImport = () =>
    import("@/staff-cpd/admin/index").then((m) => ({
        default: m.PeriodsPage,
    }));

// ── Staff CPD standalone (default) ──────────────────────────────────
export const ContributorReviewsImport = () =>
    import("@/staff-cpd/admin/ContributorReviewsPage");
export const ContributorApplyImport = () =>
    import("@/staff-cpd/pages/ContributorApplyPage");
export const MedraeCoinsPolicyImport = () =>
    import("@/staff-cpd/pages/MedraeCoinsPolicyPage");
export const CpdRedeemImport = () => import("@/staff-cpd/pages/CpdRedeemPage");
export const RedemptionsImport = () =>
    import("@/staff-cpd/admin/RedemptionsPage");
export const CoinConfigImport = () =>
    import("@/staff-cpd/admin/CoinConfigPage");

// ── SEO / landing / auth (default) ──────────────────────────────────
export const StudentLandingImport = () =>
    import("@/pages/landing/StudentLanding");
export const StaffLandingImport = () => import("@/pages/landing/StaffLanding");
export const TutorLandingImport = () => import("@/pages/landing/TutorLanding");
export const MedraeCoinsLandingImport = () =>
    import("@/pages/landing/MedraeCoinsLanding");
export const WorkbenchLandingImport = () =>
    import("@/pages/marketing/WorkbenchLanding");
export const ResetPasswordImport = () => import("@/pages/ResetPassword");
export const AuthCallbackImport = () => import("@/pages/AuthCallback");
export const RedirectHandlerImport = () => import("@/pages/RedirectHandler");
export const NotFoundImport = () => import("@/pages/NotFound");

// ── SEO (default) ───────────────────────────────────────────────────
export const NCKExamRevisionImport = () =>
    import("@/pages/seo/NCKExamRevisionPage");
export const NCKExamQuestionsImport = () =>
    import("@/pages/seo/NCKExamQuestionsPage");
export const NCKPastPapersImport = () =>
    import("@/pages/seo/NCKPastPapersPage");
export const KRCHNRevisionImport = () =>
    import("@/pages/seo/KRCHNRevisionPage");
export const NCKExamPreparationImport = () =>
    import("@/pages/seo/NCKExamPreparationPage");
export const NursingRevisionKenyaImport = () =>
    import("@/pages/seo/NursingRevisionKenyaPage");
export const MedraeNursingMeritCupImport = () =>
    import("@/pages/seo/MedraeNursingMeritCupPage");