// src/workbench/components/BackupUpsell.tsx
import { Link } from "react-router-dom";
import { CloudOff, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function BackupUpsell({ compact = false }: { compact?: boolean }) {
    if (compact) {
        return (
            <Link
                to="/subscription"
                className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs"
            >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span className="flex-1">Back up to cloud — premium</span>
                <span className="text-primary font-medium">Upgrade</span>
            </Link>
        );
    }

    return (
        <Card className="rounded-2xl border-primary/20 bg-gradient-to-br from-primary/[0.06] via-primary/[0.02] to-transparent">
            <CardContent className="p-5 space-y-3">
                <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                        <CloudOff className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold">Cloud backup is a premium feature</p>
                        <p className="text-xs text-muted-foreground">
                            Everything you do in Workbench is saved on this device for free.
                            Upgrade to back up to the cloud and use Workbench on more than one device.
                        </p>
                    </div>
                </div>
                <Button asChild className="w-full h-10 rounded-xl">
                    <Link to="/subscription">Upgrade for cloud backup</Link>
                </Button>
            </CardContent>
        </Card>
    );
}