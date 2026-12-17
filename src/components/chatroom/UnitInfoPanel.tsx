// src/components/chatroom/UnitInfoPanel.tsx
// ─────────────────────────────────────────────────────────────
// Right-hand info panel (desktop fullscreen).
//   • Unit mode (default): active member count, description
//   • DM mode (when `dm` prop is passed): profile card
// ─────────────────────────────────────────────────────────────
import { memo, useMemo, useState } from "react";
import { Users, ChevronRight, MessageSquare, Clock } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Unit, Message } from "./types";

interface DMInfo {
    name: string;
    avatar_url: string | null;
    user_id: string;
    lastMessageAt?: string;
}

interface Props {
    unit?: Unit | undefined;
    messages: Message[];
    onCollapse: () => void;
    dm?: DMInfo;
}

function initials(name: string | null | undefined): string {
    const n = (name || "?").trim();
    if (!n) return "?";
    const parts = n.split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

const UnitInfoPanel = memo(function UnitInfoPanel({
    unit, messages, onCollapse, dm,
}: Props) {
    // ── DM MODE ────────────────────────────────────────────────
    if (dm) {
        return (
            <DMInfoView dm={dm} onCollapse={onCollapse} />
        );
    }

    // ── UNIT MODE (unchanged behavior) ─────────────────────────
    return <UnitInfoView unit={unit} messages={messages} onCollapse={onCollapse} />;
});

function UnitInfoView({
    unit, messages, onCollapse,
}: { unit?: Unit; messages: Message[]; onCollapse: () => void }) {
    const [imgFailed, setImgFailed] = useState(false);

    const activeMembers = useMemo(() => {
        const set = new Set<string>();
        messages.forEach((m) => { if (m.user_id) set.add(m.user_id); });
        return set.size;
    }, [messages]);

    if (!unit) {
        return (
            <div className="h-full w-full flex flex-col bg-white dark:bg-[#161b22] border-l border-gray-100 dark:border-white/5">
                <div className="flex-1 flex flex-col items-center justify-center px-4 text-center text-gray-400">
                    <Users className="w-8 h-8 text-gray-300 dark:text-gray-600 mb-2" />
                    <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        No unit selected
                    </p>
                </div>
                <PanelFooter onCollapse={onCollapse} />
            </div>
        );
    }

    const avatarUrl = unit.image_url?.trim() ? unit.image_url : null;
    const showImg = !!avatarUrl && !imgFailed;

    return (
        <div className="h-full w-full flex flex-col bg-white dark:bg-[#161b22] border-l border-gray-100 dark:border-white/5">
            <div className="flex-1 overflow-y-auto px-4 py-6 flex flex-col items-center text-center">
                <div className="h-20 w-20 rounded-full overflow-hidden bg-gray-100 dark:bg-[#21262d] mb-3">
                    {showImg ? (
                        <img
                            src={avatarUrl!}
                            alt={unit.title}
                            className="h-full w-full object-cover"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => setImgFailed(true)}
                        />
                    ) : (
                        <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-lg font-bold">
                            {unit.title.substring(0, 2).toUpperCase()}
                        </div>
                    )}
                </div>
                <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200 truncate max-w-full">
                    {unit.title}
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                    Nursing unit room
                </p>

                <div className="w-full mt-6 grid grid-cols-1 gap-2">
                    <StatCard
                        icon={<Users size={14} />}
                        label="Active members"
                        value={String(activeMembers)}
                    />
                    <StatCard
                        icon={<MessageSquare size={14} />}
                        label="Messages"
                        value={String(messages.length)}
                    />
                </div>
            </div>
            <PanelFooter onCollapse={onCollapse} />
        </div>
    );
}

function DMInfoView({ dm, onCollapse }: { dm: DMInfo; onCollapse: () => void }) {
    const [imgFailed, setImgFailed] = useState(false);
    const showImg = !!dm.avatar_url && !imgFailed;

    const lastSeen = dm.lastMessageAt
        ? new Date(dm.lastMessageAt).toLocaleString([], {
            month: "short", day: "numeric",
            hour: "2-digit", minute: "2-digit",
        })
        : null;

    return (
        <div className="h-full w-full flex flex-col bg-white dark:bg-[#161b22] border-l border-gray-100 dark:border-white/5">
            <div className="flex-1 overflow-y-auto px-4 py-6 flex flex-col items-center text-center">
                <div className="h-20 w-20 rounded-full overflow-hidden bg-gray-100 dark:bg-[#21262d] mb-3">
                    {showImg ? (
                        <img
                            src={dm.avatar_url!}
                            alt={dm.name}
                            className="h-full w-full object-cover"
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => setImgFailed(true)}
                        />
                    ) : (
                        <Avatar className="h-full w-full">
                            <AvatarFallback className="bg-gradient-to-br from-emerald-400 to-teal-500 text-white text-lg font-bold">
                                {initials(dm.name)}
                            </AvatarFallback>
                        </Avatar>
                    )}
                </div>
                <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200 truncate max-w-full">
                    {dm.name}
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                    Direct message
                </p>

                <div className="w-full mt-6 grid grid-cols-1 gap-2">
                    {lastSeen && (
                        <StatCard
                            icon={<Clock size={14} />}
                            label="Last activity"
                            value={lastSeen}
                        />
                    )}
                </div>
            </div>
            <PanelFooter onCollapse={onCollapse} />
        </div>
    );
}

function StatCard({
    icon, label, value,
}: { icon: React.ReactNode; label: string; value: string }) {
    return (
        <div className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-[#21262d]">
            <span className="text-gray-500 dark:text-gray-400 shrink-0">{icon}</span>
            <div className="flex flex-col items-start min-w-0">
                <span className="text-[9.5px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                    {label}
                </span>
                <span className="text-[12.5px] font-semibold text-gray-800 dark:text-gray-200 truncate max-w-full">
                    {value}
                </span>
            </div>
        </div>
    );
}

function PanelFooter({ onCollapse }: { onCollapse: () => void }) {
    return (
        <div className="shrink-0 border-t border-gray-100 dark:border-white/5">
            <button
                onClick={onCollapse}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-3 text-[11.5px] font-semibold text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-[#21262d] transition-colors"
            >
                <ChevronRight size={14} />
                Collapse panel
            </button>
        </div>
    );
}

export default UnitInfoPanel;