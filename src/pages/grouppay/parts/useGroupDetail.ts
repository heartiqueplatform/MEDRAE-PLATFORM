// src/pages/grouppay/parts/useGroupDetail.ts

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { grouppayService } from '@/services/grouppayService';
import type { StudyGroup, GroupPaymentStatus } from '@/types/grouppay';
import { toast } from 'sonner';

/* ------------------------------------------------------------------ */
/*  Cache — per-group, localStorage + memory, TTL                     */
/* ------------------------------------------------------------------ */

interface GroupCache {
    group: StudyGroup;
    isMember: boolean;
    userRole: 'leader' | 'member' | null;
    ts: number;
}

const CACHE_FRESH_MS = 2 * 60 * 1000;         // 2 minutes
const CACHE_HARD_STALE_MS = 15 * 60 * 1000;    // 15 minutes
const CACHE_PREFIX = 'grouppay_detail_v1_';

const memCache = new Map<string, GroupCache>();

function cacheKey(groupId: string, userId: string | null): string {
    return `${CACHE_PREFIX}${groupId}_${userId || 'anon'}`;
}

function readCache(key: string): GroupCache | null {
    const mem = memCache.get(key);
    if (mem) {
        if (Date.now() - mem.ts > CACHE_HARD_STALE_MS) memCache.delete(key);
        else return mem;
    }
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as GroupCache;
        if (!parsed || typeof parsed.ts !== 'number' || !parsed.group) return null;
        if (Date.now() - parsed.ts > CACHE_HARD_STALE_MS) {
            localStorage.removeItem(key);
            return null;
        }
        memCache.set(key, parsed);
        return parsed;
    } catch { return null; }
}

function writeCache(key: string, entry: GroupCache): void {
    memCache.set(key, entry);
    try { localStorage.setItem(key, JSON.stringify(entry)); } catch { }
}

function isFresh(c: GroupCache | null): boolean {
    return !!c && Date.now() - c.ts < CACHE_FRESH_MS;
}

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

export function useGroupDetail(groupId: string | undefined) {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [group, setGroup] = useState<StudyGroup | null>(null);
    const [loading, setLoading] = useState(true);
    const [isMember, setIsMember] = useState(false);
    const [userRole, setUserRole] = useState<'leader' | 'member' | null>(null);
    const [paymentStatus, setPaymentStatus] = useState<GroupPaymentStatus | null>(null);

    const mountedRef = useRef(true);
    const reqIdRef = useRef(0);
    const statusReqIdRef = useRef(0);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    const deriveMembership = useCallback((g: StudyGroup, uid: string | null): {
        isMember: boolean;
        role: 'leader' | 'member' | null;
    } => {
        if (!uid) return { isMember: false, role: null };
        const member = g.members?.find((m) => m.user_id === uid);
        return { isMember: !!member, role: (member?.role as 'leader' | 'member') ?? null };
    }, []);

    const loadGroup = useCallback(async (opts?: { force?: boolean }) => {
        if (!groupId) { setLoading(false); return; }
        const key = cacheKey(groupId, userId);
        const cached = readCache(key);
        const myReqId = ++reqIdRef.current;

        if (cached) {
            setGroup(cached.group);
            setIsMember(cached.isMember);
            setUserRole(cached.userRole);
            setLoading(false);
        } else {
            setLoading(true);
        }

        if (!opts?.force && isFresh(cached)) return;

        try {
            const data = await grouppayService.getGroupById(groupId);
            if (!mountedRef.current || myReqId !== reqIdRef.current) return;

            if (data) {
                const { isMember: im, role } = deriveMembership(data, userId);
                setGroup(data);
                setIsMember(im);
                setUserRole(role);
                writeCache(key, { group: data, isMember: im, userRole: role, ts: Date.now() });
            } else if (!cached) {
                setGroup(null);
            }
        } catch (error) {
            console.error('[GroupDetail] load failed:', error);
            if (!cached && mountedRef.current && myReqId === reqIdRef.current) {
                toast.error('Failed to load group details');
            }
        } finally {
            if (mountedRef.current && myReqId === reqIdRef.current) setLoading(false);
        }
    }, [groupId, userId, deriveMembership]);

    const loadPaymentStatus = useCallback(async () => {
        if (!groupId) return;
        const myReqId = ++statusReqIdRef.current;
        try {
            const status = await grouppayService.getGroupPaymentStatus(groupId);
            if (!mountedRef.current || myReqId !== statusReqIdRef.current) return;
            setPaymentStatus(status);
        } catch (error) {
            console.warn('[GroupDetail] payment status failed:', error);
        }
    }, [groupId]);

    /* ── Mount / id / user change → load group. Only fetch payment status
         if the group is beyond "open" OR the user is the leader. ── */
    useEffect(() => {
        if (!groupId) return;
        loadGroup();
    }, [groupId, userId, loadGroup]);

    useEffect(() => {
        if (!group) return;
        const shouldLoadStatus =
            userRole === 'leader' ||
            group.status === 'active' ||
            group.status === 'payment_pending';
        if (shouldLoadStatus) loadPaymentStatus();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [group?.id, group?.status, userRole]);

    const refreshAll = useCallback(async () => {
        await Promise.all([loadGroup({ force: true }), loadPaymentStatus()]);
    }, [loadGroup, loadPaymentStatus]);

    return {
        group,
        loading,
        isMember,
        userRole,
        paymentStatus,
        loadGroup,
        loadPaymentStatus,
        refreshAll,
    };
}