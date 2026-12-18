// src/components/FloatingChat.tsx
import { useEffect, useState, useCallback, useRef } from "react";
import { useAuth } from "@/context/AuthProvider";
import FloatingChatShell, { type DesktopChatMode } from "./FloatingChatShell";
import { useChatData } from "./chatroom/chatHooks";
import { useDMData } from "./chatroom/dmHooks";
import { useBuddies, type BuddyRow } from "./chatroom/useBuddies";
import ChatListPanel from "./chatroom/ChatListPanel";
import ChatRoomPanel from "./chatroom/ChatRoomPanel";
import DMPanel from "./chatroom/DMPanel";
import ChatActionSheet from "./chatroom/ChatActionSheet";
import UnitInfoPanel from "./chatroom/UnitInfoPanel";
import ResizeHandle from "./chatroom/ResizeHandle";
import { Unit } from "./chatroom/types";
import type { PersonResult } from "./chatroom/PeopleSheet";

interface FloatingChatProps {
  currentUserId: string;
  isOpen?: boolean;
  onClose?: () => void;
}

const INFO_MIN = 180;
const INFO_MAX = 400;
const INFO_DEFAULT = 260;

export default function FloatingChat({
  currentUserId: propUserId,
  isOpen = true,
  onClose,
}: FloatingChatProps) {
  const { user } = useAuth();
  const currentUserId = propUserId || user?.id || "";

  const [desktopMode, setDesktopMode] = useState<DesktopChatMode>(() => {
    if (typeof window === "undefined") return "fullscreen";
    return (localStorage.getItem("chat_desktop_mode") as DesktopChatMode) || "fullscreen";
  });

  const [rightWidth, setRightWidth] = useState<number>(() => {
    if (typeof window === "undefined") return INFO_DEFAULT;
    const saved = localStorage.getItem("chat_info_width");
    if (saved === "0") return 0;
    const n = saved ? parseInt(saved) : NaN;
    if (Number.isFinite(n) && n >= INFO_MIN && n <= INFO_MAX) return n;
    return INFO_DEFAULT;
  });

  const [actionSheetUnit, setActionSheetUnit] = useState<Unit | null>(null);

  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(min-width: 768px)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    setIsDesktop(mq.matches);
    const h = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", h);
    return () => mq.removeEventListener("change", h);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem("chat_desktop_mode", desktopMode);
  }, [desktopMode]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem("chat_info_width", String(rightWidth));
  }, [rightWidth]);

  const data = useChatData(currentUserId);
  const dm = useDMData(currentUserId);
  const bd = useBuddies(currentUserId);

  const [paneKind, setPaneKind] = useState<"unit" | "dm">("unit");

  useEffect(() => {
    if (dm.activeThreadId) setPaneKind("dm");
  }, [dm.activeThreadId]);

  useEffect(() => {
    if (data.activeUnit) setPaneKind("unit");
  }, [data.activeUnit]);

  // Capture latest dm so event handlers don't go stale
  const dmRef = useRef(dm);
  useEffect(() => { dmRef.current = dm; }, [dm]);

  // External callers (ProfileMessageButton) fire `open-dm-user` —
  // we flip paneKind to "dm" IMMEDIATELY (before async work) so the
  // DMPanel shows its loading skeleton instead of the list.
  useEffect(() => {
    if (!currentUserId) return;
    const handler = async (e: Event) => {
      const detail = (e as CustomEvent<{
        userId: string;
        name: string;
        avatar_url: string | null;
      }>).detail;
      if (!detail?.userId) return;
      if (detail.userId === currentUserId) return;
      // Clear the pending buffer — we're handling the event now.
      (window as any).__pendingDM = null;
      // Flip pane synchronously → DMPanel shows loading skeleton
      setPaneKind("dm");

      try {
        const thread = await dmRef.current.ensureThread(detail.userId);
        if (!thread) return;
        dmRef.current.openThread(thread.id, thread, {
          user_id: detail.userId,
          name: detail.name,
          avatar_url: detail.avatar_url,
        });
      } catch (err) {
        console.error("[FloatingChat] open-dm-user failed:", err);
      }
    };
    window.addEventListener("open-dm-user", handler);
    return () => window.removeEventListener("open-dm-user", handler);
  }, [currentUserId]);

  // Mount-time pending DM check — if ProfileMessageButton was tapped while
  // the chat overlay was closed, the open-dm-user event fired before this
  // component mounted. Pick up the buffered request here.
  useEffect(() => {
    if (!currentUserId) return;
    const pending = (window as any).__pendingDM;
    if (!pending?.userId) return;

    // Clear the buffer so we don't double-process.
    (window as any).__pendingDM = null;

    if (pending.userId === currentUserId) return;

    setPaneKind("dm");

    (async () => {
      try {
        const thread = await dmRef.current.ensureThread(pending.userId);
        if (!thread) return;
        dmRef.current.openThread(thread.id, thread, {
          user_id: pending.userId,
          name: pending.name,
          avatar_url: pending.avatar_url,
        });
      } catch (err) {
        console.error("[FloatingChat] pending DM mount-fail:", err);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!currentUserId) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-white dark:bg-[#161b22]">
        <p className="text-sm text-slate-500 dark:text-slate-400">Sign in to chat</p>
      </div>
    );
  }

  const activeUnitData = data.userUnits.find((u) => u.unit_code === data.activeUnit);
  const activeMessages = data.activeUnit ? data.messagesMap[data.activeUnit] || [] : [];

  const activeThreadSummary = dm.activeThread;
  const activeTimeline = dm.activeTimeline;

  const collapsed = rightWidth === 0;
  const isFullscreenDesktop = isDesktop && desktopMode === "fullscreen";
  const isFloatingDesktop = isDesktop && desktopMode === "floating";

  // showingDM no longer requires activeThreadSummary to be present —
  // while the thread is being created, DMPanel renders a loading skeleton
  // (controlled by its own `loading` prop).
  const showingDM = paneKind === "dm";
  const showingUnit = paneKind === "unit" && !!data.activeUnit;

  const showList =
    isFullscreenDesktop ||
    (!isDesktop && data.activeScreen === "list" && !dm.activeThreadId && paneKind !== "dm") ||
    (isFloatingDesktop && data.activeScreen === "list" && !dm.activeThreadId && paneKind !== "dm");

  const showChat =
    isFullscreenDesktop ||
    (!isDesktop && (data.activeScreen === "chat" || !!dm.activeThreadId || paneKind === "dm")) ||
    (isFloatingDesktop && (data.activeScreen === "chat" || !!dm.activeThreadId || paneKind === "dm"));

  const showInfo = isFullscreenDesktop;

  // ── Handlers ────────────────────────────────────────────────
  const handleOpenDMThread = (threadId: string) => {
    dm.openThread(threadId);
    setPaneKind("dm");
  };

  const handleBackFromDM = () => {
    dm.closeThread();
    setPaneKind("unit");
    data.backToList();
  };

  const handleBackFromUnit = () => {
    data.backToList();
    dm.closeThread();
    setPaneKind("unit");
  };

  const handleOpenPersonFromSheet = async (person: PersonResult) => {
    const thread = await dm.ensureThread(person.user_id);
    if (!thread) return;
    dm.openThread(thread.id, thread, {
      user_id: person.user_id,
      name: person.name,
      avatar_url: person.avatar_url,
    });
    setPaneKind("dm");
  };

  const handleOpenBuddy = useCallback((buddy: BuddyRow) => {
    if (!buddy.thread_id) return;
    dm.openThread(buddy.thread_id, undefined, {
      user_id: buddy.user_id,
      name: buddy.name,
      avatar_url: buddy.avatar_url,
    });
    setPaneKind("dm");
  }, [dm]);

  const handleOpenSuggestion = useCallback(async (s: BuddyRow) => {
    const thread = await dm.ensureThread(s.user_id);
    if (!thread) return;
    dm.openThread(thread.id, thread, {
      user_id: s.user_id,
      name: s.name,
      avatar_url: s.avatar_url,
    });
    setPaneKind("dm");
    bd.refresh();
  }, [dm, bd]);

  const handleOpenUnit = (unit: Unit) => {
    if (!isFullscreenDesktop) dm.closeThread();
    setPaneKind("unit");
    data.openUnit(unit.unit_code);
  };

  const showInfoDM = showInfo && showingDM && !!activeThreadSummary;

  return (
    <FloatingChatShell
      isOpen={isOpen}
      onClose={onClose || (() => { })}
      desktopMode={desktopMode}
      rightWidth={rightWidth}
      onExpandRight={() => setRightWidth(INFO_DEFAULT)}
    >
      {showList && (
        <div
          className={
            "flex flex-col h-full w-full overflow-hidden bg-white dark:bg-[#161b22]" +
            (isFullscreenDesktop ? " md:border-r md:border-gray-100 md:dark:border-white/5" : "")
          }
        >
          <ChatListPanel
            visibleUnits={data.visibleUnits}
            archivedList={data.archivedList}
            messagesMap={data.messagesMap}
            lastReadMap={data.lastReadMap}
            pinnedUnits={data.pinnedUnits}
            searchQuery={data.searchQuery}
            setSearchQuery={data.setSearchQuery}
            activeUnit={data.activeUnit}
            onOpenUnit={handleOpenUnit}
            onOpenActionSheet={setActionSheetUnit}
            onClose={onClose}
            layout={isFullscreenDesktop ? "columns" : "stacked"}
            showHeaderClose={!isFullscreenDesktop}
            desktopMode={isDesktop ? desktopMode : undefined}
            onToggleDesktopMode={
              isDesktop
                ? () => setDesktopMode((m) => (m === "fullscreen" ? "floating" : "fullscreen"))
                : undefined
            }
            groupedUnits={data.groupedUnits}
            lastMessageByUnit={data.lastMessageByUnit}
            unreadByUnit={data.unreadByUnit}
            dmThreads={dm.threads}
            activeThreadId={dm.activeThreadId}
            onOpenThread={handleOpenDMThread}
            onOpenPeople={handleOpenPersonFromSheet}
            onSearchUsers={dm.searchUsers}
            suggestedUsers={dm.suggestedUsers}
            currentUserId={currentUserId}
            buddies={bd.buddies}
            suggestions={bd.suggestions}
            myInstitution={bd.my_institution}
            onOpenBuddy={handleOpenBuddy}
            onOpenSuggestion={handleOpenSuggestion}
            loadingBuddies={bd.loading}
          />
        </div>
      )}

      {showChat && (
        <div className="flex flex-col h-full w-full overflow-hidden relative">
          {showingDM ? (
            <DMPanel
              thread={activeThreadSummary}
              timeline={activeTimeline}
              loading={!activeThreadSummary}
              currentUserId={currentUserId}
              templates={dm.templates}
              onBack={handleBackFromDM}
              onClose={!isFullscreenDesktop ? onClose : undefined}
              onSend={dm.sendDMMessage}
              onSendInteraction={async (args) => {
                await dm.sendInteraction(args);
              }}
              onRespond={dm.respondToInteraction}
              getMessageTickState={dm.getMessageTickState}
              onDismiss={dm.dismissInteraction}
              onEdit={dm.editDMMessage}
              onDelete={dm.deleteDMMessage}
              fetchRandomQuestion={dm.fetchRandomQuestion}
              fetchRandomChallenge={dm.fetchRandomChallenge}
              onSendQuestion={async (snap, note) => {
                if (!activeThreadSummary) return;
                await dm.sendQuestion({
                  threadId: activeThreadSummary.thread.id,
                  recipientId: activeThreadSummary.other_user_id,
                  snapshot: snap,
                  note,
                });
              }}
              onSendChallenge={async (snap, note) => {
                if (!activeThreadSummary) return;
                await dm.sendChallenge({
                  threadId: activeThreadSummary.thread.id,
                  recipientId: activeThreadSummary.other_user_id,
                  snapshot: snap,
                  note,
                });
              }}
            />
          ) : showingUnit ? (
            <ChatRoomPanel
              activeUnit={data.activeUnit}
              activeUnitData={activeUnitData}
              messages={activeMessages}
              currentUserId={currentUserId}
              layout={isFullscreenDesktop ? "columns" : "stacked"}
              onBack={handleBackFromUnit}
              onClose={!isFullscreenDesktop ? onClose : undefined}
              onSend={data.sendMessage}
              onEdit={data.editMessage}
              onDelete={data.deleteMessage}
            />
          ) : (
            <EmptyChatState />
          )}
        </div>
      )}

      {showInfo && (
        <div className="h-full w-full overflow-hidden relative">
          {!collapsed && (
            <ResizeHandle
              width={rightWidth}
              onResize={setRightWidth}
              min={INFO_MIN}
              max={INFO_MAX}
            />
          )}
          <div style={{ display: collapsed ? "none" : "block" }} className="h-full">
            {showInfoDM && activeThreadSummary ? (
              <UnitInfoPanel
                unit={undefined}
                messages={[]}
                onCollapse={() => setRightWidth(0)}
                dm={{
                  name: activeThreadSummary.other_user_name,
                  avatar_url: activeThreadSummary.other_user_avatar,
                  user_id: activeThreadSummary.other_user_id,
                  lastMessageAt: activeThreadSummary.last_message_at,
                }}
              />
            ) : (
              <UnitInfoPanel
                unit={activeUnitData}
                messages={activeMessages}
                onCollapse={() => setRightWidth(0)}
              />
            )}
          </div>
        </div>
      )}

      {actionSheetUnit && (
        <ChatActionSheet
          unit={actionSheetUnit}
          isArchived={data.archivedUnits.has(actionSheetUnit.unit_code)}
          isPinned={data.pinnedUnits.has(actionSheetUnit.unit_code)}
          onClose={() => setActionSheetUnit(null)}
          onPin={data.pinUnit}
          onUnpin={data.unpinUnit}
          onArchive={data.archiveUnit}
          onUnarchive={data.unarchiveUnit}
        />
      )}
    </FloatingChatShell>
  );
}

function EmptyChatState() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center bg-white dark:bg-[#0d1117] text-gray-400">
      <div className="p-6 bg-gray-50 dark:bg-[#21262d] rounded-full mb-4">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
          className="text-gray-300 dark:text-gray-600">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      </div>
      <p className="text-sm font-medium text-gray-500 dark:text-gray-500">
        Select a conversation to start
      </p>
      <p className="text-[11px] text-gray-400 dark:text-gray-600 mt-1">
        Nursing units or personal messages
      </p>
    </div>
  );
}