import { Loader2, LogOut } from "lucide-react";
import { CenteredModal } from "@/components/ui/CenteredModal";

export function DrawerLogoutDialog({
    open,
    isLoggingOut,
    onCancel,
    onConfirm,
}: {
    open: boolean;
    isLoggingOut: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}) {
    return (
        <CenteredModal open={open} onClose={onCancel} title="Sign out?" maxWidthClass="max-w-sm">
            <div className="px-4 pb-4 pt-1 space-y-4">
                <div className="flex flex-col items-center text-center gap-3 pt-1">
                    <div className="h-14 w-14 rounded-full flex items-center justify-center bg-rose-50 dark:bg-rose-400/10">
                        <LogOut className="h-6 w-6 text-rose-600 dark:text-rose-400" strokeWidth={2.25} />
                    </div>
                    <div>
                        <p className="text-[13px] text-slate-600 dark:text-slate-400 leading-snug max-w-[260px]">
                            You'll need to sign in again to access your dashboard, quizzes, and progress.
                        </p>
                    </div>
                </div>

                <div className="flex gap-2 pt-1">
                    <button
                        onClick={onCancel}
                        disabled={isLoggingOut}
                        className="flex-1 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-[13px] font-bold active:scale-[0.97] transition-transform disabled:opacity-50"
                        style={{ touchAction: "manipulation" }}
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={isLoggingOut}
                        className="flex-1 h-10 rounded-xl bg-rose-600 text-white text-[13px] font-bold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform disabled:opacity-70"
                        style={{ touchAction: "manipulation" }}
                    >
                        {isLoggingOut ? (
                            <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Signing out...</>
                        ) : "Sign out"}
                    </button>
                </div>
            </div>
        </CenteredModal>
    );
}