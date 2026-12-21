import { ChevronRight, Crown, Flame } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { StreakBadge } from "@/features/streaks";
import type { UserProfileSnapshot } from "../types";

export function DrawerUserCard({
    profile,
    avatarUrl,
    streakCurrent,
    isOnline,
    activePlan,
    onClick,
}: {
    profile: UserProfileSnapshot;
    avatarUrl?: string;
    streakCurrent: number;
    isOnline: boolean;
    activePlan: string | null;
    onClick: () => void;
}) {
    const initials = profile.name?.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    return (
        <button
            onClick={onClick}
            className="w-full flex items-center gap-3 rounded-xl p-3.5 text-left bg-slate-50 dark:bg-[#161b22] border-0 active:scale-[0.98] transition-transform"
            style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
        >
            <div className="relative flex-shrink-0">
                <Avatar className="h-12 w-12">
                    <AvatarImage src={avatarUrl || ""} className="object-cover" />
                    <AvatarFallback className="bg-slate-200 dark:bg-[#21262d] text-blue-600 dark:text-[#58a6ff] font-bold">
                        {initials || "U"}
                    </AvatarFallback>
                </Avatar>
                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-slate-50 dark:border-[#161b22] ${isOnline ? "bg-green-500" : "bg-gray-500"}`} />
            </div>
            <div className="flex-1 text-left min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-bold text-[15px] text-slate-900 dark:text-[#f0f6fc] truncate">
                        {profile.name || "User"}
                    </h3>
                    {profile.role === "tutor" && (
                        <Crown className="h-3.5 w-3.5 text-amber-500 fill-amber-500 flex-shrink-0" />
                    )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-[#8b949e] truncate mt-0.5">
                    {profile.email || ""}
                </p>
                <div className="flex items-center gap-1.5 mt-1.5">
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4 rounded-full bg-slate-100 dark:bg-[#21262d] text-blue-700 dark:text-[#58a6ff] border-0">
                        {profile.role || "Student"}
                    </Badge>
                    {activePlan && (
                        <Badge className="text-[9px] px-1.5 py-0 h-4 rounded-full border-0 flex items-center gap-0.5 bg-gradient-to-r from-amber-400 to-yellow-500 text-black font-bold">
                            <Crown className="h-2.5 w-2.5" />
                            {activePlan}
                        </Badge>
                    )}
                    {streakCurrent > 0 && isOnline && (
                        <StreakBadge current={streakCurrent} size="sm" />
                    )}
                </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400 dark:text-[#6e7681] flex-shrink-0" />
        </button>
    );
}