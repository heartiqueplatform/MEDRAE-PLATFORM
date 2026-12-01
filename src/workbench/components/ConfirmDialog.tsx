// src/workbench/components/ConfirmDialog.tsx
import {
    Dialog, DialogContent, DialogHeader, DialogTitle,
    DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function ConfirmDialog({
    open, onOpenChange, title, description,
    confirmLabel = "Delete", destructive = true, onConfirm, busy,
}: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    title: string;
    description?: string;
    confirmLabel?: string;
    destructive?: boolean;
    onConfirm: () => void;
    busy?: boolean;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="rounded-2xl max-w-sm">
                <DialogHeader>
                    <DialogTitle className="text-base">{title}</DialogTitle>
                    {description && (
                        <DialogDescription className="text-xs">{description}</DialogDescription>
                    )}
                </DialogHeader>
                <DialogFooter className="gap-2 flex-col-reverse sm:flex-row">
                    <Button
                        variant="outline"
                        className="rounded-xl h-10"
                        onClick={() => onOpenChange(false)}
                        disabled={busy}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant={destructive ? "destructive" : "default"}
                        className="rounded-xl h-10"
                        onClick={onConfirm}
                        disabled={busy}
                    >
                        {busy ? "…" : confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}