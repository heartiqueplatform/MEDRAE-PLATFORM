// Header.tsx - SINGLE SOURCE OF TRUTH using shared profileCache
import { useEffect, useState, useCallback, useRef, memo, useMemo } from "react";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useOnlineUsers } from "@/hooks/useOnlineUsers";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { Bell, User, Settings, Menu, Flame, VolumeOff, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useSidebar } from "@/components/ui/sidebar";
import { playSound, isSoundMuted, toggleSoundMute } from "@/lib/soundManager";
import AllUsersPopover from "@/components/AllUsersPopover";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";

import { useToast } from "@/components/ui/use-toast";
import { UserProfileModal } from "@/components/UserProfileModal";
import { HangingOrnaments } from "@/components/holiday";
import {
  getProfileCache,
  setProfileCache,
  purgeForeignProfileCaches,
} from "@/lib/profileCache";
import { getCachedPremium, resolveSubscription } from "@/lib/subscription";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { SettingsSheet } from "@/components/SettingsSheet";
import { NotificationBell } from "../ui/NotificationBell";
import { ProfileNameModal } from "@/components/ProfileNameModal";

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function roleFromAuthUser(authUser: any): string | null {
  const raw = authUser?.user_metadata?.role;
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "student" || cleaned === "tutor" || cleaned === "staff") {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return null;
}

/** First 2 words of a name — "Nurse John Kamau" → "Nurse John" */
function displayName(name?: string | null): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  return parts.slice(0, 2).join(" ");
}

const CACHE_VERSION = "v2";
const CACHE_DURATION = 30 * 60 * 1000;
const BACKGROUND_UPDATE_INTERVAL = 5 * 60 * 1000;
const PROFILE_FETCH_COOLDOWN_MS = 10 * 60 * 1000;
const WRITE_DEBOUNCE_MS = 400;

const scopedKey = (key: string, userId?: string | null) =>
  userId ? `${key}_${userId}` : key;

const getCached = (key: string, userId?: string | null) => {
  try {
    const cached = localStorage.getItem(`${CACHE_VERSION}_${scopedKey(key, userId)}`);
    if (cached) {
      const { data, timestamp } = JSON.parse(cached);
      if (Date.now() - timestamp < CACHE_DURATION) return data;
    }
  } catch { /* silent */ }
  return null;
};

const setCached = (key: string, data: any, userId?: string | null) => {
  try {
    localStorage.setItem(
      `${CACHE_VERSION}_${scopedKey(key, userId)}`,
      JSON.stringify({ data, timestamp: Date.now() })
    );
  } catch { /* silent */ }
};

const getCachedAny = <T,>(key: string, userId?: string | null): T | null => {
  try {
    const raw = localStorage.getItem(`${CACHE_VERSION}_${scopedKey(key, userId)}`);
    if (!raw) return null;
    return JSON.parse(raw).data as T;
  } catch { return null; }
};

const clearOldCache = () => {
  try {
    const keys = Object.keys(localStorage);
    keys.forEach(key => {
      if (key.startsWith("v1_")) localStorage.removeItem(key);
    });
    localStorage.removeItem("medrae_is_premium");
  } catch { /* silent */ }
};
clearOldCache();

const inflightSub = new Map<string, Promise<any>>();

function resolveSubscriptionShared(userId: string, opts?: { force?: boolean }): Promise<any> {
  const key = `${userId}:${opts?.force ? "force" : "normal"}`;
  const existing = inflightSub.get(key);
  if (existing) return existing;
  const p = Promise.resolve(resolveSubscription(userId, opts)).finally(() =>
    inflightSub.delete(key)
  );
  inflightSub.set(key, p);
  return p;
}

const preloadUserData = (userId?: string | null) => {
  try {
    const cached = getProfileCache(userId);
    if (cached && cached.name && cached.name !== "Unknown User") {
      return {
        name: cached.name,
        role: cached.role || "Student",
        avatar: cached.avatar_url || undefined,
      };
    }
    const ownCache = getCachedAny<any>("user_profile", userId);
    if (ownCache?.name && ownCache.name !== "Unknown User") {
      return {
        name: ownCache.name,
        role: ownCache.role || "Student",
        avatar: ownCache.avatar || undefined,
      };
    }
    if (!userId) {
      const cachedUser = localStorage.getItem("supabaseUser");
      if (cachedUser) {
        const parsed = JSON.parse(cachedUser);
        if (parsed.email) {
          return {
            name: parsed.email.split("@")[0] || "Nurse",
            role: "Student",
            avatar: undefined,
          };
        }
      }
    }
  } catch { /* silent */ }

  const lastRole = (() => {
    try {
      const r = localStorage.getItem("last_known_role");
      if (r === "student" || r === "tutor" || r === "staff") {
        return r.charAt(0).toUpperCase() + r.slice(1);
      }
    } catch { /* ignore */ }
    return "Student";
  })();

  return { name: "Student", role: lastRole, avatar: undefined };
};

const preloadStreak = (userId?: string | null) => {
  try {
    const cached = getCachedAny<number>("user_streak", userId);
    if (typeof cached === "number" && cached > 0) return cached;
    if (!userId) {
      const legacy = localStorage.getItem("userStreak");
      if (legacy) {
        const val = parseInt(legacy, 10);
        if (val > 0) return val;
      }
    }
  } catch { /* silent */ }
  return 0;
};

const preloadTotalUsers = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("all_users_cache_v4");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const data = Array.isArray(parsed?.data) ? parsed.data : null;
    if (data && data.length >= 0) return data.length;
  } catch { /* ignore */ }
  return null;
};

const preloadTheme = () => {
  try {
    if (document.documentElement.classList.contains("dark")) return true;
    if (document.documentElement.classList.contains("light")) return false;
    const darkMode = localStorage.getItem("medrae_dark_mode");
    if (darkMode !== null) return darkMode === "true";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
};

function computeNckMessage(): string {
  const month = new Date().getMonth() + 1;
  if (month >= 1 && month <= 4) return "May Series Ahead • Success Awaits💙 ";
  if (month >= 5 && month <= 7) return "August Series Ahead • Success Awaits💙 ";
  if (month >= 8 && month <= 10) return "November Series Ahead • Success Awaits💙 ";
  return "May Series Ahead • Success Awaits💙 ";
}

const StreakWidget = memo(({ streak, isOnline }: { streak: number; isOnline: boolean }) => {
  if (streak === 0 || !isOnline) return null;
  return (
    <div className="px-3 py-3 mb-2 rounded-lg border-0 bg-orange-50/50 dark:bg-orange-950/20">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-orange-900 shadow-sm border-0">
          <Flame className="w-4 h-4 text-orange-500 animate-pulse" />
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] font-bold uppercase tracking-tight text-orange-600 dark:text-orange-400">Daily Streak</span>
          <span className="text-sm font-bold text-slate-900 dark:text-orange-100">{streak} Day{streak !== 1 ? "s" : ""}</span>
        </div>
      </div>
    </div>
  );
});
StreakWidget.displayName = "StreakWidget";

interface HeaderProps {
  user: { name: string; role: string; avatar?: string };
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  streak?: number;
}

export function Header({ user: propUser, isDarkMode: propIsDarkMode, onToggleDarkMode, streak: propStreak = 0 }: HeaderProps) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const authRole = roleFromAuthUser(authUser);

  const { toggleSidebar } = useSidebar();
  const isOnline = useOnlineStatus();

  const { onlineUsers, onlineCount, loading: onlineLoading, refresh } = useOnlineUsers();
  const ONLINE_COUNT_KEY = "online_count";
  const cachedOnlineCount = useMemo(
    () => getCachedAny<number>(ONLINE_COUNT_KEY, authUser?.id),
    [authUser?.id]
  );
  const showBadgeSkeleton = onlineLoading && cachedOnlineCount === null;

  const onlineCountWriteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (onlineLoading || typeof onlineCount !== "number" || !authUser?.id) return;
    if (onlineCountWriteTimer.current) clearTimeout(onlineCountWriteTimer.current);
    onlineCountWriteTimer.current = setTimeout(() => {
      setCached(ONLINE_COUNT_KEY, onlineCount, authUser.id);
    }, WRITE_DEBOUNCE_MS);
    return () => {
      if (onlineCountWriteTimer.current) clearTimeout(onlineCountWriteTimer.current);
    };
  }, [onlineCount, onlineLoading, authUser?.id]);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [showOnlineUsers, setShowOnlineUsers] = useState(false);
  const [isMuted, setIsMuted] = useState(isSoundMuted);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);

  const [isDarkMode, setIsDarkMode] = useState(() => {
    return propIsDarkMode !== undefined ? propIsDarkMode : preloadTheme();
  });

  useEffect(() => {
    if (propIsDarkMode !== undefined && propIsDarkMode !== isDarkMode) {
      setIsDarkMode(propIsDarkMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propIsDarkMode]);

  useEffect(() => {
    const html = document.documentElement;
    const observer = new MutationObserver(() => {
      const isDark = html.classList.contains("dark");
      setIsDarkMode((prev) => (prev === isDark ? prev : isDark));
    });
    observer.observe(html, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const [user, setUser] = useState(() => {
    if (propUser && propUser.name && propUser.name !== "Unknown User") return propUser;
    return preloadUserData(authUser?.id);
  });

  const effectiveUser = useMemo(() => {
    if (!authRole) return user;
    if (user?.role === authRole) return user;
    return { ...user, role: authRole };
  }, [user, authRole]);

  const [streak, setStreak] = useState(() => {
    if (propStreak > 0) return propStreak;
    return preloadStreak(authUser?.id);
  });

  const streakRef = useRef(streak);
  const userRef = useRef(user);
  const isOnlineRef = useRef(isOnline);
  const lastWrittenUserRef = useRef<{ name?: string; role?: string; avatar?: string } | null>(null);
  const lastWrittenStreakRef = useRef<number | null>(null);

  useEffect(() => { streakRef.current = streak; }, [streak]);
  useEffect(() => { userRef.current = user; }, [user]);
  useEffect(() => { isOnlineRef.current = isOnline; }, [isOnline]);

  useEffect(() => {
    if (!authUser?.id) return;
    purgeForeignProfileCaches(authUser.id);
    setUser((prev) => {
      if (propUser?.name && propUser.name !== "Unknown User") return propUser;
      return preloadUserData(authUser.id);
    });
    setStreak((prev) => {
      if (propStreak > 0) return propStreak;
      return preloadStreak(authUser.id);
    });
    lastWrittenUserRef.current = null;
    lastWrittenStreakRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.id]);

  useEffect(() => {
    if (!authUser?.id) return;
    if (!propUser || !propUser.name || propUser.name === "Unknown User") return;
    const last = lastWrittenUserRef.current;
    const changed =
      !last ||
      last.name !== propUser.name ||
      last.role !== propUser.role ||
      last.avatar !== propUser.avatar;
    if (!changed) return;
    lastWrittenUserRef.current = { name: propUser.name, role: propUser.role, avatar: propUser.avatar };
    setUser(propUser);
    setProfileCache(authUser.id, {
      name: propUser.name,
      role: propUser.role,
      avatar_url: propUser.avatar,
    });
    setCached("user_profile", propUser, authUser.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propUser, authUser?.id]);

  useEffect(() => {
    if (!authUser?.id) return;
    if (propStreak > 0 && propStreak !== lastWrittenStreakRef.current) {
      lastWrittenStreakRef.current = propStreak;
      setStreak(propStreak);
      setCached("user_streak", propStreak, authUser.id);
      localStorage.setItem("userStreak", String(propStreak));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propStreak, authUser?.id]);

  const [isPremium, setIsPremium] = useState<boolean>(
    () => getCachedPremium(authUser?.id) ?? false
  );

  useEffect(() => {
    if (!authUser?.id) return;
    const cached = getCachedPremium(authUser.id);
    if (cached !== null) setIsPremium(cached);
  }, [authUser?.id]);

  useEffect(() => {
    if (!authUser?.id) return;
    let cancelled = false;
    resolveSubscriptionShared(authUser.id)
      .then((snap) => { if (!cancelled) setIsPremium(snap.isPremium); })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [authUser?.id, isOnline]);

  useEffect(() => {
    if (!authUser?.id) return;
    const onOnline = () => {
      resolveSubscriptionShared(authUser.id, { force: true })
        .then((snap) => setIsPremium(snap.isPremium))
        .catch(() => { });
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [authUser?.id]);

  const [totalUsers, setTotalUsers] = useState<number | null>(preloadTotalUsers);

  const totalUsersWriteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (typeof totalUsers !== "number" || totalUsers < 0 || !authUser?.id) return;
    if (totalUsersWriteTimer.current) clearTimeout(totalUsersWriteTimer.current);
    totalUsersWriteTimer.current = setTimeout(() => {
      setCached("total_users", totalUsers, authUser.id);
    }, WRITE_DEBOUNCE_MS);
    return () => {
      if (totalUsersWriteTimer.current) clearTimeout(totalUsersWriteTimer.current);
    };
  }, [totalUsers, authUser?.id]);

  const isMounted = useRef(true);
  const backgroundIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastProfileFetchRef = useRef<number>(0);
  const lastLoginCheckDayRef = useRef<string | null>(null);

  const updateStreakInBackground = useCallback(async () => {
    const uid = authUser?.id;
    if (!uid || !isOnlineRef.current) return;

    try {
      const today = new Date().toISOString().split("T")[0];

      if (lastLoginCheckDayRef.current !== today) {
        const { data: existing } = await supabase
          .from("login_activity")
          .select("id")
          .eq("user_id", uid)
          .eq("login_date", today)
          .maybeSingle();

        if (!existing) {
          await supabase
            .from("login_activity")
            .insert([{ user_id: uid, login_date: today }]);
        }
        lastLoginCheckDayRef.current = today;
      }

      if (getCached("user_streak", uid) !== null) return;

      const { data, error } = await supabase
        .from("login_activity")
        .select("streak")
        .eq("user_id", uid)
        .order("login_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data && isMounted.current) {
        const newStreak = data.streak || 0;
        if (newStreak !== streakRef.current) {
          setStreak(newStreak);
          setCached("user_streak", newStreak, uid);
          localStorage.setItem("userStreak", String(newStreak));
          window.dispatchEvent(new CustomEvent("streak-updated", {
            detail: { streak: newStreak, user_id: uid },
          }));
        }
      }
    } catch { /* silent */ }
  }, [authUser?.id]);

  const updateProfileInBackground = useCallback(async (opts: { force?: boolean } = {}) => {
    const uid = authUser?.id;
    if (!uid || !isOnlineRef.current) return;

    if (!opts.force && Date.now() - lastProfileFetchRef.current < PROFILE_FETCH_COOLDOWN_MS) {
      return;
    }

    const scoped = getCached<any>("user_profile", uid);
    const cachedAvatar = scoped?.avatar;
    const cacheHasGoodAvatar = cachedAvatar && cachedAvatar !== "/avatars/default.jpg";
    if (!opts.force && cacheHasGoodAvatar) {
      lastProfileFetchRef.current = Date.now();
      return;
    }

    lastProfileFetchRef.current = Date.now();

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("name, role, avatar_url")
        .eq("user_id", uid)
        .single();

      if (!error && data && isMounted.current) {
        const updatedUser = {
          name: data.name || userRef.current?.name || "Student",
          role: data.role || userRef.current?.role || "Student",
          avatar: data.avatar_url || cachedAvatar || undefined,
        };
        setUser(updatedUser);
        setProfileCache(uid, {
          name: data.name,
          role: data.role,
          avatar_url: data.avatar_url || getProfileCache(uid)?.avatar_url,
        });
        setCached("user_profile", updatedUser, uid);
        lastWrittenUserRef.current = {
          name: updatedUser.name,
          role: updatedUser.role,
          avatar: updatedUser.avatar,
        };
        window.dispatchEvent(new CustomEvent("profile-updated", {
          detail: { profile: { ...data, user_id: uid } },
        }));
      }
    } catch { /* silent */ }
  }, [authUser?.id]);

  useEffect(() => {
    if (!isOnline || !authUser?.id) return;

    const initialTimeout = setTimeout(() => {
      if (isMounted.current) {
        updateStreakInBackground();
        updateProfileInBackground();
      }
    }, 10000);

    backgroundIntervalRef.current = setInterval(() => {
      if (document.hidden) return;
      if (isMounted.current && isOnlineRef.current) {
        updateStreakInBackground();
        updateProfileInBackground();
      }
    }, BACKGROUND_UPDATE_INTERVAL);

    return () => {
      clearTimeout(initialTimeout);
      if (backgroundIntervalRef.current) {
        clearInterval(backgroundIntervalRef.current);
        backgroundIntervalRef.current = null;
      }
    };
  }, [isOnline, authUser?.id, updateStreakInBackground, updateProfileInBackground]);

  const lazyFetchData = useCallback(async () => {
    if (!authUser?.id || !isMounted.current) return;
    if (!isOnlineRef.current) return;
    await Promise.all([
      updateStreakInBackground(),
      updateProfileInBackground({ force: true }),
    ]);
  }, [authUser?.id, updateStreakInBackground, updateProfileInBackground]);

  const handleOnlinePopoverOpen = useCallback((open: boolean) => {
    setShowOnlineUsers(open);
    if (open && isOnline) refresh?.();
  }, [isOnline, refresh]);

  const handleSettingsOpen = useCallback((open: boolean) => {
    setIsSettingsOpen(open);
    if (open) lazyFetchData();
  }, [lazyFetchData]);

  useEffect(() => {
    let visibilityTimeout: ReturnType<typeof setTimeout>;
    const handleVisibilityChange = () => {
      if (document.hidden) return;
      if (!isMounted.current || !authUser?.id) return;
      if (visibilityTimeout) clearTimeout(visibilityTimeout);
      visibilityTimeout = setTimeout(() => {
        if (document.hasFocus() && isOnlineRef.current) {
          updateStreakInBackground();
          updateProfileInBackground();
          refresh?.();
        }
      }, 2000);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (visibilityTimeout) clearTimeout(visibilityTimeout);
    };
  }, [authUser?.id, updateStreakInBackground, updateProfileInBackground, refresh]);

  useEffect(() => {
    if (!authUser?.id) return;
    const uid = authUser.id;

    const handleStreakUpdate = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      const newStreak = detail?.streak;
      if (newStreak !== undefined && newStreak !== streakRef.current) {
        setStreak(newStreak);
        setCached("user_streak", newStreak, uid);
        localStorage.setItem("userStreak", String(newStreak));
      }
    };

    const handleProfileUpdate = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      const profile = detail?.profile;
      if (!profile) return;
      if (profile.user_id && profile.user_id !== uid) return;

      const updatedUser = {
        name: profile.name || userRef.current?.name || "Student",
        role: profile.role || userRef.current?.role || "Student",
        avatar: profile.avatar_url ?? userRef.current?.avatar ?? undefined,
      };
      setUser(updatedUser);
      setProfileCache(uid, {
        name: profile.name,
        role: profile.role,
        avatar_url: profile.avatar_url ?? getProfileCache(uid)?.avatar_url,
      });
      setCached("user_profile", updatedUser, uid);
      lastWrittenUserRef.current = {
        name: updatedUser.name,
        role: updatedUser.role,
        avatar: updatedUser.avatar,
      };
    };

    window.addEventListener("streak-updated", handleStreakUpdate);
    window.addEventListener("profile-updated", handleProfileUpdate);
    return () => {
      window.removeEventListener("streak-updated", handleStreakUpdate);
      window.removeEventListener("profile-updated", handleProfileUpdate);
    };
  }, [authUser?.id]);

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "medrae_sound_muted") {
        setIsMuted(e.newValue ? JSON.parse(e.newValue) : false);
      }
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  const handleProfileClick = useCallback(() => { navigate("/profile"); }, [navigate]);
  const handleNotificationsClick = useCallback(() => { navigate("/notifications"); }, [navigate]);

  const handleMuteToggle = useCallback(() => {
    const newMuteState = toggleSoundMute();
    setIsMuted(newMuteState);
    if (!newMuteState) {
      try { playSound("click", false, 0.2); } catch { /* ignore */ }
    }
    toast({
      title: newMuteState ? "Sound Muted" : "Sound Unmuted",
      description: newMuteState
        ? "All notification sounds are now disabled"
        : "You will now hear notification sounds",
      duration: 2000,
    });
  }, [toast]);

  const handleToggleDarkMode = useCallback(() => {
    const newDarkMode = !isDarkMode;
    setIsDarkMode(newDarkMode);
    localStorage.setItem("medrae_dark_mode", String(newDarkMode));
    document.documentElement.classList.toggle("dark", newDarkMode);
    document.documentElement.classList.toggle("light", !newDarkMode);
    document.documentElement.style.setProperty(
      "--bg-color",
      newDarkMode ? "#0d1117" : "#ffffff"
    );
    if (onToggleDarkMode) onToggleDarkMode();
    window.dispatchEvent(new CustomEvent("theme-changed", {
      detail: { isDarkMode: newDarkMode },
    }));
  }, [isDarkMode, onToggleDarkMode]);

  const onlineBadgeText = useMemo(() => Math.max(0, onlineCount ?? 0), [onlineCount]);

  const getUserInitials = useCallback((name: string) => {
    if (!name || name === "Unknown" || name === "Unknown User") {
      return <User className="h-3 w-3 sm:h-4 sm:w-4" />;
    }
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  }, []);

  const avatarSrc = useMemo(() => {
    const u = user?.avatar;
    const fromUser = u && u !== "/avatars/default.jpg" ? u : null;
    return fromUser || getProfileCache(authUser?.id)?.avatar_url || undefined;
  }, [user?.avatar, authUser?.id]);

  const openNameEditor = useCallback(() => {
    if (!authUser?.id) {
      navigate("/profile");
      return;
    }
    try { playSound("ui-tap"); } catch { }
    setShowNameModal(true);
  }, [authUser?.id, navigate]);

  const nckMessage = computeNckMessage();

  // Mobile header label — the user's chosen name, falling back to the brand
  // only when no real name is available yet.
  const mobileHeaderLabel = useMemo(() => {
    const raw = effectiveUser?.name;
    if (raw && raw !== "Unknown" && raw !== "Unknown User" && raw !== "Student") {
      const d = displayName(raw);
      if (d) return d;
    }
    return "Medrae Nursing";
  }, [effectiveUser?.name]);

  return (
    <>
      <header className={`sticky top-0 z-50 w-full h-16 sm:h-20 bg-white/95 dark:bg-muted/30 backdrop-blur-xl border-0 shadow-none flex items-center justify-between xl:justify-evenly px-1 sm:px-2 text-base sm:text-lg transition-all duration-300 ease-in-out`}>
        {/* Mobile header label — shows the user's chosen display name.
            Tap opens the name editor. Brand fallback only when no name is set. */}
        <div className="flex md:hidden items-center shrink-0 pl-2 min-w-0">
          <button
            type="button"
            onClick={openNameEditor}
            aria-label="Edit your display name"
            className="flex items-center gap-1.5 text-[20px] font-extrabold tracking-tight leading-none active:scale-[0.97] transition-transform min-w-0 max-w-[60vw]"
            style={{ touchAction: "manipulation" }}
          >
            <span className="truncate text-gray-900 dark:text-white">
              {mobileHeaderLabel}
            </span>
            <Pencil className="h-3.5 w-3.5 text-gray-400 dark:text-gray-500 shrink-0" aria-hidden />
          </button>
        </div>

        <div className="flex items-center flex-1">
          <button
            onClick={toggleSidebar}
            className="hidden lg:flex flex-col items-center justify-center px-3 py-1 rounded-md active:scale-95 transition"
            aria-label="Toggle menu"
          >
            <Menu className="h-5 w-5" />
            <span className="text-[11px] font-medium mt-0.5">Menu</span>
          </button>

          <div className="hidden xl:flex xl:justify-center xl:max-w-[500px]">
            <div className="text-center px-4 py-2">
              <p className="text-sm text-gray-600 dark:text-gray-300 font-medium">
                {nckMessage}
              </p>
            </div>
          </div>

          <div className="flex items-center ml-auto gap-2 sm:gap-4">
            <div className="hidden sm:flex items-center gap-1 sm:gap-2">
              {authUser?.id === "25f37970-c9b9-4c15-b8a2-514a912e3261" && (
                <AllUsersPopover
                  totalUsers={totalUsers}
                  onTotalUsersChange={(n) => {
                    setTotalUsers(n);
                    if (authUser?.id) setCached("total_users", n, authUser.id);
                  }}
                />
              )}

              <Popover open={showOnlineUsers} onOpenChange={handleOnlinePopoverOpen}>
                <PopoverTrigger asChild>
                  <div className="flex items-center shrink-0 cursor-pointer select-none">
                    {showBadgeSkeleton ? (
                      <Badge
                        className="h-5 sm:h-6 px-2 sm:px-2.5 text-[9px] sm:text-[10px] bg-muted text-muted-foreground border-0 flex items-center transition-all rounded-full shadow-none shrink-0"
                        aria-hidden="true"
                      >
                        <span className="inline-block h-2 w-6 rounded-full bg-muted-foreground/30 animate-pulse" />
                      </Badge>
                    ) : (
                      <Badge className="h-5 sm:h-6 px-2 sm:px-2.5 text-[9px] sm:text-[10px] bg-green-500 hover:bg-green-600 text-white border-0 flex items-center transition-all rounded-full shadow-none shrink-0">
                        <span className="leading-none flex items-center tabular-nums">
                          {onlineLoading ? (cachedOnlineCount ?? 0) : onlineBadgeText}
                          <span className="hidden lg:inline ml-1 tracking-tighter">
                            {(onlineLoading ? cachedOnlineCount ?? 0 : onlineBadgeText) === 1
                              ? "Peer Online"
                              : "Peers Online"}
                          </span>
                        </span>
                      </Badge>
                    )}
                  </div>
                </PopoverTrigger>
                <PopoverContent className="w-72 max-h-96 overflow-y-auto custom-scrollbar p-2 bg-card">
                  <>
                    <h4 className="font-semibold text-sm mb-2">Online Users</h4>
                    {onlineLoading ? (
                      <div className="text-center py-4">
                        <div className="inline-block h-4 w-4 animate-spin rounded-full border-0" />
                        <p className="text-xs text-gray-400 mt-2">Loading...</p>
                      </div>
                    ) : onlineUsers.length > 0 ? (
                      <ul className="space-y-2 text-sm">
                        {onlineUsers.map((u) => {
                          const isMe = u.user_id === authUser?.id;
                          return (
                            <li
                              key={u.user_id}
                              className={`flex items-center gap-2 p-1 rounded ${isMe
                                ? "bg-primary/5 dark:bg-primary/10 cursor-default"
                                : "cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800"
                                }`}
                              onClick={() => {
                                if (isMe) return;
                                setSelectedUserId(u.user_id);
                                setShowOnlineUsers(false);
                              }}
                            >
                              <Avatar className="h-6 w-6">
                                <AvatarImage src={u.avatar_url} loading="lazy" />
                                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                                  {u.name?.split(" ").map((n: string) => n[0]).join("") || "U"}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 truncate text-sm">
                                <div className="font-medium flex items-center gap-1.5">
                                  <span className="truncate">{u.name}</span>
                                  {isMe && (
                                    <span className="text-[10px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded-full shrink-0">
                                      You
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-muted-foreground">{u.role}</div>
                              </div>
                              <span
                                className={`w-2 h-2 rounded-full inline-block flex-shrink-0 ${isMe ? "bg-primary" : "bg-green-500 animate-pulse"
                                  }`}
                              />
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <div className="text-center py-6">
                        <p className="text-gray-500 text-xs">Medrae Nursing</p>
                        <p className="text-gray-400 text-[10px] mt-2">Invite friends to see them here!</p>
                      </div>
                    )}
                  </>
                </PopoverContent>
              </Popover>
            </div>

            <NotificationBell />

            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleSettingsOpen(true)}
              className="relative h-9 w-9 sm:h-11 sm:w-11 rounded-full transition-all duration-300 hover:bg-transparent active:scale-95 shrink-0 focus:ring-0 focus:outline-none focus-visible:ring-0 focus-visible:outline-none border-0 group"
              aria-label="Settings"
            >
              <Settings className="w-7 h-7 sm:w-8 sm:h-8 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-transform duration-500 group-hover:rotate-90" />
              {isMuted && (
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-500 border-0 animate-pulse">
                  <VolumeOff className="h-2 w-2 text-white" />
                </span>
              )}
            </Button>
          </div>

          <div className="flex items-center ml-4 sm:ml-6 gap-2 cursor-pointer active:scale-98 transition-transform" onClick={handleProfileClick}>
            <div className="hidden sm:block text-right">
              <div className="text-sm font-medium flex items-center gap-2 truncate max-w-[140px] sm:max-w-[190px]">
                <span className="truncate">
                  {effectiveUser?.name && effectiveUser.name !== "Unknown" && effectiveUser.name !== "Unknown User"
                    ? displayName(effectiveUser.name)
                    : (isOnline ? "Student" : "Offline")}
                </span>
                <VerifiedBadge isPremium={isPremium} size="sm" />
                {streak > 0 && isOnline && (
                  <Badge variant="secondary" className={`text-[10px] sm:text-xs ${streak <= 7 ? "bg-red-700 text-white" :
                    streak <= 30 ? "bg-purple-800 text-white" :
                      "bg-gray-900 text-white"
                    }`}>
                    🔥 {streak}d
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {effectiveUser?.role && effectiveUser.role !== "Unknown" ? effectiveUser.role : (isOnline ? "Student" : "Offline")}
              </p>
            </div>
            <div className="relative">
              <Avatar className="h-14 w-14 sm:h-14 sm:w-14 rounded-full border-0 shadow-none">
                <AvatarImage
                  src={avatarSrc}
                  className="object-cover"
                  loading="lazy"
                />
                <AvatarFallback className="bg-primary text-primary-foreground flex items-center justify-center text-[10px] sm:text-xs">
                  {isOnline ? (
                    user?.name && user.name !== "Unknown" && user.name !== "Unknown User"
                      ? getUserInitials(user.name)
                      : <User className="h-3 w-3 sm:h-4 sm:w-4" />
                  ) : (
                    <User className="h-3 w-3 sm:h-4 sm:w-4" />
                  )}
                </AvatarFallback>
              </Avatar>
              {isPremium && (
                <span className="absolute -bottom-0.5 -left-0.5 sm:hidden">
                  <VerifiedBadge isPremium={isPremium} size="sm" />
                </span>
              )}
              <span className={`absolute top-0 right-0 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border-0 ${isOnline ? "bg-green-500 animate-pulse" : "bg-gray-400"
                }`} title={isOnline ? "Online" : "Offline"} />
              <HangingOrnaments width={100} height={84} />
            </div>
          </div>
        </div>
      </header>

      {selectedUserId && (
        <UserProfileModal userId={selectedUserId} onClose={() => setSelectedUserId(null)} />
      )}
      <SettingsSheet
        open={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleDarkMode}
        isPremium={isPremium}
        isOnline={isOnline}
        streak={streak}
        notificationCount={0}
      />
      {authUser?.id && (
        <ProfileNameModal
          open={showNameModal}
          onClose={() => setShowNameModal(false)}
          currentName={effectiveUser?.name}
          userId={authUser.id}
        />
      )}
    </>
  );
}