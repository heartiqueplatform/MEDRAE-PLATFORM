// src/pages/grouppay/[id].tsx

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthProvider';
import {
    GROUPPAY_CONFIG,
    type GroupDuration,
    getGroupPricePerMember,
    getIndividualPrice,
    getSavingsPerMember,
} from '@/types/grouppay';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';

import { Header } from './parts/Header';
import { HeroCard } from './parts/HeroCard';
import { ContactCard } from './parts/ContactCard';
import { ProgressCard } from './parts/ProgressCard';
import { PaymentStatusCard } from './parts/PaymentStatusCard';
import { InviteCard } from './parts/InviteCard';
import { ActionsCard } from './parts/ActionsCard';
import { MembersCard } from './parts/MembersCard';
import { PaymentDialog } from './parts/PaymentDialog';
import { CelebrationModal } from './parts/CelebrationModal';
import { LoadingSkeleton } from './parts/atoms';
import { useGroupDetail } from './parts/useGroupDetail';
import { grouppayService } from '@/services/grouppayService';
import { tap, playSuccessSound, fireConfetti } from './parts/helpers';

export default function GroupDetailsPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { user } = useAuth();

    const {
        group, loading, isMember, userRole, paymentStatus,
        loadGroup, refreshAll,
    } = useGroupDetail(id);

    const [showPaymentDialog, setShowPaymentDialog] = useState(false);
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showCelebrationModal, setShowCelebrationModal] = useState(false);
    const [joining, setJoining] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    const isCreator = user?.id === group?.created_by;
    const currentMemberCount = group?.current_members || 0;
    const maxMembers = group?.max_members || GROUPPAY_CONFIG.MAX_MEMBERS_LIMIT;

    const durationType: GroupDuration = group?.duration_type === '1-month' ? '1-month' : '2-months';
    const durationLabel = durationType === '1-month' ? '1 Month' : '2 Months';

    const pricePerMember =
        group?.price_per_member ??
        group?.contribution_per_member ??
        getGroupPricePerMember(durationType);
    const individualPrice = getIndividualPrice(durationType);
    const savingsPerMember = getSavingsPerMember(durationType);

    const totalAmount = useMemo(() => currentMemberCount * pricePerMember, [currentMemberCount, pricePerMember]);
    const totalSavings = useMemo(() => currentMemberCount * savingsPerMember, [currentMemberCount, savingsPerMember]);
    const isFull = useMemo(() => currentMemberCount >= maxMembers, [currentMemberCount, maxMembers]);
    const hasMinimumMembers = isFull; // alias — both are "group full"
    const progress = useMemo(() => (maxMembers > 0 ? (currentMemberCount / maxMembers) * 100 : 0), [currentMemberCount, maxMembers]);
    const membersNeeded = useMemo(() => Math.max(0, maxMembers - currentMemberCount), [currentMemberCount, maxMembers]);

    const handleBack = useCallback(() => {
        navigate('/grouppay', { replace: true });
    }, [navigate]);

    const handleJoin = useCallback(async () => {
        if (!user || !group) return;
        if (isFull) { toast.error('This group is full'); return; }
        setJoining(true);
        try {
            await grouppayService.addMemberToGroup(group.id, user.id);
            toast.success('Joined group successfully!');
            await loadGroup({ force: true });
        } catch (error: any) {
            toast.error(error.message || 'Failed to join group');
        } finally {
            if (mountedRef.current) setJoining(false);
        }
    }, [user, group, isFull, loadGroup]);

    const handleLeave = useCallback(async () => {
        if (!user || !group) return;
        setLeaving(true);
        try {
            await grouppayService.removeMemberFromGroup(group.id, user.id);
            toast.success('Left group successfully');
            await loadGroup({ force: true });
            setShowLeaveDialog(false);
        } catch (error: any) {
            toast.error(error.message || 'Failed to leave group');
        } finally {
            if (mountedRef.current) setLeaving(false);
        }
    }, [user, group, loadGroup]);

    const handleDelete = useCallback(async () => {
        if (!user || !group) return;
        setDeleting(true);
        try {
            await grouppayService.deleteGroup(group.id, user.id);
            toast.success('Group deleted successfully');
            navigate('/grouppay');
        } catch (error: any) {
            toast.error(error.message || 'Failed to delete group');
        } finally {
            if (mountedRef.current) setDeleting(false);
            setShowDeleteDialog(false);
        }
    }, [user, group, navigate]);

    const handlePaymentSuccess = useCallback(async () => {
        playSuccessSound();
        fireConfetti();
        setShowCelebrationModal(true);
        setShowPaymentDialog(false);
        await refreshAll();
        if (mountedRef.current) setShowCelebrationModal(true);
    }, [refreshAll]);

    const handlePaymentClose = useCallback(() => {
        setShowPaymentDialog(false);
    }, []);

    const handleRetryPayment = useCallback(async () => {
        if (!user || !group) return;
        try {
            await grouppayService.retryGroupPayment(group.id, user.id);
            toast.success('Payment retry initiated');
            await refreshAll();
        } catch (error: any) {
            toast.error(error.message || 'Failed to retry payment');
        }
    }, [user, group, refreshAll]);

    const headerSubtitle = loading
        ? 'Please wait'
        : group
            ? `${currentMemberCount}/${maxMembers} members · ${group.status === 'active' ? 'Active' : 'Open'}`
            : 'Not found';

    return (
        <div className="h-[100dvh] w-full flex flex-col bg-slate-50 dark:bg-[#0d1117] overflow-hidden">
            <Header
                loading={loading}
                groupName={group?.group_name}
                subtitle={headerSubtitle}
                onBack={handleBack}
            />

            <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain">
                <div className="w-full max-w-3xl mx-auto px-4 py-4 pb-24 safe-bottom space-y-3">
                    {loading && <LoadingSkeleton />}

                    {!loading && !group && (
                        <div className="text-center max-w-sm mx-auto py-14">
                            <div className="h-14 w-14 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center mx-auto mb-4">
                                <AlertCircle className="h-6 w-6 text-slate-400 dark:text-slate-500" />
                            </div>
                            <h2 className="text-base font-bold text-slate-900 dark:text-white">Group not found</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                                The group you're looking for doesn't exist or has been deleted.
                            </p>
                            <button
                                onClick={() => { tap(); navigate('/grouppay'); }}
                                className="mt-5 h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-bold active:scale-[0.97] transition-transform"
                                style={{ touchAction: 'manipulation' }}
                            >
                                Browse groups
                            </button>
                        </div>
                    )}

                    {!loading && group && (
                        <>
                            {showCelebrationModal && (
                                <CelebrationModal
                                    currentMemberCount={currentMemberCount}
                                    pricePerMember={pricePerMember}
                                    totalAmount={totalAmount}
                                    totalSavings={totalSavings}
                                    durationLabel={durationLabel}
                                    onClose={() => { setShowCelebrationModal(false); }}
                                    onBrowse={() => { setShowCelebrationModal(false); navigate('/grouppay'); }}
                                />
                            )}

                            <HeroCard
                                group={group}
                                isCreator={!!isCreator}
                                durationLabel={durationLabel}
                                savingsPerMember={savingsPerMember}
                            />

                            <ContactCard group={group} pricePerMember={pricePerMember} />

                            <ProgressCard
                                currentMemberCount={currentMemberCount}
                                maxMembers={maxMembers}
                                progress={progress}
                                hasMinimumMembers={hasMinimumMembers}
                                membersNeeded={membersNeeded}
                                pricePerMember={pricePerMember}
                                individualPrice={individualPrice}
                                totalAmount={totalAmount}
                                totalSavings={totalSavings}
                            />

                            {paymentStatus && (
                                <PaymentStatusCard
                                    status={paymentStatus}
                                    isCreator={!!isCreator}
                                    onRetry={handleRetryPayment}
                                />
                            )}

                            <InviteCard group={group} />

                            <ActionsCard
                                group={group}
                                isMember={isMember}
                                isCreator={!!isCreator}
                                isFull={isFull}
                                hasMinimumMembers={hasMinimumMembers}
                                membersNeeded={membersNeeded}
                                maxMembers={maxMembers}
                                currentMemberCount={currentMemberCount}
                                joining={joining}
                                leaving={leaving}
                                deleting={deleting}
                                onJoin={handleJoin}
                                onRequestLeave={() => setShowLeaveDialog(true)}
                                onRequestDelete={() => setShowDeleteDialog(true)}
                                onOpenPayment={() => setShowPaymentDialog(true)}
                                onMemberAdded={() => loadGroup({ force: true })}
                            />

                            <MembersCard
                                group={group}
                                currentUserId={user?.id}
                                currentMemberCount={currentMemberCount}
                                maxMembers={maxMembers}
                            />
                        </>
                    )}
                </div>
            </main>

            {group && (
                <>
                    <AlertDialog open={showLeaveDialog} onOpenChange={setShowLeaveDialog}>
                        <AlertDialogContent className="border-0 rounded-2xl bg-white dark:bg-[#161b22]">
                            <AlertDialogHeader>
                                <AlertDialogTitle>Leave group?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Leave "{group.group_name}"? You can rejoin if the group is still open.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel className="h-10 rounded-xl border-0 bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-sm font-bold">
                                    Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction
                                    onClick={handleLeave}
                                    className="h-10 rounded-xl border-0 bg-rose-600 text-white text-sm font-bold"
                                >
                                    Leave group
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>

                    <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                        <AlertDialogContent className="border-0 rounded-2xl bg-white dark:bg-[#161b22]">
                            <AlertDialogHeader>
                                <AlertDialogTitle>Delete group?</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Delete "{group.group_name}"? This cannot be undone.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel className="h-10 rounded-xl border-0 bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-sm font-bold">
                                    Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction
                                    onClick={handleDelete}
                                    className="h-10 rounded-xl border-0 bg-rose-600 text-white text-sm font-bold"
                                >
                                    {deleting ? 'Deleting…' : 'Delete group'}
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>

                    <PaymentDialog
                        open={showPaymentDialog}
                        onClose={handlePaymentClose}
                        group={group}
                        userId={user?.id || ''}
                        durationLabel={durationLabel}
                        currentMemberCount={currentMemberCount}
                        pricePerMember={pricePerMember}
                        individualPrice={individualPrice}
                        totalAmount={totalAmount}
                        totalSavings={totalSavings}
                        hasMinimumMembers={hasMinimumMembers}
                        onSuccess={handlePaymentSuccess}
                        onRefreshStatus={() => { /* noop — hook re-renders via status reload */ }}
                    />
                </>
            )}
        </div>
    );
}