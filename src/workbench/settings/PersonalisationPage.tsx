// src/workbench/settings/PersonalisationPage.tsx
import { SettingsPanel } from "./SettingsPanel";

export function PersonalisationPage() {
    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-lg font-semibold tracking-tight">Personalisation</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                    Tune Workbench to how you actually work.
                </p>
            </div>
            <SettingsPanel />
        </div>
    );
}