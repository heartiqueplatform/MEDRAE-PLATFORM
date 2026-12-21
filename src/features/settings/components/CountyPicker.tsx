import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { counties } from "@/components/forms/institutions.data";

export function CountyPicker({
    value, onChange, hasError,
}: {
    value: string;
    onChange: (v: string) => void;
    hasError?: boolean;
}) {
    return (
        <Select value={value || ""} onValueChange={onChange}>
            <SelectTrigger
                className={`text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04] ${hasError ? "text-destructive" : ""}`}
            >
                <SelectValue placeholder="Choose county" />
            </SelectTrigger>
            <SelectContent className="max-h-[300px] border-0 shadow-none bg-popover">
                {counties.map((county) => (
                    <SelectItem key={county.value} value={county.value}>
                        {county.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}