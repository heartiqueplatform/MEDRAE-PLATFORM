// src/hooks/useGroupPay.ts

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/context/AuthProvider';
import { grouppayService } from '@/services/grouppayService';
import { StudyGroup } from '@/types/grouppay';
import { toast } from 'sonner';

/* ------------------------------------------------------------------ */
/*  Cache — module-level + persisted to localStorage                   */
/* ------------------------------------------------------------------ */

interface CacheEntry {
    rows: StudyGroup[];
    ts: number;
}

const CACHE_FRESH_MS = 2 * 60 * 1000;      // 2 minutes
const CACHE_HARD_STALE_MS = 15 * 60 * 1000; // 15 minutes
const CACHE_PREFIX = 'grouppay_v1_';

const memCache = new Map<string, CacheEntry>();

function cacheKey(search: string, school: string, course: string, sort: string): string {
    return `${CACHE_PREFIX}${search || '_'}_${school || '_'}_${course || '_'}_${sort || 'newest'}`;
}

function readCache(key: string): CacheEntry | null {
    const mem = memCache.get(key);
    if (mem) {
        if (Date.now() - mem.ts > CACHE_HARD_STALE_MS) {
            memCache.delete(key);
        } else {
            return mem;
        }
    }
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CacheEntry;
        if (!parsed || typeof parsed.ts !== 'number' || !Array.isArray(parsed.rows)) return null;
        if (Date.now() - parsed.ts > CACHE_HARD_STALE_MS) {
            localStorage.removeItem(key);
            return null;
        }
        memCache.set(key, parsed);
        return parsed;
    } catch { return null; }
}

function writeCache(key: string, rows: StudyGroup[]): void {
    const entry: CacheEntry = { rows, ts: Date.now() };
    memCache.set(key, entry);
    try { localStorage.setItem(key, JSON.stringify(entry)); } catch { }
}

function isFresh(e: CacheEntry | null): boolean {
    return !!e && Date.now() - e.ts < CACHE_FRESH_MS;
}

/* ------------------------------------------------------------------ */
/*  In-flight dedupe                                                   */
/* ------------------------------------------------------------------ */

const inflight = new Map<string, Promise<StudyGroup[]>>();

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

export function useGroupPay() {
    const { user } = useAuth();
    const [groups, setGroups] = useState<StudyGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({
        search: '',
        school: '',
        course: '',
        sort: 'newest',
    });

    const mountedRef = useRef(true);
    const reqIdRef = useRef(0);   // monotonic — used to discard stale responses

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    /* ── Load with cache-first ── */
    const loadGroups = useCallback(async () => {
        const key = cacheKey(filters.search, filters.school, filters.course, filters.sort);
        const cached = readCache(key);
        const myReqId = ++reqIdRef.current;

        if (cached) {
            setGroups(cached.rows);
            setLoading(false);
        } else {
            setLoading(true);
        }

        if (isFresh(cached)) return; // no network needed

        // In-flight dedupe — one request per cache key at a time
        let promise = inflight.get(key);
        if (!promise) {
            promise = grouppayService.getGroups({
                search: filters.search,
                school: filters.school,
                course: filters.course,
                sort: filters.sort,
            }).finally(() => inflight.delete(key));
            inflight.set(key, promise);
        }

        try {
            const data = await promise;
            if (!mountedRef.current) return;
            if (myReqId !== reqIdRef.current) return; // superseded by newer request
            setGroups(data);
            writeCache(key, data);
        } catch (error) {
            console.error('Error loading groups:', error);
            if (mountedRef.current && myReqId === reqIdRef.current) {
                toast.error('Failed to load groups');
            }
            // Per rule: keep cached data on failure — do NOT clear groups.
        } finally {
            if (mountedRef.current && myReqId === reqIdRef.current) setLoading(false);
        }
    }, [filters.search, filters.school, filters.course, filters.sort]);

    /* ── Debounced re-load on filter change (single effect — no double fetch) ── */
    useEffect(() => {
        const timer = setTimeout(() => { loadGroups(); }, 300);
        return () => clearTimeout(timer);
    }, [loadGroups]);

    /* ── Mutations — optimistic, no extra loadGroups round-trip on success ── */

    const createGroup = async (groupData: {
        name: string;
        school: string;
        max_members: number;
        description?: string;
        contribution_per_member?: number;
    }) => {
        if (!user) {
            toast.error('Please log in to create a group');
            return null;
        }
        try {
            const newGroup = await grouppayService.createGroup(groupData, user.id);
            toast.success('Group created successfully!');
            // Optimistic prepend — no extra network round-trip
            if (newGroup) {
                setGroups(prev => {
                    const next = [newGroup, ...prev];
                    const key = cacheKey(filters.search, filters.school, filters.course, filters.sort);
                    writeCache(key, next);
                    return next;
                });
            }
            return newGroup;
        } catch (error: any) {
            console.error('Error creating group:', error);
            toast.error(error.message || 'Failed to create group');
            return null;
        }
    };

    const joinGroup = async (groupId: string) => {
        if (!user) {
            toast.error('Please log in to join a group');
            return false;
        }
        try {
            await grouppayService.addMemberToGroup(groupId, user.id);
            toast.success('Joined group successfully!');
            // Optimistic update — bump current_members locally, add self to members
            setGroups(prev => {
                const next = prev.map(g => g.id === groupId ? {
                    ...g,
                    current_members: (g.current_members ?? 0) + 1,
                    members: [
                        ...(g.members || []),
                        { user_id: user.id, role: 'member' } as any,
                    ],
                } : g);
                const key = cacheKey(filters.search, filters.school, filters.course, filters.sort);
                writeCache(key, next);
                return next;
            });
            return true;
        } catch (error: any) {
            console.error('Error joining group:', error);
            toast.error(error.message || 'Failed to join group');
            return false;
        }
    };

    const joinGroupByCode = async (groupCode: string) => {
        if (!user) {
            toast.error('Please log in to join a group');
            return false;
        }
        try {
            const group = await grouppayService.getGroupByCode(groupCode);
            if (!group) {
                toast.error('Group not found');
                return false;
            }
            await grouppayService.addMemberToGroup(group.id, user.id);
            toast.success('Joined group successfully!');
            setGroups(prev => {
                const next = prev.map(g => g.id === group.id ? {
                    ...g,
                    current_members: (g.current_members ?? 0) + 1,
                    members: [
                        ...(g.members || []),
                        { user_id: user.id, role: 'member' } as any,
                    ],
                } : g);
                const key = cacheKey(filters.search, filters.school, filters.course, filters.sort);
                writeCache(key, next);
                return next;
            });
            return true;
        } catch (error: any) {
            console.error('Error joining group by code:', error);
            toast.error(error.message || 'Failed to join group');
            return false;
        }
    };

    const leaveGroup = async (groupId: string) => {
        if (!user) { toast.error('Please log in'); return false; }
        try {
            await grouppayService.removeMemberFromGroup(groupId, user.id);
            toast.success('Left group successfully');
            setGroups(prev => {
                const next = prev.map(g => g.id === groupId ? {
                    ...g,
                    current_members: Math.max(0, (g.current_members ?? 1) - 1),
                    members: (g.members || []).filter((m: any) => m.user_id !== user.id),
                } : g);
                const key = cacheKey(filters.search, filters.school, filters.course, filters.sort);
                writeCache(key, next);
                return next;
            });
            return true;
        } catch (error: any) {
            console.error('Error leaving group:', error);
            toast.error(error.message || 'Failed to leave group');
            return false;
        }
    };

    const deleteGroup = async (groupId: string) => {
        if (!user) { toast.error('Please log in'); return false; }
        try {
            await grouppayService.deleteGroup(groupId, user.id);
            toast.success('Group deleted successfully');
            setGroups(prev => {
                const next = prev.filter(g => g.id !== groupId);
                const key = cacheKey(filters.search, filters.school, filters.course, filters.sort);
                writeCache(key, next);
                return next;
            });
            return true;
        } catch (error: any) {
            console.error('Error deleting group:', error);
            toast.error(error.message || 'Failed to delete group');
            return false;
        }
    };

    const updateFilters = useCallback((newFilters: Partial<typeof filters>) => {
        setFilters(prev => ({ ...prev, ...newFilters }));
    }, []);

    /* Manual refresh that bypasses TTL (for pull-to-refresh, retries) */
    const refreshGroups = useCallback(async () => {
        const key = cacheKey(filters.search, filters.school, filters.course, filters.sort);
        try { localStorage.removeItem(key); } catch { }
        memCache.delete(key);
        return loadGroups();
    }, [filters.search, filters.school, filters.course, filters.sort, loadGroups]);

    return {
        groups,
        loading,
        filters,
        createGroup,
        joinGroup,
        joinGroupByCode,
        leaveGroup,
        deleteGroup,
        updateFilters,
        refreshGroups,
    };
}