// pages/Notifications.tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  CheckCheck,
  Clock,
  CreditCard,
  BookOpen,
  ShoppingBag,
  PlayCircle,
  Trash2,
  Activity,
  FileText,
  ChevronRight,
  Home,
  Trophy,
  RefreshCw,
  Inbox,
  ChevronLeft,
  Gift,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useUser } from "@supabase/auth-helpers-react";
import { toast } from "sonner";

import { CenteredModal } from "@/components/ui/CenteredModal";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { tap, tapSuccess, tapError } from "@/lib/tutor/tap";
import { useNotificationCount } from "@/lib/notifications/useNotificationCount";
import {
  fetchNotificationsPage,
  markNotificationRead,
  markAllRead,
  deleteNotification as apiDeleteNotification,
  type NotificationRow,
} from "@/lib/notifications/api";
import {
  ensureNativePermission,
  showNativeNotification,
} from "@/lib/notifications/nativePush";

const CACHE_PREFIX = "notifs_page_";
const CACHE_TS_PREFIX = "notifs_page_ts_";
const CACHE_TTL_MS = 30_000; // treat cached rows older than 30s as stale

const REFERRAL_TYPES = new Set([
  "referral_referrer",
  "referral_referee",
  "referral_nudge",
]);

/** Broadcast a change so other tabs/components (badge, popup) stay in sync. */
function broadcastNotifsChanged(userId: string | null) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.dispatchEvent(
      new CustomEvent("notifs:changed", { detail: { userId } })
    );
  } catch {
    /* ignore */
  }
}

function NotificationSkeleton() {
  return (
    <div className="space-y-2">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="flex gap-3 items-center p-3 bg-white dark:bg-[#161b22] rounded-2xl animate-pulse"
        >
          <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200 dark:bg-white/[0.06]" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex justify-between items-center">
              <div className="h-2.5 w-16 rounded bg-slate-200 dark:bg-white/[0.06]" />
              <div className="h-2.5 w-10 rounded bg-slate-200 dark:bg-white/[0.06]" />
            </div>
            <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-white/[0.06]" />
            <div className="h-2.5 w-1/2 rounded bg-slate-200 dark:bg-white/[0.06]" />
          </div>
        </div>
      ))}
    </div>
  );
}

const TYPE_STYLES: Record<
  string,
  { icon: React.ReactNode; color: string; bg: string; label: string }
> = {
  payment: {
    icon: <CreditCard className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-500/10",
    label: "Billing",
  },
  quiz: {
    icon: <Trophy className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-500/10",
    label: "Quizzes",
  },
  housing: {
    icon: <Home className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-violet-600 dark:text-violet-400",
    bg: "bg-violet-500/10",
    label: "Housing",
  },
  market: {
    icon: <ShoppingBag className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-rose-600 dark:text-rose-400",
    bg: "bg-rose-500/10",
    label: "Market",
  },
  video: {
    icon: <PlayCircle className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-indigo-600 dark:text-indigo-400",
    bg: "bg-indigo-500/10",
    label: "MedTube",
  },
  flashcard: {
    icon: <BookOpen className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-orange-600 dark:text-orange-400",
    bg: "bg-orange-500/10",
    label: "Flashcards",
  },
  case: {
    icon: <Activity className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-cyan-600 dark:text-cyan-400",
    bg: "bg-cyan-500/10",
    label: "Clinical Case",
  },
  paper: {
    icon: <FileText className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-500/10",
    label: "Exam Paper",
  },
  system: {
    icon: <Bell className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-slate-600 dark:text-slate-300",
    bg: "bg-slate-500/10",
    label: "System",
  },
  referral_referrer: {
    icon: <Gift className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-500/10",
    label: "Referral",
  },
  referral_referee: {
    icon: <Gift className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-500/10",
    label: "Welcome Bonus",
  },
  referral_nudge: {
    icon: <TrendingUp className="h-4 w-4" strokeWidth={2.5} />,
    color: "text-violet-600 dark:text-violet-400",
    bg: "bg-violet-500/10",
    label: "Earn More",
  },
};

function typeStyle(t: string) {
  return TYPE_STYLES[t] ?? TYPE_STYLES.system;
}

export function Notifications() {
  const navigate = useNavigate();
  const user = useUser();
  const home = useHomeRoute();
  const userId = user?.id ?? null;

  const { refresh: refreshBadge } = useNotificationCount();

  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchState, setFetchState] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [selected, setSelected] = useState<NotificationRow | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const mounted = useRef(true);
  const fetchSeq = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const handleBack = useCallback(() => {
    tap();
    navigate(home, { replace: true });
  }, [navigate, home]);

  // ── Cache: read (with freshness check) ───────────────────
  const cacheRead = useCallback((): NotificationRow[] => {
    if (!userId) return [];
    try {
      const raw = localStorage.getItem(`${CACHE_PREFIX}${userId}`);
      const tsRaw = localStorage.getItem(`${CACHE_TS_PREFIX}${userId}`);
      if (!raw) return [];
      const ts = tsRaw ? Number(tsRaw) : 0;
      if (!ts || Date.now() - ts > CACHE_TTL_MS) {
        // Stale — don't paint it as ready
        return [];
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as NotificationRow[]) : [];
    } catch {
      return [];
    }
  }, [userId]);

  const cacheWrite = useCallback(
    (rows: NotificationRow[]) => {
      if (!userId) return;
      try {
        localStorage.setItem(
          `${CACHE_PREFIX}${userId}`,
          JSON.stringify(rows.slice(0, 30))
        );
        localStorage.setItem(`${CACHE_TS_PREFIX}${userId}`, String(Date.now()));
      } catch {
        /* ignore */
      }
    },
    [userId]
  );

  const cacheClear = useCallback(() => {
    if (!userId) return;
    try {
      localStorage.removeItem(`${CACHE_PREFIX}${userId}`);
      localStorage.removeItem(`${CACHE_TS_PREFIX}${userId}`);
    } catch {
      /* ignore */
    }
  }, [userId]);

  // ── Fetch feed ──────────────────────────────────────────
  const fetchFeed = useCallback(async () => {
    if (!userId) return;
    const seq = ++fetchSeq.current;
    setFetchState("loading");
    try {
      const rows = await fetchNotificationsPage(userId);
      if (!mounted.current || seq !== fetchSeq.current) return;

      // ── Native push: fire for rows that are NEW + UNREAD ──
      const prevIds = new Set(notifications.map((n) => n.id));
      const fresh = rows.filter((r) => !r.is_read && !prevIds.has(r.id));
      for (const r of fresh) {
        showNativeNotification(r);
      }
      // ──────────────────────────────────────────────────────

      setNotifications(rows);
      cacheWrite(rows);
      setFetchState("ready");
    } catch {
      if (!mounted.current || seq !== fetchSeq.current) return;
      setFetchState("error");
    } finally {
      if (mounted.current && seq === fetchSeq.current) setLoading(false);
    }
  }, [userId, cacheWrite, notifications]);

  // ── Initial load ────────────────────────────────────────
  useEffect(() => {
    if (!userId) {
      setLoading(false);
      setFetchState("ready");
      return;
    }
    // Ask Android 13+ for notification permission (no-op on web)
    ensureNativePermission();

    const cached = cacheRead();
    if (cached.length > 0) {
      setNotifications(cached);
      setLoading(false);
      setFetchState("ready");
    }
    fetchFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // ── Listen for external notification changes ───────────
  // (MaintenanceNotice popup, other tabs, badge refresh, etc.)
  useEffect(() => {
    if (!userId) return;
    const onChanged = () => {
      // Drop cache — the emitter cleared theirs, we clear ours too.
      cacheClear();
      refreshBadge();
      fetchFeed();
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key) return;
      // Cross-tab sync: if another tab cleared/updated the cache, refetch.
      if (
        e.key === `${CACHE_PREFIX}${userId}` ||
        e.key === `${CACHE_TS_PREFIX}${userId}`
      ) {
        refreshBadge();
        fetchFeed();
      }
    };
    window.addEventListener("notifs:changed", onChanged);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("notifs:changed", onChanged);
      window.removeEventListener("storage", onStorage);
    };
  }, [userId, refreshBadge, fetchFeed, cacheClear]);

  const bumpBusy = (id: string, on: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  // ── Mark one read (optimistic + rollback + broadcast) ──
  const markOne = async (id: string) => {
    const prev = notifications;
    const next = prev.map((n) => (n.id === id ? { ...n, is_read: true } : n));
    setNotifications(next);
    cacheWrite(next);
    bumpBusy(id, true);
    try {
      await markNotificationRead(id);
      tapSuccess();
      refreshBadge();
      broadcastNotifsChanged(userId);
    } catch (e: any) {
      tapError();
      setNotifications(prev);
      cacheWrite(prev);
      toast.error(e?.message || "Failed to mark as read");
    } finally {
      bumpBusy(id, false);
    }
  };

  // ── Mark all read ──────────────────────────────────────
  const markAll = async () => {
    if (!userId) return;
    const prev = notifications;
    const next = prev.map((n) => ({ ...n, is_read: true }));
    setNotifications(next);
    cacheWrite(next);
    try {
      await markAllRead(userId);
      tapSuccess();
      toast.success("All marked as read");
      refreshBadge();
      broadcastNotifsChanged(userId);
    } catch (e: any) {
      tapError();
      setNotifications(prev);
      cacheWrite(prev);
      toast.error(e?.message || "Failed to mark all");
    }
  };

  // ── Delete one ─────────────────────────────────────────
  const removeOne = async (id: string) => {
    const prev = notifications;
    const next = prev.filter((n) => n.id !== id);
    setNotifications(next);
    cacheWrite(next);
    if (selected?.id === id) setSelected(null);
    bumpBusy(id, true);
    try {
      await apiDeleteNotification(id);
      tapSuccess();
      refreshBadge();
      broadcastNotifsChanged(userId);
    } catch (e: any) {
      tapError();
      setNotifications(prev);
      cacheWrite(prev);
      toast.error(e?.message || "Failed to delete");
    } finally {
      bumpBusy(id, false);
    }
  };

  const handleClick = (n: NotificationRow) => {
    tap();
    if (n.link_url && REFERRAL_TYPES.has(n.type ?? "")) {
      if (!n.is_read) markOne(n.id);
      navigate(n.link_url);
      return;
    }
    setSelected(n);
    if (!n.is_read) markOne(n.id);
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <>
      <div className="fixed inset-0 flex flex-col bg-transparent">
        <header className="shrink-0 bg-transparent backdrop-blur-xl border-0 z-30">
          <div className="flex items-center gap-2 px-2 h-14">
            <button
              onClick={handleBack}
              className="h-10 w-10 rounded-full flex items-center justify-center active:bg-slate-100 dark:active:bg-white/5 text-slate-900 dark:text-white"
              style={{ touchAction: "manipulation" }}
              aria-label="Back"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
            </button>
            <div className="flex-1 min-w-0">
              <h1 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Notifications
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {unreadCount > 0
                  ? `${unreadCount} unread`
                  : notifications.length > 0
                    ? "All caught up"
                    : "Nothing yet"}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                onClick={() => {
                  tap();
                  markAll();
                }}
                className="h-8 px-2.5 rounded-full bg-violet-600 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 active:scale-[0.97] shrink-0"
                style={{ touchAction: "manipulation" }}
              >
                <CheckCheck className="h-3.5 w-3.5" strokeWidth={2.5} />
                Mark all
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
          <div className="max-w-2xl mx-auto px-4 py-3 pb-24 space-y-2">
            {fetchState === "loading" && notifications.length === 0 && (
              <NotificationSkeleton />
            )}

            {fetchState === "error" && (
              <div className="rounded-2xl bg-white dark:bg-[#161b22] p-6 text-center">
                <div className="h-12 w-12 mx-auto mb-3 rounded-full bg-rose-500/10 flex items-center justify-center">
                  <RefreshCw
                    className="h-5 w-5 text-rose-500"
                    strokeWidth={2.5}
                  />
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Couldn't load notifications
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Check your connection and try again
                </p>
                <button
                  onClick={() => {
                    tap();
                    fetchFeed();
                  }}
                  className="mt-3 h-9 px-4 rounded-xl bg-violet-600 text-white text-xs font-bold active:scale-[0.97] inline-flex items-center gap-1.5"
                  style={{ touchAction: "manipulation" }}
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.5} />
                  Retry
                </button>
              </div>
            )}

            {notifications.length > 0 && (
              <div className="space-y-2">
                {notifications.map((n) => {
                  const style = typeStyle(n.type);
                  const isBusy = busyIds.has(n.id);
                  return (
                    <div
                      key={n.id}
                      className={`rounded-2xl bg-white dark:bg-[#161b22] overflow-hidden ${n.is_read ? "opacity-70" : ""
                        }`}
                    >
                      <button
                        onClick={() => handleClick(n)}
                        className="w-full flex items-center gap-3 p-3 text-left active:opacity-80"
                        style={{ touchAction: "manipulation" }}
                      >
                        <div
                          className={`h-10 w-10 shrink-0 rounded-full ${style.bg} ${style.color} flex items-center justify-center`}
                        >
                          {style.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider ${style.color}`}
                            >
                              {style.label}
                            </span>
                            {!n.is_read && (
                              <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                            )}
                            <span className="ml-auto text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {new Date(n.created_at).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                            {n.title}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                            {n.message}
                          </p>
                        </div>
                        <ChevronRight
                          className="h-4 w-4 text-slate-400 shrink-0"
                          strokeWidth={2.5}
                        />
                      </button>
                      <div className="border-t border-slate-100 dark:border-white/[0.04] grid grid-cols-2">
                        <button
                          onClick={() => markOne(n.id)}
                          disabled={n.is_read || isBusy}
                          className="flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 active:bg-slate-50 dark:active:bg-white/[0.03] disabled:opacity-40"
                          style={{ touchAction: "manipulation" }}
                        >
                          <CheckCheck
                            className="h-3.5 w-3.5"
                            strokeWidth={2.5}
                          />
                          {n.is_read ? "Read" : "Mark read"}
                        </button>
                        <button
                          onClick={() => removeOne(n.id)}
                          disabled={isBusy}
                          className="flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 active:bg-rose-500/5 disabled:opacity-50"
                          style={{ touchAction: "manipulation" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {fetchState === "ready" && notifications.length === 0 && (
              <div className="rounded-2xl bg-white dark:bg-[#161b22] p-8 text-center">
                <div className="h-14 w-14 mx-auto mb-3 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center">
                  <Inbox className="h-6 w-6 text-slate-400" strokeWidth={2} />
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  You're all caught up
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto leading-relaxed">
                  Notifications about quizzes, billing, and account activity
                  will appear here.
                </p>
              </div>
            )}
          </div>
        </main>
      </div>

      <CenteredModal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.title ?? ""}
        maxWidthClass="max-w-md"
        maxHeight="90vh"
      >
        {selected &&
          (() => {
            const style = typeStyle(selected.type);
            const isBusy = busyIds.has(selected.id);
            return (
              <div className="px-4 pb-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md ${style.bg} ${style.color}`}
                  >
                    {style.icon}
                    {style.label}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#0d1117] p-3">
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {selected.message}
                  </p>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  <Clock className="h-3.5 w-3.5" strokeWidth={2.5} />
                  <span>
                    {new Date(selected.created_at).toLocaleString([], {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => {
                      tap();
                      setSelected(null);
                    }}
                    className="flex-1 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-[12px] font-bold active:scale-[0.97]"
                    style={{ touchAction: "manipulation" }}
                  >
                    Close
                  </button>

                  {selected.link_url && (
                    <button
                      onClick={() => {
                        tap();
                        const href = selected.link_url!;
                        setSelected(null);
                        navigate(href);
                      }}
                      className="flex-1 h-10 rounded-xl bg-violet-600 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.97]"
                      style={{ touchAction: "manipulation" }}
                    >
                      <Wallet className="h-3.5 w-3.5" strokeWidth={2.5} />
                      View wallet
                    </button>
                  )}

                  <button
                    onClick={() => removeOne(selected.id)}
                    disabled={isBusy}
                    className="flex-1 h-10 rounded-xl bg-rose-500 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] disabled:opacity-50"
                    style={{ touchAction: "manipulation" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                    Delete
                  </button>
                </div>
              </div>
            );
          })()}
      </CenteredModal>
    </>
  );
}