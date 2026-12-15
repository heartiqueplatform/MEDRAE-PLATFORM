// src/pages/last-minute/reader/components/ReaderModals.tsx
//
// All the modals that the reader opens:
//   FinishGateModal, ResultModal, PastResultsPanel, MistakeReviewModal,
//   UserProfileModal (creator).

import FinishGateModal from "@/components/last-minute/FinishGateModal";
import ResultModal from "@/components/last-minute/ResultModal";
import PastResultsPanel from "@/components/last-minute/PastResultsPanel";
import MistakeReviewModal from "@/components/last-minute/MistakeReviewModal";
import { UserProfileModal } from "@/components/UserProfileModal";

interface Props {
    showFinishGate: boolean;
    missingIdxs: number[];
    total: number;
    finalizing: boolean;
    onJump: (i: number) => void;
    onFinishAnyway: () => void;
    setShowFinishGate: (b: boolean) => void;

    showResult: boolean;
    paperId: string | null;
    slug: string | undefined;
    setShowResult: (b: boolean) => void;
    onReviewMistakes: (wrongIndices: number[]) => void;
    onRestart: () => void;

    showPast: boolean;
    setShowPast: (b: boolean) => void;

    showReview: boolean;
    setShowReview: (b: boolean) => void;
    answeredIdList: string[];

    creatorProfileOpen: boolean;
    creatorUserId: string | null;
    setCreatorProfileOpen: (b: boolean) => void;
}

export function ReaderModals({
    showFinishGate, missingIdxs, total, finalizing,
    onJump, onFinishAnyway, setShowFinishGate,
    showResult, paperId, slug, setShowResult, onReviewMistakes, onRestart,
    showPast, setShowPast,
    showReview, setShowReview, answeredIdList,
    creatorProfileOpen, creatorUserId, setCreatorProfileOpen,
}: Props) {
    return (
        <>
            <FinishGateModal
                open={showFinishGate}
                missingIdxs={missingIdxs}
                total={total}
                busy={finalizing}
                onJump={onJump}
                onFinishAnyway={onFinishAnyway}
                onClose={() => setShowFinishGate(false)}
            />

            <ResultModal
                open={showResult}
                paperId={paperId}
                slug={slug ?? ""}
                onClose={() => setShowResult(false)}
                onReviewMistakes={onReviewMistakes}
                onRestart={onRestart}
            />

            <PastResultsPanel
                open={showPast}
                paperId={paperId}
                onClose={() => setShowPast(false)}
                onOpenResult={() => { setShowPast(false); setShowResult(true); }}
            />

            {creatorProfileOpen && creatorUserId && (
                <UserProfileModal
                    open={creatorProfileOpen}
                    userId={creatorUserId}
                    onClose={() => setCreatorProfileOpen(false)}
                />
            )}

            <MistakeReviewModal
                open={showReview}
                paperId={paperId}
                onClose={() => setShowReview(false)}
                answeredIds={answeredIdList}
            />
        </>
    );
}