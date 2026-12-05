"use client";
import { useNavigate, useLocation } from "react-router-dom";

import { Toaster } from "@/components/ui/toaster";
import { Outlet } from "react-router-dom";

import { useEffect, useState, useRef, useCallback, memo, lazy, Suspense } from "react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "./AppSidebar";
import { Header } from "./Header";
import { useUserProfile } from "@/hooks/useUserProfile";
import { supabase } from "@/lib/supabaseClient";
import { useUser, useSessionContext } from "@supabase/auth-helpers-react";
import { MusicPlayerProvider, useMusicPlayer } from "@/components/MusicPlayerProvider";


import { useUserRole } from "@/context/UserRoleContext";
// ✅ Import shared profile cache
import { getProfileCache, setProfileCache } from "@/lib/profileCache";
import { FloatingChatButton } from "../FloatingChatButton";
import { AdminNotificationPanel } from "@/components/AdminNotificationPanel";
import { ErrorBoundary } from "../ErrorBoundary";
import { TabStack } from "./TabStack";
import { NowPlayingBar } from "../NowPlayingBar";
// ✅ Lazy load heavy components
const FloatingChat = lazy(() => import("@/components/FloatingChat"));

interface DashboardLayoutProps {
  children: React.ReactNode;
  userRole?: "student" | "tutor" | "staff";
}

// ✅ Cache keys with 24-hour duration
const STREAK_CACHE_KEY = "dashboard_streak_cache";
const STREAK_DATE_KEY = "dashboard_streak_date";
const CACHE_DURATION = 24 * 60 * 60 * 1000;

// Cache helpers
const getCachedStreak = (): { streak: number; date: string } | null => {
  try {
    const cachedStreak = localStorage.getItem(STREAK_CACHE_KEY);
    const cachedDate = localStorage.getItem(STREAK_DATE_KEY);
    if (cachedStreak && cachedDate) {
      const streak = JSON.parse(cachedStreak);
      const date = cachedDate;
      const today = new Date().toISOString().split("T")[0];
      if (date === today) {
        return { streak: streak.data, date };
      }
    }
  } catch (e) { }
  return null;
};

const setCachedStreak = (streak: number) => {
  try {
    const today = new Date().toISOString().split("T")[0];
    localStorage.setItem(STREAK_CACHE_KEY, JSON.stringify({ data: streak, timestamp: Date.now() }));
    localStorage.setItem(STREAK_DATE_KEY, today);
  } catch (e) { }
};

let streakFetchInProgress = false;
let lastStreakFetchTime = 0;
const MIN_STREAK_FETCH_INTERVAL = 60 * 60 * 1000;

// -------------------------------------------------------------
// RightPanel Component
// -------------------------------------------------------------
// -------------------------------------------------------------
// RightPanel — intentionally removed. The chat is now owned
// exclusively by <FloatingChatButton /> (bottom-right pill).
// Phone → full-screen overlay. Desktop → 3-pane floating window.
// Keeping this stub avoids touching other imports/references.
// -------------------------------------------------------------
const RightPanel = memo((_props: { userId: string }) => null);
RightPanel.displayName = "RightPanel";

RightPanel.displayName = "RightPanel";

// -------------------------------------------------------------
// DashboardContent Component
// -------------------------------------------------------------
const DashboardContent = memo(({ user, role, streak, isDarkMode, toggleDarkMode, children, userId }: any) => {
  const loaderHiddenRef = useRef(false);
  const location = useLocation();
  const isListenRoute = location.pathname === "/listen";  // ── Defer NowPlayingBar mount one frame so the dashboard paints first ──
  const [showNowPlaying, setShowNowPlaying] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShowNowPlaying(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // ── Only mount the bar once at least one track exists ──
  const { tracks } = useMusicPlayer();
  const hasTracks = (tracks?.length ?? 0) > 0;

  // 🎯 Chat FAB only on student dashboard — matches the amber crown FAB.
  const showChatFab = location.pathname === "/dashboard/student";
  // Admin panel follows the same rule as the chat FAB
  const showAdminPanel = location.pathname === "/dashboard/student";
  useEffect(() => {
    if (!loaderHiddenRef.current && user && user.name && user.name !== "Unknown User") {
      loaderHiddenRef.current = true;
      if (typeof (window as any).hideMedraeLoader === 'function') {
        (window as any).hideMedraeLoader();
      }
    }
  }, [user]);
  // 🔥 PREFETCH: Warm the MusicPlayer chunk on boot so tapping Listen
  // is instant. Without this, the first tap waits for the lazy chunk
  // to download (3–10s on mobile), and `__studifyOpen` isn't defined
  // yet, so nothing happens.
  useEffect(() => {
    const warm = () => {
      import("@/components/MusicPlayer").catch(() => { });
    };
    // Idle callback so we don't compete with first paint
    if ("requestIdleCallback" in window) {
      (window as any).requestIdleCallback(warm, { timeout: 1500 });
    } else {
      setTimeout(warm, 800);
    }
  }, []);
  return (
    <div
      className="fixed inset-0 flex h-[100dvh] w-full overflow-hidden selection:bg-primary/30"
      style={{ backgroundColor: isDarkMode ? '#0d1117' : '#ffffff' }}
    >
      <div className="relative z-10 flex w-full h-full">
        <AppSidebar userRole={role} className="flex-shrink-0" />

        <div className="flex flex-col flex-1 min-w-0 h-full overflow-hidden max-w-[880px] mx-auto">
          {/* 🎯 Header + NowPlayingBar share a relative wrapper.
        NowPlayingBar is absolutely positioned, so it centers on the column. */}
          <div className="relative shrink-0">
            {location.pathname !== "/listen" && (
              <Header
                user={user}
                isDarkMode={isDarkMode}
                onToggleDarkMode={toggleDarkMode}
                streak={streak}
              />
            )}
            {location.pathname !== "/listen" && showNowPlaying && hasTracks && (
              <NowPlayingBar />
            )}
          </div>

          <main data-scroll-container className="flex-1 overflow-y-auto overflow-x-hidden hide-scrollbar outline-none">
            <div className="flex flex-col min-h-full">
              <div className="flex-1 pt-0 md:pt-4 px-0 md:px-4 lg:px-6">
                <TabStack />
              </div>
              {!isListenRoute && <div className="h-[68px] md:hidden shrink-0" />}
            </div>
          </main>

          <Toaster />
        </div>
      </div>

      {showChatFab && (
        <ErrorBoundary label="FloatingChatButton">
          <FloatingChatButton userId={userId || user?.id} />
        </ErrorBoundary>
      )}

      {showAdminPanel && (
        <ErrorBoundary label="AdminNotificationPanel">
          <AdminNotificationPanel />
        </ErrorBoundary>
      )}
    </div>
  );
});
DashboardContent.displayName = "DashboardContent";
// -------------------------------------------------------------
// Main DashboardLayout Component - Uses shared profileCache
// -------------------------------------------------------------
export function DashboardLayout({ children }: { children?: React.ReactNode }) {
  const { role: contextRole, refreshRole } = useUserRole();
  const { profile } = useUserProfile();
  const authUser = useUser();
  const navigate = useNavigate();
  // ✅ Don't use `isLoading` from useSessionContext — it blocks paint on mobile.
  //    We have our own cache-based gating (cachedUser, sharedCache).
  //    Auth will hydrate silently and update state when ready.
  const { isLoading: _authLoading } = useSessionContext();


  // ------------------------------
  // ⚡️ INSTANT DATA: Use shared profileCache immediately
  // ------------------------------

  // ✅ Get user from shared cache (same as Profile page)
  const cachedProfile = getProfileCache();

  // ✅ Instant role from localStorage
  const [userRole, setUserRole] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const cached = localStorage.getItem("last_known_role");
      return cached || "student";
    }
    return "student";
  });

  // ✅ Instant streak from 24-hour cache
  const [streak, setStreak] = useState<number>(() => {
    if (typeof window !== "undefined") {
      const cached = getCachedStreak();
      if (cached !== null) return cached.streak;
      return Number(localStorage.getItem("userStreak")) || 0;
    }
    return 0;
  });

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("medrae_dark_mode") === "true";
  });

  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  // ------------------------------
  // ✅ SYNC: When profile updates, update shared cache
  // ------------------------------
  useEffect(() => {
    if (!authUser?.id) return;

    const userData = profile || cachedProfile;
    if (userData && userData.name && userData.name !== "Unknown User") {
      // ✅ Update shared cache (same as Profile page)
      setProfileCache({
        name: userData.name,
        role: userData.role || "Student",
        avatar_url: userData.avatar_url || "/avatars/default.jpg",
      });

      // Also update localStorage for backward compatibility
      localStorage.setItem('userProfile', JSON.stringify({
        name: userData.name,
        role: userData.role,
        avatar_url: userData.avatar_url,
      }));
    }
  }, [authUser?.id, profile, cachedProfile]);

  // ------------------------------
  // ⚡️ SILENT ROLE VERIFICATION (background - no UI delay)
  // ------------------------------
  useEffect(() => {
    const verifyRoleSilently = async () => {
      if (!authUser?.id) return;

      try {
        // Use cached role immediately
        const cachedRole = localStorage.getItem(`userRole_${authUser.id}`);
        if (cachedRole && cachedRole !== userRole) {
          setUserRole(cachedRole);
          localStorage.setItem("last_known_role", cachedRole);
        }

        // 🔄 Background check - doesn't block UI
        const { data: profileData, error } = await supabase
          .from("profiles")
          .select("role")
          .eq("user_id", authUser.id)
          .single();

        if (!error && profileData?.role && profileData.role !== userRole) {
          setUserRole(profileData.role);
          localStorage.setItem(`userRole_${authUser.id}`, profileData.role);
          localStorage.setItem("last_known_role", profileData.role);

          // ✅ Update shared cache with role
          const currentCache = getProfileCache();
          if (currentCache) {
            setProfileCache({
              ...currentCache,
              role: profileData.role,
            });
          }

          localStorage.setItem("userProfile", JSON.stringify({ ...cachedProfile, role: profileData.role }));
          await refreshRole();
        }
      } catch (error) {
        // Silent fail - use cached role
      }
    };

    verifyRoleSilently();
  }, [authUser?.id]);

  // ------------------------------
  // Theme Sync
  // ------------------------------
  // ------------------------------
  // Theme Sync — single source of truth
  // ------------------------------
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("dark", isDarkMode);
    html.classList.toggle("light", !isDarkMode);
    // Keep the CSS var in sync for splash/loader
    html.style.setProperty("--bg-color", isDarkMode ? "#0d1117" : "#ffffff");
  }, [isDarkMode]);

  // ✅ Follow <html> class changes made anywhere (Header, Footer, Settings)
  useEffect(() => {
    const html = document.documentElement;
    const observer = new MutationObserver(() => {
      const isDark = html.classList.contains("dark");
      setIsDarkMode((prev) => (prev === isDark ? prev : isDark));
    });
    observer.observe(html, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const toggleDarkMode = useCallback(() => {
    const newMode = !isDarkMode;
    setIsDarkMode(newMode);
    localStorage.setItem("medrae_dark_mode", String(newMode));
    document.documentElement.classList.toggle("dark", newMode);
    document.documentElement.classList.toggle("light", !newMode);
    document.documentElement.style.setProperty(
      "--bg-color",
      newMode ? "#0d1117" : "#ffffff"
    );
    window.dispatchEvent(new CustomEvent("theme-changed", {
      detail: { isDarkMode: newMode },
    }));
  }, [isDarkMode]);
  // ------------------------------
  // ⚡️ OPTIMIZED Streak - 24-hour cache
  // ------------------------------
  const fetchStreak = useCallback(async () => {
    if (!authUser?.id || !isMounted.current) return;

    const cached = getCachedStreak();
    if (cached !== null) return;

    const now = Date.now();
    if (now - lastStreakFetchTime < MIN_STREAK_FETCH_INTERVAL) return;
    if (streakFetchInProgress) return;

    streakFetchInProgress = true;
    lastStreakFetchTime = now;

    try {
      const today = new Date().toISOString().split("T")[0];

      const { data: existing } = await supabase
        .from("login_activity")
        .select("id")
        .eq("user_id", authUser.id)
        .eq("login_date", today)
        .maybeSingle();

      if (!existing) {
        await supabase.from("login_activity").insert([{ user_id: authUser.id, login_date: today }]);
      }

      const { data, error } = await supabase
        .from("login_activity")
        .select("streak")
        .eq("user_id", authUser.id)
        .order("login_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data && isMounted.current) {
        const newStreak = data.streak || 0;
        setStreak(newStreak);
        localStorage.setItem("userStreak", String(newStreak));
        setCachedStreak(newStreak);
      }
    } catch (err) {
      console.error("Error fetching streak:", err);
    } finally {
      streakFetchInProgress = false;
    }
  }, [authUser?.id]);

  useEffect(() => {
    if (authUser?.id && isMounted.current) {
      const cached = getCachedStreak();
      if (cached === null) {
        fetchStreak();
      }
    }
  }, [authUser?.id, fetchStreak]);

  // Visibility change handler
  useEffect(() => {
    let visibilityTimeout: NodeJS.Timeout;
    const handleVisibilityChange = () => {
      if (!document.hidden && authUser?.id && isMounted.current) {
        const cached = getCachedStreak();
        if (cached === null) {
          if (visibilityTimeout) clearTimeout(visibilityTimeout);
          visibilityTimeout = setTimeout(() => {
            fetchStreak();
          }, 1000);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (visibilityTimeout) clearTimeout(visibilityTimeout);
    };
  }, [authUser?.id, fetchStreak]);

  // ==============================================================
  // ✅ BUILD USER FROM SHARED CACHE (SAME AS PROFILE PAGE)
  // ==============================================================

  // Get cached user from localStorage (works offline!)
  const cachedUser = (() => {
    try {
      const stored = localStorage.getItem('supabaseUser');
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      return null;
    }
  })();

  // ✅ BUILD USER OBJECT FROM SHARED CACHE FIRST
  const buildUser = () => {
    // 1. Try shared profile cache first (same as Profile page)
    const sharedCache = getProfileCache();
    if (sharedCache && sharedCache.name && sharedCache.name !== "Unknown User") {
      return {
        name: sharedCache.name,
        role: sharedCache.role || userRole || "Student",
        avatar: sharedCache.avatar_url || "/avatars/default.jpg",
        id: authUser?.id || cachedUser?.id || 'cached-user',
      };
    }

    // 2. Try profile from hook
    if (profile && profile.name && profile.name !== "Unknown User") {
      return {
        name: profile.name,
        role: profile.role || userRole || "Student",
        avatar: profile.avatar_url || "/avatars/default.jpg",
        id: authUser?.id || cachedUser?.id || 'cached-user',
      };
    }

    // 3. Try cached profile from localStorage
    if (cachedProfile && cachedProfile.name && cachedProfile.name !== "Unknown User") {
      return {
        name: cachedProfile.name,
        role: cachedProfile.role || userRole || "Student",
        avatar: cachedProfile.avatar_url || "/avatars/default.jpg",
        id: authUser?.id || cachedUser?.id || 'cached-user',
      };
    }

    // 4. Try supabaseUser as fallback
    if (cachedUser) {
      return {
        name: cachedUser.email?.split('@')[0] || "Nurse",
        role: userRole || "Student",
        avatar: "/avatars/default.jpg",
        id: cachedUser.id,
      };
    }

    return null;
  };

  const user = buildUser();

  // ✅ RULE 1: If we have ANY user data, SHOW DASHBOARD (happy path)
  if (user) {
    return (
      <SidebarProvider>
        <MusicPlayerProvider>
          <DashboardContent
            user={user}
            role={userRole || "student"}
            isDarkMode={isDarkMode}
            toggleDarkMode={toggleDarkMode}
            streak={streak}
            userId={user.id}
          >
            {children}
          </DashboardContent>
        </MusicPlayerProvider>
      </SidebarProvider>
    );
  }

  // ✅ RULE 2: No cached data AND no auth user AND auth is done loading → redirect.
  //            Never redirect while still hydrating.
  if (!authUser && !cachedUser && !_authLoading) {
    navigate("/login", { replace: true });
    return null;
  }

  // ✅ RULE 3: No user yet AND auth still hydrating → minimal shell so the
  //            transition isn't blank.
  if (!user && _authLoading) {
    return (
      <SidebarProvider>
        <MusicPlayerProvider>
          <DashboardContent
            user={{
              name: cachedUser?.email?.split('@')[0] || "Nurse",
              role: userRole || "student",
              avatar: "/avatars/default.jpg",
              id: cachedUser?.id || "hydrating",
            }}
            role={userRole || "student"}
            isDarkMode={isDarkMode}
            toggleDarkMode={toggleDarkMode}
            streak={streak}
            userId={cachedUser?.id || authUser?.id || "hydrating"}
          >
            {children}
          </DashboardContent>
        </MusicPlayerProvider>
      </SidebarProvider>
    );
  }

  // ✅ RULE 4: Final fallback — always render the dashboard.
  //            Never return null, never crash. Use whatever identity we can construct.
  const fallbackUser = {
    name:
      cachedUser?.email?.split('@')[0] ||
      authUser?.email?.split('@')[0] ||
      "Nurse",
    role: userRole || "Student",
    avatar: "/avatars/default.jpg",
    id: cachedUser?.id || authUser?.id || "unknown",
  };

  return (
    <SidebarProvider>
      <MusicPlayerProvider>
        <DashboardContent
          user={fallbackUser}
          role={userRole || "student"}
          isDarkMode={isDarkMode}
          toggleDarkMode={toggleDarkMode}
          streak={streak}
          userId={fallbackUser.id}
        >
          {children}
        </DashboardContent>
      </MusicPlayerProvider>
    </SidebarProvider>
  );
}