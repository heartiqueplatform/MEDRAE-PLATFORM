import { AlertCircle } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function SelectField({
    label, id, value, onValueChange, onBlur, showError, required, options, placeholder,
}: any) {
    return (
        <div className="space-y-1.5 md:space-y-2">
            <Label className={`text-xs md:text-sm ${showError ? "text-destructive" : ""}`}>
                {label} {required && <span className="text-destructive">*</span>}
            </Label>
            <Select value={value || ""} onValueChange={onValueChange}>
                <SelectTrigger
                    className={`text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04] ${showError ? "text-destructive" : ""}`}
                    onBlur={onBlur}
                >
                    <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent className="border-0 shadow-none bg-popover">
                    {options.map((opt: any) => (
                        <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
            {showError && (
                <p className="text-[10px] md:text-xs text-destructive flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" /> {label} is required
                </p>
            )}
        </div>
    );
}