import { WifiOff } from "lucide-react";

export const OfflineBanner = ({ pendingCount }: { pendingCount: number }) => (
    <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center gap-2">
        <WifiOff size={12} className="text-amber-600 dark:text-amber-400" />
        <p className="text-[10.5px] text-amber-700 dark:text-amber-300">
            {pendingCount > 0
                ? `Offline · ${pendingCount} ${pendingCount === 1 ? "item" : "items"} will sync`
                : "Offline · showing saved data"}
        </p>
    </div>
);