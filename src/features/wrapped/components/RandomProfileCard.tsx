import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';

interface Profile {
    user_id: string;
    name: string;
    avatar_url: string | null;
    institution: string | null;
    course: string | null;
    role: string;
}

const MAX_DECK = 8;
const SWIPE_THRESHOLD = 70;
const SWIPE_VELOCITY = 0.4; // px/ms — a fast flick counts even under threshold

export function RandomProfileCard() {
    const [profiles, setProfiles] = useState<Profile[]>([]);
    const [activeIndex, setActiveIndex] = useState(0);
    const [loading, setLoading] = useState(true);

    const startXRef = useRef<number | null>(null);
    const startTimeRef = useRef<number>(0);
    const [dragOffset, setDragOffset] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [exitDir, setExitDir] = useState<'left' | 'right' | null>(null);

    const prefersReducedMotion = usePrefersReducedMotion();

    // ---------- Load ----------
    useEffect(() => {
        let cancelled = false;

        (async () => {
            setLoading(true);
            try {
                const { data: { user } } = await supabase.auth.getUser();
                const currentUserId = user?.id;

                const { data, error } = await supabase
                    .from('profiles')
                    .select('user_id, name, avatar_url, institution, course, role')
                    .not('name', 'is', null)
                    .neq('name', '')
                    .limit(100);

                if (error || cancelled) {
                    if (!cancelled) setProfiles([]);
                    return;
                }

                const pool = (data || []).filter((p) => p.user_id !== currentUserId);
                const shuffled = fisherYates(pool).slice(0, MAX_DECK);

                if (!cancelled) setProfiles(shuffled);
            } catch (err) {
                console.error('[RandomProfileCard] load failed:', err);
                if (!cancelled) setProfiles([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
    }, []);

    // ---------- Navigation ----------
    const advance = useCallback(
        (dir: 'next' | 'prev') => {
            if (profiles.length <= 1) return;
            setExitDir(dir === 'next' ? 'left' : 'right');
            const delay = prefersReducedMotion ? 0 : 180;
            window.setTimeout(() => {
                setActiveIndex((i) => {
                    const n = profiles.length;
                    return dir === 'next' ? (i + 1) % n : (i - 1 + n) % n;
                });
                setDragOffset(0);
                setExitDir(null);
            }, delay);
        },
        [profiles.length, prefersReducedMotion]
    );

    // ---------- Pointer (mouse + touch + pen) ----------
    const onPointerDown = (e: React.PointerEvent) => {
        if (profiles.length <= 1) return;
        startXRef.current = e.clientX;
        startTimeRef.current = performance.now();
        setIsDragging(true);
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: React.PointerEvent) => {
        if (!isDragging || startXRef.current === null) return;
        setDragOffset(e.clientX - startXRef.current);
    };

    const onPointerUp = () => {
        if (!isDragging) return;
        setIsDragging(false);

        const dt = Math.max(1, performance.now() - startTimeRef.current);
        const velocity = dragOffset / dt;

        const passed = Math.abs(dragOffset) > SWIPE_THRESHOLD;
        const flicked = Math.abs(velocity) > SWIPE_VELOCITY;

        if (passed || flicked) {
            advance(dragOffset < 0 ? 'next' : 'prev');
        } else {
            setDragOffset(0);
        }
        startXRef.current = null;
    };

    // ---------- Keyboard a11y ----------
    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); advance('next'); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); advance('prev'); }
    };

    // ---------- Loading ----------
    if (loading) {
        return (
            <div className="wrapped-featured-wrap" aria-busy="true">
                <div className="wrapped-featured-deck-row">
                    <div className="wrapped-featured-nav-col" aria-hidden />
                    <div className="wrapped-featured-deck">
                        <div className="wrapped-featured-stack-card wrapped-featured-loading">
                            <div className="wrapped-featured-shimmer" />
                        </div>
                    </div>
                    <div className="wrapped-featured-nav-col" aria-hidden />
                </div>
            </div>
        );
    }

    if (profiles.length === 0) return null;

    const current = profiles[activeIndex];
    const initial = current.name.trim().charAt(0).toUpperCase() || '?';
    const stackDepth = Math.min(profiles.length, 3);

    const rotation = prefersReducedMotion ? 0 : dragOffset / 22;
    const exitX = exitDir === 'left' ? -600 : exitDir === 'right' ? 600 : 0;
    const canNavigate = profiles.length > 1;

    return (
        <section
            className="wrapped-featured-wrap"
            aria-roledescription="carousel"
            aria-label="Featured students"
        >
            <p className="wrapped-featured-intro">
                Others building their story on Medrae
            </p>

            {/* Row: prev button | deck | next button */}
            <div className="wrapped-featured-deck-row">
                <div className="wrapped-featured-nav-col">
                    <button
                        type="button"
                        className="wrapped-featured-nav-btn"
                        onClick={() => advance('prev')}
                        aria-label="Previous student"
                        disabled={!canNavigate}
                    >
                        <ChevronLeft size={20} strokeWidth={2.4} />
                    </button>
                </div>

                <div
                    className="wrapped-featured-deck"
                    role="group"
                    aria-live="polite"
                    aria-atomic="true"
                >
                    {Array.from({ length: stackDepth }).map((_, stackIdx) => {
                        const depth = stackDepth - 1 - stackIdx;

                        if (depth === 0) {
                            return (
                                <div
                                    key={`top-${activeIndex}`}
                                    className="wrapped-featured-stack-card wrapped-featured-top"
                                    style={{
                                        transform: exitDir
                                            ? `translateX(${exitX}px) rotate(${exitX / 20}deg)`
                                            : `translateX(${dragOffset}px) rotate(${rotation}deg)`,
                                        transition: isDragging
                                            ? 'none'
                                            : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease',
                                        cursor: isDragging ? 'grabbing' : 'grab',
                                        touchAction: 'pan-y',
                                        opacity: exitDir ? 0 : 1,
                                    }}
                                    tabIndex={0}
                                    role="button"
                                    aria-label={`${current.name}${current.course ? `, ${current.course}` : ''}, ${activeIndex + 1} of ${profiles.length}`}
                                    onPointerDown={onPointerDown}
                                    onPointerMove={onPointerMove}
                                    onPointerUp={onPointerUp}
                                    onPointerCancel={onPointerUp}
                                    onKeyDown={onKeyDown}
                                >
                                    <ProfileCardContent profile={current} initial={initial} />
                                </div>
                            );
                        }

                        return (
                            <div
                                key={`bg-${stackIdx}-${activeIndex}`}
                                className="wrapped-featured-stack-card wrapped-featured-bg"
                                style={{
                                    transform: `translateY(${depth * 10}px) scale(${1 - depth * 0.05})`,
                                    zIndex: 10 - depth,
                                    opacity: 1 - depth * 0.18,
                                }}
                                aria-hidden="true"
                            >
                                <div className="wrapped-featured-bg-inner" />
                            </div>
                        );
                    })}
                </div>

                <div className="wrapped-featured-nav-col">
                    <button
                        type="button"
                        className="wrapped-featured-nav-btn"
                        onClick={() => advance('next')}
                        aria-label="Next student"
                        disabled={!canNavigate}
                    >
                        <ChevronRight size={20} strokeWidth={2.4} />
                    </button>
                </div>
            </div>

            {/* Counter below the deck, centered */}
            <div className="wrapped-featured-counter-row">
                <span className="wrapped-featured-counter" aria-live="polite">
                    {activeIndex + 1} <span className="wrapped-featured-counter-sep">/</span> {profiles.length}
                </span>
            </div>
        </section>
    );
}

/* ---------- Content ---------- */
function ProfileCardContent({ profile, initial }: { profile: Profile; initial: string }) {
    return (
        <div className="wrapped-featured-card-inner">
            <div className="wrapped-featured-avatar-wrap">
                {profile.avatar_url ? (
                    <img
                        src={profile.avatar_url}
                        alt=""
                        className="wrapped-featured-avatar"
                        loading="lazy"
                        crossOrigin="anonymous"
                        draggable={false}
                    />
                ) : (
                    <div className="wrapped-featured-avatar-placeholder">{initial}</div>
                )}
            </div>

            <div className="wrapped-featured-identity">
                <span className="wrapped-featured-name">{profile.name}</span>
                {profile.course && (
                    <span className="wrapped-featured-course">{profile.course}</span>
                )}
                {profile.institution && (
                    <span className="wrapped-featured-institution">{profile.institution}</span>
                )}
            </div>

            <div className="wrapped-featured-footer">
                <span className="wrapped-featured-badge">Medrae</span>
                <span>Student</span>
            </div>
        </div>
    );
}

/* ---------- Helpers ---------- */
function fisherYates<T>(arr: T[]): T[] {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function usePrefersReducedMotion() {
    const [reduced, setReduced] = useState(false);
    useEffect(() => {
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        const update = () => setReduced(mq.matches);
        update();
        mq.addEventListener?.('change', update);
        return () => mq.removeEventListener?.('change', update);
    }, []);
    return reduced;
}