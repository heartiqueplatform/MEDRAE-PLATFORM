import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from "@/lib/supabaseClient";

export type WrappedPeriod = 'weekly' | 'monthly' | 'yearly' | 'lifetime';

export interface WrappedPage {
    id: string;
    dialogue: string;
    big_stat: string;
    supporting?: string;
    image_url?: string | null;
    fallback?: string;
    carousel?: any[];
    community_carousel?: any[];
    community_note?: string;
    carousel_type?: 'image' | 'video' | 'podcast' | 'flashcard' | 'case' | 'school';
    route?: string;
}

export interface WrappedSection {
    id: string;
    title: string;
    pages: WrappedPage[];
}

export interface WrappedProfile {
    name: string;
    avatar_url: string | null;
    institution: string | null;
    course: string | null;
    role: string;
    joined_date: string | null;
    contributor_tier: string | null;
}

export interface WrappedPayload {
    profile: WrappedProfile;
    period: { start: string; end: string };
    sections: WrappedSection[];
}

function getPeriodRange(period: WrappedPeriod): { start: string; end: string } {
    const end = new Date();
    const start = new Date();

    switch (period) {
        case 'weekly':
            start.setDate(end.getDate() - 7);
            break;
        case 'monthly':
            start.setMonth(end.getMonth() - 1);
            break;
        case 'yearly':
            start.setFullYear(end.getFullYear() - 1);
            break;
        case 'lifetime':
            start.setFullYear(2000, 0, 1);
            break;
    }

    return { start: start.toISOString(), end: end.toISOString() };
}

export function useWrappedData(period: WrappedPeriod = 'yearly') {
    const [data, setData] = useState<WrappedPayload | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Per-period cache — survives across tab switches
    const cacheRef = useRef<Map<WrappedPeriod, WrappedPayload>>(new Map());

    const load = useCallback(async (force = false) => {
        // Cache hit → return instantly, no flash of loading
        if (!force) {
            const cached = cacheRef.current.get(period);
            if (cached) {
                setData(cached);
                setLoading(false);
                setError(null);
                return;
            }
        }

        setLoading(true);
        setError(null);

        try {
            const {
                data: { user },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError || !user) {
                throw new Error('You must be signed in to view your Wrapped.');
            }

            const { start, end } = getPeriodRange(period);

            const { data: rpcData, error: rpcError } = await supabase.rpc(
                'wrapped_get_data',
                {
                    p_user_id: user.id,
                    p_period_start: start,
                    p_period_end: end,
                }
            );

            if (rpcError) throw rpcError;
            if (!rpcData) throw new Error('No data returned from Wrapped.');

            const payload = rpcData as WrappedPayload;
            cacheRef.current.set(period, payload);

            // Keep previous reference if the payload is structurally identical,
            // so downstream components (StorySlide, carousels) skip re-rendering.
            setData((prev) => {
                if (prev && JSON.stringify(prev) === JSON.stringify(payload)) {
                    return prev;
                }
                return payload;
            });
        } catch (e: any) {
            console.error('[Wrapped] load error:', e);
            setError(e?.message ?? 'Something went wrong loading your Wrapped.');
        } finally {
            setLoading(false);
        }
    }, [period]);

    useEffect(() => {
        load();
    }, [load]);

    return { data, loading, error, reload: () => load(true) };
}
