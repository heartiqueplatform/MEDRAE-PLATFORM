// src/components/challenge/tabs/SentTab.tsx

import { Send, Clock, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SentTabProps {
    outgoing: any[];
    cancelChallenge: (challengeId: string) => void;
}

export function SentTab({ outgoing, cancelChallenge }: SentTabProps) {
    if (outgoing.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-3 opacity-50 px-2">
                <Send size={48} className="text-slate-300" />
                <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">No Sent Challenges</p>
                <p className="text-xs text-slate-400">Your pending challenges will appear here</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col">
            {outgoing.map((challenge: any) => (
                <div
                    key={challenge.id}
                    className="group flex items-center gap-3 px-3 py-2.5
                               transition-colors duration-150
                               hover:bg-slate-50 dark:hover:bg-white/5"
                >
                    <div className="relative shrink-0">
                        <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                            {challenge.to_user?.avatar_url ? (
                                <img
                                    src={challenge.to_user.avatar_url}
                                    className="w-full h-full object-cover"
                                    alt={challenge.to_user.name}
                                    loading="lazy"
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-400 text-lg">
                                    {challenge.to_user?.name?.[0]?.toUpperCase() || "?"}
                                </div>
                            )}
                        </div>
                        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-amber-500 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900">
                            <Clock size={8} className="text-white" />
                        </span>
                    </div>

                    <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white truncate leading-tight">
                            {challenge.to_user?.name || "Unknown"}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
                            Awaiting Response
                        </p>
                    </div>

                    <Button
                        onClick={() => cancelChallenge(challenge.id)}
                        size="sm"
                        variant="outline"
                        className="shrink-0 h-8 px-3 rounded-full border-0 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 font-bold text-[11px] transition-colors active:scale-95"
                        style={{ touchAction: "manipulation" }}
                    >
                        <X size={12} className="mr-1" />
                        Cancel
                    </Button>
                </div>
            ))}
        </div>
    );
}