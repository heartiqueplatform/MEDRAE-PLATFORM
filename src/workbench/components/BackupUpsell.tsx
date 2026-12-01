// src/workbench/components/BackupUpsell.tsx
import { Link } from "react-router-dom";
import { CloudOff, Sparkles } from "lucide-react";
import { CARD_HERO, BTN_PRIMARY } from "../ui/tokens";

export function BackupUpsell({ compact = false }: { compact?: boolean }) {
    if (compact) {
        return (
            <Link
                to="/subscription"
                className="flex items-center gap-2.5 rounded-2xl bg-primary/[0.08] dark:bg-primary/[0.12] px-3.5 py-2.5 transition-all active:scale-[0.98]"
            >
                <div className="h-6 w-6 rounded-full bg-primary/15 dark:bg-primary/20 flex items-center justify-center shrink-0">
                    <Sparkles className="h-3 w-3 text-primary" />
                </div>
                <span className="flex-1 text-xs font-medium text-foreground">
                    Back up to cloud
                    <span className="text-muted-foreground/70 font-normal"> · premium</span>
                </span>
                <span className="text-[11px] font-semibold text-primary">
                    Upgrade
                </span>
            </Link>
        );
    }

    return (
        <div className={`${CARD_HERO} p-5`}>
            <div className="flex items-start gap-3.5">
                <div className="h-10 w-10 rounded-2xl bg-primary/10 dark:bg-primary/15 flex items-center justify-center shrink-0">
                    <CloudOff className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold tracking-tight">
                        Cloud backup is premium
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                        Everything you do in Workbench is saved on this device for free.
                        Upgrade to back up to the cloud and use Workbench on more than one device.
                    </p>
                </div>
            </div>
            <Link
                to="/subscription"
                className={`${BTN_PRIMARY} mt-4 w-full inline-flex items-center justify-center text-sm`}
            >
                Upgrade for cloud backup
            </Link>
        </div>
    );
}