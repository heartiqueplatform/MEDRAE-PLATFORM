import { BookIcon, StarIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

interface Props {
    items: any[];
    carouselType: 'image' | 'video' | 'podcast' | 'flashcard' | 'case' | 'school' | 'quiz' | 'lm_paper';
}

/**
 * Route map — where each card type navigates to when tapped.
 * These match the routes already registered in your App.tsx / sidebar.
 */
const ROUTE_MAP: Record<string, string> = {
    video: '/medtube',
    podcast: '/listen',
    flashcard: '/Medrae-quizzes',
    case: '/challenge',
    image: '/feed',
    school: '/dashboard/student',
    quiz: '/Medrae-quizzes',
    lm_paper: '/last-minute',
};

/** How many cards to keep mounted on either side of the visible window. */
const WINDOW_PAD = 1;

/** A real tap: short duration + small movement. Anything else = a swipe. */
const TAP_MAX_MS = 400;
const TAP_MAX_PX = 10;

export function MediaCarousel({ items, carouselType }: Props) {
    const railRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(0);
    const [range, setRange] = useState<[number, number]>([0, Math.min(items.length - 1, 2)]);
    const navigate = useNavigate();

    // ---- Loaded / failed image tracking (avoids re-attempt flashes) ----
    const loadedRef = useRef<WeakSet<Element>>(new WeakSet());

    // ---- Visible-window calculation (RAF-throttled) ----
    useEffect(() => {
        const rail = railRef.current;
        if (!rail) return;

        const recompute = () => {
            const kids = Array.from(rail.children) as HTMLElement[];
            if (kids.length === 0) return;

            const viewLeft = rail.scrollLeft;
            const viewRight = viewLeft + rail.clientWidth;
            const pad = rail.clientWidth; // 1 viewport worth of padding on each side

            let first = kids.length - 1;
            let last = 0;
            kids.forEach((el, i) => {
                const left = el.offsetLeft;
                const right = left + el.offsetWidth;
                if (right > viewLeft - pad) first = Math.min(first, i);
                if (left < viewRight + pad) last = Math.max(last, i);
            });

            // Find the card whose center is closest to the viewport center
            const center = viewLeft + rail.clientWidth / 2;
            let closest = 0;
            let minDist = Infinity;
            kids.forEach((el, i) => {
                const c = el.offsetLeft + el.offsetWidth / 2;
                const d = Math.abs(c - center);
                if (d < minDist) { minDist = d; closest = i; }
            });

            setActive(closest);
            setRange([
                Math.max(0, first - WINDOW_PAD),
                Math.min(kids.length - 1, last + WINDOW_PAD),
            ]);
        };

        let raf = 0;
        const onScroll = () => {
            if (raf) return;
            raf = requestAnimationFrame(() => {
                raf = 0;
                recompute();
            });
        };

        rail.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll);
        // initial
        recompute();

        return () => {
            rail.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
            if (raf) cancelAnimationFrame(raf);
        };
    }, [items.length]);

    // ---- Tap handling — distinguishes tap from swipe ----
    const tapRef = useRef<{ x: number; y: number; t: number; id: number } | null>(null);

    const handleCardClick = useCallback(
        (item: any) => {
            if (navigator.vibrate) navigator.vibrate(10);

            if (carouselType === 'video' && item.url) {
                window.open(item.url, '_blank', 'noopener,noreferrer');
                return;
            }

            const target = item.route || ROUTE_MAP[carouselType] || '/feed';
            navigate(target);
        },
        [carouselType, navigate]
    );

    const onPointerDown = (e: React.PointerEvent) => {
        // Ignore right-click / multi-touch
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        tapRef.current = {
            x: e.clientX,
            y: e.clientY,
            t: performance.now(),
            id: e.pointerId,
        };
    };

    const onPointerUp = (e: React.PointerEvent, item: any) => {
        const start = tapRef.current;
        tapRef.current = null;
        if (!start || start.id !== e.pointerId) return;

        const dx = Math.abs(e.clientX - start.x);
        const dy = Math.abs(e.clientY - start.y);
        const dt = performance.now() - start.t;

        if (dx <= TAP_MAX_PX && dy <= TAP_MAX_PX && dt <= TAP_MAX_MS) {
            handleCardClick(item);
        }
    };

    const onPointerCancel = () => {
        tapRef.current = null;
    };

    const onKeyDown = (e: React.KeyboardEvent, item: any) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleCardClick(item);
        }
    };

    // ---- Nothing to render ----
    if (!items || items.length === 0) return null;

    return (
        <div className="wrapped-carousel-wrap">
            <div
                ref={railRef}
                className="wrapped-carousel-rail"
                style={{ touchAction: 'pan-x' }}
            >
                {items.map((item, idx) => {
                    const mounted = idx >= range[0] && idx <= range[1];
                    const key =
                        item.id ?? item.card_id ?? item.institution ?? `idx-${idx}`;

                    return (
                        <div
                            key={key}
                            className="wrapped-carousel-slide"
                            role="button"
                            tabIndex={mounted ? 0 : -1}
                            aria-hidden={!mounted}
                            aria-label={item.title || item.name || undefined}
                            onPointerDown={mounted ? onPointerDown : undefined}
                            onPointerUp={mounted ? (e) => onPointerUp(e, item) : undefined}
                            onPointerCancel={mounted ? onPointerCancel : undefined}
                            onKeyDown={mounted ? (e) => onKeyDown(e, item) : undefined}
                            onClick={(e) => {
                                // Swallow the browser's synthetic click that fires after a swipe.
                                // Real taps are handled by onPointerUp above.
                                e.stopPropagation();
                                e.preventDefault();
                            }}
                            style={{ cursor: mounted ? 'pointer' : 'default' }}
                        >
                            {mounted ? (
                                <>
                                    {carouselType === 'video' && <VideoCard item={item} />}
                                    {carouselType === 'podcast' && <PodcastCard item={item} />}
                                    {carouselType === 'flashcard' && <FlashcardTile item={item} index={idx} />}
                                    {carouselType === 'case' && <CaseCard item={item} />}
                                    {carouselType === 'image' && <ImageCard item={item} />}
                                    {carouselType === 'school' && <SchoolCard item={item} />}
                                    {carouselType === 'quiz' && <QuizCard item={item} />}
                                    {carouselType === 'lm_paper' && <LmPaperCard item={item} />}
                                </>
                            ) : (
                                <div className="wrapped-carousel-skeleton" aria-hidden="true" />
                            )}
                        </div>
                    );
                })}
            </div>

            {items.length > 1 && (
                <div className="wrapped-carousel-dots" aria-hidden>
                    {items.map((_, i) => (
                        <span
                            key={i}
                            className={`wrapped-carousel-dot ${i === active ? 'active' : ''}`}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

/* ---------- Clean SVG icons (no emojis) ---------- */

function PlayIcon({ className = '' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
            <path d="M8 5v14l11-7z" />
        </svg>
    );
}

function MicIcon({ className = '' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
            <rect x="9" y="2" width="6" height="12" rx="3" />
            <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
        </svg>
    );
}

function CardIcon({ className = '' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
    );
}

function ImageIcon({ className = '' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
        </svg>
    );
}

function HeartIcon({ className = '' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
    );
}

function QuizIcon({
    className = '',
    style,
}: {
    className?: string;
    style?: React.CSSProperties;
}) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
            style={style}
            aria-hidden
        >
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
            <circle cx="12" cy="12" r="10" />
        </svg>
    );
}

/* ---------- Card renderers ---------- */

function VideoCard({ item }: { item: any }) {
    const thumb = item.thumbnail_url || item.embed_url;
    return (
        <div className="wrapped-card wrapped-card-video">
            <div className="wrapped-card-thumb">
                {thumb ? (
                    <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width={320}
                        height={180}
                    />
                ) : (
                    <div className="wrapped-card-thumb-placeholder">
                        <PlayIcon className="w-8 h-8" />
                    </div>
                )}
                <div className="wrapped-card-play">
                    <PlayIcon className="w-8 h-8" />
                </div>
                {item.duration && (
                    <span className="wrapped-card-duration">{item.duration}</span>
                )}
            </div>
            <div className="wrapped-card-body">
                <p className="wrapped-card-title">{item.title}</p>
                {item.category && (
                    <span className="wrapped-card-tag">{item.category}</span>
                )}
            </div>
        </div>
    );
}

function PodcastCard({ item }: { item: any }) {
    return (
        <div className="wrapped-card wrapped-card-podcast">
            <div className="wrapped-card-artwork">
                {item.artwork_url ? (
                    <img
                        src={item.artwork_url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width={240}
                        height={240}
                    />
                ) : (
                    <div className="wrapped-card-thumb-placeholder">
                        <MicIcon className="w-8 h-8" />
                    </div>
                )}
            </div>
            <div className="wrapped-card-body">
                <p className="wrapped-card-title">{item.title}</p>
                {item.author && (
                    <span className="wrapped-card-subtitle">{item.author}</span>
                )}
            </div>
        </div>
    );
}

function FlashcardTile({ item, index }: { item: any; index: number }) {
    return (
        <div className="wrapped-card wrapped-card-flashcard">
            <div className="wrapped-card-flashcard-inner">
                <span className="wrapped-card-flashcard-num">{index + 1}</span>
                <CardIcon className="w-10 h-10 wrapped-card-flashcard-icon" />
                <p className="wrapped-card-flashcard-label">Card reviewed</p>
            </div>
        </div>
    );
}

function CaseCard({ item }: { item: any }) {
    const tagsArray: string[] = (() => {
        const t = item?.tags;
        if (!t) return [];
        if (Array.isArray(t)) return t;
        if (typeof t === 'string') {
            return t.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
        }
        return [];
    })();

    return (
        <div className="wrapped-card wrapped-card-case">
            <div className="wrapped-card-body">
                {item.difficulty && (
                    <span className={`wrapped-card-difficulty difficulty-${item.difficulty}`}>
                        {item.difficulty}
                    </span>
                )}
                <p className="wrapped-card-title">{item.title}</p>
                {item.scenario && (
                    <p className="wrapped-card-scenario">
                        {item.scenario.length > 120
                            ? item.scenario.slice(0, 120) + '…'
                            : item.scenario}
                    </p>
                )}
                {tagsArray.length > 0 && (
                    <div className="wrapped-card-tags">
                        {tagsArray.slice(0, 3).map((t) => (
                            <span key={t} className="wrapped-card-tag">{t}</span>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

function ImageCard({ item }: { item: any }) {
    return (
        <div className="wrapped-card wrapped-card-image">
            {item.image_url ? (
                <div className="wrapped-card-image-thumb">
                    <img
                        src={item.image_url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width={240}
                        height={240}
                    />
                </div>
            ) : (
                <div className="wrapped-card-thumb-placeholder">
                    <ImageIcon className="w-8 h-8" />
                </div>
            )}
            <div className="wrapped-card-body">
                {item.title && <p className="wrapped-card-title">{item.title}</p>}
                {item.content && (
                    <p className="wrapped-card-scenario">
                        {item.content.length > 100
                            ? item.content.slice(0, 100) + '…'
                            : item.content}
                    </p>
                )}
                {item.caption && !item.content && (
                    <p className="wrapped-card-scenario">{item.caption}</p>
                )}
                {typeof item.likes === 'number' && item.likes > 0 && (
                    <span className="wrapped-card-stat">
                        <HeartIcon className="w-3 h-3 inline-block mr-1 align-text-bottom" />
                        {item.likes}
                    </span>
                )}
            </div>
        </div>
    );
}

function SchoolCard({ item }: { item: any }) {
    return (
        <div className="wrapped-card wrapped-card-school">
            <div className="wrapped-card-body">
                <div className="wrapped-card-difficulty difficulty-hard">
                    #{item.rank}
                </div>
                <p className="wrapped-card-title">
                    {item.label || item.institution}
                </p>
                <p className="wrapped-card-scenario">
                    {item.members} students
                </p>
            </div>
        </div>
    );
}

/* ---------- Smart Quiz Card ---------- */

function QuizCard({ item }: { item: any }) {
    const ACCENT_MAP: Record<string, {
        bg: string;
        border: string;
        glow: string;
        badge: string;
        text: string;
    }> = {
        blue: {
            bg: 'rgba(80, 140, 255, 0.14)',
            border: 'rgba(80, 140, 255, 0.35)',
            glow: 'rgba(80, 140, 255, 0.5)',
            badge: 'rgba(80, 140, 255, 0.22)',
            text: '#7ba8ff',
        },
        green: {
            bg: 'rgba(80, 200, 120, 0.14)',
            border: 'rgba(80, 200, 120, 0.35)',
            glow: 'rgba(80, 200, 120, 0.5)',
            badge: 'rgba(80, 200, 120, 0.22)',
            text: '#6ee7a8',
        },
        purple: {
            bg: 'rgba(180, 120, 255, 0.14)',
            border: 'rgba(180, 120, 255, 0.35)',
            glow: 'rgba(180, 120, 255, 0.5)',
            badge: 'rgba(180, 120, 255, 0.22)',
            text: '#c8a8ff',
        },
        red: {
            bg: 'rgba(255, 80, 120, 0.14)',
            border: 'rgba(255, 80, 120, 0.35)',
            glow: 'rgba(255, 80, 120, 0.5)',
            badge: 'rgba(255, 80, 120, 0.22)',
            text: '#f8719c',
        },
        amber: {
            bg: 'rgba(255, 180, 80, 0.14)',
            border: 'rgba(255, 180, 80, 0.35)',
            glow: 'rgba(255, 180, 80, 0.5)',
            badge: 'rgba(255, 180, 80, 0.22)',
            text: '#fbbf6e',
        },
        teal: {
            bg: 'rgba(80, 200, 200, 0.14)',
            border: 'rgba(80, 200, 200, 0.35)',
            glow: 'rgba(80, 200, 200, 0.5)',
            badge: 'rgba(80, 200, 200, 0.22)',
            text: '#7dd3d3',
        },
    };

    const accent = ACCENT_MAP[item.accent_color || 'blue'] || ACCENT_MAP.blue;
    const hasImage = !!item.image_url;

    return (
        <div
            className="wrapped-card wrapped-card-quiz"
            style={{
                background: accent.bg,
                borderColor: accent.border,
                boxShadow: `0 4px 20px -8px ${accent.glow}`,
            }}
        >
            <div className="wrapped-card-quiz-thumb">
                {hasImage ? (
                    <img
                        src={item.image_url}
                        alt={item.image_alt || item.title || ''}
                        loading="lazy"
                        decoding="async"
                        width={320}
                        height={180}
                    />
                ) : (
                    <div
                        className="wrapped-card-quiz-thumb-fallback"
                        style={{
                            background: `linear-gradient(135deg, ${accent.badge}, rgba(10, 10, 20, 0.6))`,
                        }}
                    >
                        <QuizIcon
                            className="w-10 h-10"
                            style={{ color: accent.text, opacity: 0.6 }}
                        />
                    </div>
                )}

                {item.course && (
                    <span
                        className="wrapped-card-quiz-course-badge"
                        style={{
                            background: accent.badge,
                            color: accent.text,
                        }}
                    >
                        {item.course}
                    </span>
                )}

                {item.question_count > 0 && (
                    <span className="wrapped-card-quiz-qcount-badge">
                        {item.question_count} Q
                    </span>
                )}
            </div>

            <div className="wrapped-card-body">
                <p className="wrapped-card-title">{item.title}</p>

                {item.description && (
                    <p className="wrapped-card-scenario">
                        {item.description.length > 90
                            ? item.description.slice(0, 90) + '…'
                            : item.description}
                    </p>
                )}

                <div className="wrapped-card-quiz-footer">
                    {item.topic && (
                        <span
                            className="wrapped-card-quiz-topic"
                            style={{ color: accent.text }}
                        >
                            {item.topic}
                        </span>
                    )}
                    {item.unit && (
                        <span className="wrapped-card-quiz-unit">
                            {item.unit}
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}

function LmPaperCard({ item }: { item: any }) {
    const hasCover = !!item.cover_image_url;
    const hasBestScore = item.user_best_pct !== null && item.user_best_pct !== undefined;
    const ratingNum = Number(item.rating_avg) || 0;

    return (
        <div className="wrapped-card wrapped-card-lm">
            <div className="wrapped-card-lm-cover">
                {hasCover ? (
                    <img
                        src={item.cover_image_url}
                        alt={item.title || ''}
                        loading="lazy"
                        decoding="async"
                        width={320}
                        height={200}
                    />
                ) : (
                    <div className="wrapped-card-lm-cover-fallback">
                        <BookIcon className="w-10 h-10" />
                    </div>
                )}

                {item.exam_board && (
                    <span className="wrapped-card-lm-board-badge">
                        {item.exam_board}
                    </span>
                )}

                {item.urgency_label && (
                    <span className="wrapped-card-lm-urgency-badge">
                        {item.urgency_label}
                    </span>
                )}

                {item.question_count > 0 && (
                    <span className="wrapped-card-lm-qcount-badge">
                        {item.question_count} Q
                    </span>
                )}
            </div>

            <div className="wrapped-card-body">
                <p className="wrapped-card-title">{item.title}</p>

                {item.tagline && (
                    <p className="wrapped-card-lm-tagline">{item.tagline}</p>
                )}

                <div className="wrapped-card-lm-stats">
                    {ratingNum > 0 && (
                        <span className="wrapped-card-lm-rating">
                            <StarIcon className="w-3 h-3" />
                            {ratingNum.toFixed(1)}
                            {item.rating_count > 0 && (
                                <span className="wrapped-card-lm-rating-count">
                                    ({item.rating_count})
                                </span>
                            )}
                        </span>
                    )}

                    {hasBestScore && (
                        <span className="wrapped-card-lm-best">
                            Best: {item.user_best_pct}%
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}