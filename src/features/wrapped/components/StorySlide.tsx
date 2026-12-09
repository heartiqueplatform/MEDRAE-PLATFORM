import { useEffect, useMemo, useRef, useState, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { WrappedPage } from '../hooks/useWrappedData';
import { AnimatedNumber } from './AnimatedNumber';
import { ImageReveal } from './ImageReveal';
import { MediaCarousel } from './cards/MediaCarousel';
import { RandomProfileCard } from './RandomProfileCard';
import { ScoreBreakdown } from './ScoreBreakdown';
import { ChevronRight } from 'lucide-react';

interface Props {
    page: WrappedPage & {
        carousel?: any[];
        community_carousel?: any[];
        community_note?: string;
        carousel_type?: string;
        route?: string;
    };
    accentClass: string;
    isActive?: boolean;
}

const ROUTE_MAP: Record<string, string> = {
    video: '/medtube',
    podcast: '/listen',
    flashcard: '/Medrae-quizzes',
    case: '/challenge',
    image: '/feed',
    school: '/dashboard/student',
};

const CTA_LABELS: Record<string, string> = {
    video: 'Explore MedTube',
    podcast: 'Explore Podcasts',
    flashcard: 'Explore Quizzes',
    case: 'Explore Challenges',
    image: 'Explore Feed',
    school: 'Explore Leaderboard',
};

/** Real tap: <10px move, <400ms */
const TAP_MAX_PX = 10;
const TAP_MAX_MS = 400;

const BigStat = memo(function BigStat({
    end,
    suffix,
}: {
    end: number;
    suffix: string;
}) {
    return (
        <h2 className="wrapped-big-stat">
            <AnimatedNumber end={end} />
            {suffix && <span className="wrapped-big-suffix"> {suffix}</span>}
        </h2>
    );
});

export function StorySlide({ page, accentClass, isActive = true }: Props) {
    const ref = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);
    const navigate = useNavigate();

    // Tap tracker for the CTA — separate from carousel's own tracker
    const ctaTapRef = useRef<{ x: number; y: number; t: number; id: number } | null>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setVisible(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.25 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const { isNumeric, numericValue, suffix } = useMemo(() => {
        const match = page.big_stat?.match(/^([\d,.]+)/);
        const ok = !!match && match[1].length > 0;
        return {
            isNumeric: ok,
            numericValue: ok ? parseFloat(match![1].replace(/,/g, '')) : 0,
            suffix: ok ? page.big_stat.replace(match![1], '').trim() : '',
        };
    }, [page.big_stat]);

    const hasPersonal = Array.isArray(page.carousel) && page.carousel.length > 0;
    const hasCommunity =
        Array.isArray(page.community_carousel) && page.community_carousel.length > 0;

    const showCommunity = !hasPersonal && hasCommunity;
    const isZero = page.big_stat === '0' || page.big_stat === '0%';

    const carouselType = page.carousel_type || 'image';
    const exploreRoute = page.route || ROUTE_MAP[carouselType] || '/feed';
    const exploreLabel = CTA_LABELS[carouselType] || 'Explore';

    const isFeaturedStudent = page.id === 'featured_student';

    const handleNavigate = (target: string) => {
        if (navigator.vibrate) navigator.vibrate(10);
        navigate(target);
    };

    // ---- CTA pointer handlers ----
    const onCtaDown = (e: React.PointerEvent) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        ctaTapRef.current = {
            x: e.clientX,
            y: e.clientY,
            t: performance.now(),
            id: e.pointerId,
        };
    };

    const onCtaUp = (e: React.PointerEvent) => {
        const start = ctaTapRef.current;
        ctaTapRef.current = null;
        if (!start || start.id !== e.pointerId) return;

        const dx = Math.abs(e.clientX - start.x);
        const dy = Math.abs(e.clientY - start.y);
        const dt = performance.now() - start.t;

        if (dx <= TAP_MAX_PX && dy <= TAP_MAX_PX && dt <= TAP_MAX_MS) {
            handleNavigate(exploreRoute);
        }
    };

    const onCtaCancel = () => {
        ctaTapRef.current = null;
    };

    const ctaText = page.fallback || exploreLabel;
    // The score slide has its own Download button — no Explore CTA needed
    const isScoreSlide = page.id === 'score_breakdown';
    const shouldShowCta = Boolean(page.route) && !isFeaturedStudent && !isScoreSlide;
    const canMountHeavy = visible && isActive;

    return (
        <section
            ref={ref}
            className={`wrapped-slide ${accentClass} ${visible ? 'is-visible' : ''} ${hasPersonal || hasCommunity ? 'has-carousel' : ''
                } ${showCommunity ? 'showing-community' : ''} ${isFeaturedStudent ? 'is-featured-slide' : ''}`}
        >
            <div className="wrapped-slide-inner">
                <p className="wrapped-dialogue">
                    {showCommunity ? 'Others on Medrae' : page.dialogue}
                </p>

                {isFeaturedStudent ? (
                    canMountHeavy && <RandomProfileCard />
                ) : (
                    <>
                        {!hasPersonal && !hasCommunity && page.image_url && (
                            <ImageReveal src={page.image_url} alt="" visible={visible} />
                        )}

                        {isZero && showCommunity ? (
                            <h2 className="wrapped-big-stat wrapped-big-stat-community">
                                Discover
                            </h2>
                        ) : isNumeric && visible ? (
                            <BigStat end={numericValue} suffix={suffix} />
                        ) : (
                            <h2 className="wrapped-big-stat">{page.big_stat}</h2>
                        )}

                        {page.supporting && !showCommunity && (
                            <p className="wrapped-supporting">{page.supporting}</p>
                        )}

                        {canMountHeavy && hasPersonal && (
                            <MediaCarousel
                                items={page.carousel!}
                                carouselType={carouselType as any}
                            />
                        )}

                        {canMountHeavy && (page as any).score_breakdown && (
                            <ScoreBreakdown
                                dimensions={(page as any).score_breakdown}
                                scoreTotal={(page as any).score_total}
                                scoreTier={(page as any).score_tier}
                                scoreConfidence={(page as any).score_confidence}
                                userName={(page as any).user_name}
                                userAvatar={(page as any).user_avatar}
                            />
                        )}

                        {canMountHeavy && showCommunity && (
                            <>
                                {page.community_note && (
                                    <p className="wrapped-community-note">
                                        {page.community_note}
                                    </p>
                                )}
                                <MediaCarousel
                                    items={page.community_carousel!}
                                    carouselType={carouselType as any}
                                />
                            </>
                        )}
                    </>
                )}

                {/* ONE CTA — pointer-based, no swipe-navigate */}
                {shouldShowCta && (
                    <div className="wrapped-cta-wrap">
                        <button
                            type="button"
                            className="wrapped-cta-btn"
                            onPointerDown={onCtaDown}
                            onPointerUp={onCtaUp}
                            onPointerCancel={onCtaCancel}
                            onClick={(e) => {
                                // Swallow the synthetic click — real taps handled by onPointerUp
                                e.stopPropagation();
                                e.preventDefault();
                            }}
                        >
                            {ctaText}
                            <ChevronRight
                                size={16}
                                strokeWidth={2.4}
                                className="wrapped-cta-arrow"
                            />
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
}