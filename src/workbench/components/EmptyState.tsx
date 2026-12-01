// src/workbench/components/EmptyState.tsx
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmptyState({
    icon: Icon,
    title,
    description,
    actionLabel,
    onAction,
}: {
    icon: LucideIcon;
    title: string;
    description?: string;
    actionLabel?: string;
    onAction?: () => void;
}) {
    return (
        <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="h-12 w-12 rounded-2xl bg-muted flex items-center justify-center mb-3">
                <Icon className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium">{title}</p>
            {description && (
                <p className="text-xs text-muted-foreground mt-1 max-w-xs">{description}</p>
            )}
            {actionLabel && onAction && (
                <Button onClick={onAction} size="sm" className="mt-4 rounded-xl">
                    {actionLabel}
                </Button>
            )}
        </div>
    );
}