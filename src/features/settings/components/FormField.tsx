import { AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function FormField({
    label, id, value, onChange, onBlur, showError, required, type = "text", placeholder,
}: any) {
    return (
        <div className="space-y-1.5 md:space-y-2">
            <Label htmlFor={id} className={`text-xs md:text-sm ${showError ? "text-destructive" : ""}`}>
                {label} {required && <span className="text-destructive">*</span>}
            </Label>
            <Input
                id={id}
                type={type}
                value={value || ""}
                onChange={onChange}
                onBlur={onBlur}
                placeholder={placeholder}
                className={`text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-ring/30 ${showError ? "ring-1 ring-destructive" : ""}`}
            />
            {showError && (
                <p className="text-[10px] md:text-xs text-destructive flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" /> {label} is required
                </p>
            )}
        </div>
    );
}