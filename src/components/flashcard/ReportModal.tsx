// src/components/flashcard/ReportModal.tsx
import { Flag, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { CenteredModal } from "@/components/ui/CenteredModal";
import { FLASHCARD_REPORT_REASONS } from "./types";

export function ReportModal({
    open, themePrimary, reason, customText, submitting,
    onReasonChange, onCustomTextChange, onCancel, onSubmit,
}: {
    open: boolean;
    themePrimary: string;
    reason: string;
    customText: string;
    submitting: boolean;
    onReasonChange: (v: string) => void;
    onCustomTextChange: (v: string) => void;
    onCancel: () => void;
    onSubmit: () => void;
}) {
    const canSubmit = !!reason.trim() && !submitting;

    const footer = (
        <div className="flex flex-col sm:flex-row gap-3">
            <Button
                variant="outline"
                className="flex-1 order-2 sm:order-1"
                onClick={onCancel}
                disabled={submitting}
            >
                Cancel
            </Button>
            <Button
                onClick={onSubmit}
                disabled={!canSubmit}
                className="flex-1 text-white order-1 sm:order-2"
                style={{ background: themePrimary }}
            >
                {submitting ? "Submitting..." : "Submit Report"}
            </Button>
        </div>
    );

    return (
        <CenteredModal
            open={open}
            onClose={onCancel}
            title="Report Flashcard"
            maxWidthClass="max-w-md"
            locked={submitting}
            footer={footer}
        >
            <div className="px-4 pb-4">
                <div className="flex items-start gap-2 mb-4">
                    <div className="p-2 rounded-lg shrink-0" style={{ background: `${themePrimary}22` }}>
                        <Flag className="w-5 h-5" style={{ color: themePrimary }} />
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 pt-1.5">
                        Select a reason and optionally add details:
                    </p>
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            Reason for reporting *
                        </label>
                        <Select value={reason} onValueChange={onReasonChange}>
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select a reason..." />
                            </SelectTrigger>
                            <SelectContent>
                                {FLASHCARD_REPORT_REASONS.map((r) => (
                                    <SelectItem key={r} value={r}>{r}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            Additional details (Optional)
                        </label>
                        <textarea
                            value={customText}
                            onChange={(e) => onCustomTextChange(e.target.value)}
                            placeholder="Please provide more context about your report..."
                            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:border-transparent resize-none"
                            style={{ outlineColor: themePrimary }}
                            rows={4}
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            Your feedback helps us improve content quality.
                        </p>
                    </div>
                </div>
            </div>
        </CenteredModal>
    );
}

export function ViewReportModal({
    show, reason, themePrimary, onClose,
}: {
    show: boolean;
    reason: string;
    themePrimary: string;
    onClose: () => void;
}) {
    const footer = (
        <Button
            onClick={onClose}
            className="w-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
        >
            Close
        </Button>
    );

    return (
        <CenteredModal
            open={show}
            onClose={onClose}
            title="Your Report"
            maxWidthClass="max-w-md"
            footer={footer}
        >
            <div className="px-4 pb-4">
                <div className="flex items-start gap-2">
                    <div className="p-2 rounded-lg shrink-0" style={{ background: `${themePrimary}22` }}>
                        <AlertCircle className="w-5 h-5" style={{ color: themePrimary }} />
                    </div>
                    <div className="flex-1 bg-gray-50 dark:bg-gray-800/50 p-4 rounded-lg">
                        <p className="text-gray-700 dark:text-gray-300 font-medium whitespace-pre-wrap">
                            {reason}
                        </p>
                    </div>
                </div>
            </div>
        </CenteredModal>
    );
}