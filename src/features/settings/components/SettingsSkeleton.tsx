import { Separator } from "@/components/ui/separator";
import { SettingsHeader } from "./SettingsHeader";

export function SettingsSkeleton({ onBack }: { onBack: () => void }) {
    return (
        <div className="h-[100dvh] w-full flex flex-col bg-background overflow-hidden">
            <SettingsHeader onBack={onBack} />
            <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden no-scrollbar">
                <div className="mx-auto w-full max-w-3xl px-2 py-4 md:py-6 pb-24 safe-bottom space-y-3 md:space-y-4">
                    <div className="w-full overflow-hidden p-3 md:p-4 rounded-2xl bg-card">
                        <div className="space-y-2 md:space-y-3 animate-pulse">
                            <div className="flex items-center gap-2 md:gap-3">
                                <div className="h-16 w-16 md:h-20 md:w-20 rounded-full bg-muted shrink-0" />
                                <div className="flex flex-col gap-1 min-w-0 flex-1">
                                    <div className="h-5 md:h-6 w-32 max-w-full bg-muted rounded" />
                                    <div className="h-3 md:h-4 w-40 max-w-full bg-muted rounded" />
                                    <div className="h-3 md:h-4 w-32 max-w-full bg-muted rounded" />
                                </div>
                            </div>
                            <Separator className="bg-muted" />
                            <div className="grid gap-1.5 md:gap-2 md:grid-cols-2">
                                {[1, 2, 3, 4, 5, 6].map((i) => (
                                    <div key={i} className="h-4 md:h-5 w-32 max-w-full bg-muted rounded" />
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="grid w-full grid-cols-2 h-10 md:h-11 gap-1">
                        <div className="h-10 md:h-11 bg-muted rounded-lg md:rounded-xl" />
                        <div className="h-10 md:h-11 bg-muted rounded-lg md:rounded-xl" />
                    </div>
                    <div className="rounded-2xl bg-card">
                        <div className="animate-pulse p-3 md:p-4 space-y-3">
                            <div className="h-6 md:h-7 w-48 max-w-full bg-muted rounded" />
                            <div className="h-10 md:h-11 w-full bg-muted rounded" />
                            <div className="h-10 md:h-11 w-full bg-muted rounded" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}