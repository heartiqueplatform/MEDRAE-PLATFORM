// src/workbench/WorkbenchGate.tsx
// Renders children only for granted users. Denied users get a clear
// screen with a link to /subscription and an export-my-data escape
// hatch so their local Workbench data is never held hostage.
import { Link } from "react-router-dom";
import { useWorkbenchAccess } from "./access/WorkbenchAccessProvider";
import { Lock, Loader2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export function WorkbenchGate({ children }: { children: React.ReactNode }) {
    const { state } = useWorkbenchAccess();

    if (state.kind === "loading") {
        return (
            <div className="min-h-[100dvh] flex items-center justify-center bg-background">
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                    <Loader2 className="h-6 w-6 animate-spin" />
                    <p className="text-sm">Checking access…</p>
                </div>
            </div>
        );
    }

    if (state.kind === "denied") {
        const copy =
            state.reason === "offline_stale"
                ? "You're offline and it's been a while since your last check-in. Reconnect once to keep using Workbench."
                : state.reason === "expired"
                    ? "Your Medrae subscription has ended. Renew to continue using Workbench."
                    : state.reason === "no_user"
                        ? "Please sign in to use Workbench."
                        : "Workbench is a premium feature.";

        return (
            <div className="min-h-[100dvh] flex items-center justify-center bg-background px-6">
                <div className="max-w-sm w-full text-center space-y-5">
                    <div className="mx-auto h-14 w-14 rounded-2xl bg-muted flex items-center justify-center">
                        {state.reason === "offline_stale"
                            ? <WifiOff className="h-7 w-7 text-muted-foreground" />
                            : <Lock className="h-7 w-7 text-muted-foreground" />}
                    </div>
                    <div className="space-y-1.5">
                        <h1 className="text-xl font-semibold tracking-tight">Workbench</h1>
                        <p className="text-sm text-muted-foreground leading-relaxed">{copy}</p>
                    </div>
                    <div className="flex flex-col gap-2">
                        <Button asChild className="w-full h-11 rounded-xl">
                            <Link to="/subscription">View subscription</Link>
                        </Button>
                        <Button asChild variant="outline" className="w-full h-11 rounded-xl">
                            <Link to="/workbench/export-only">Export my local data</Link>
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}