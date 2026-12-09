import { useEffect, useMemo, useRef, useState } from 'react';
import { WrappedPayload, WrappedSection, WrappedPage } from './hooks/useWrappedData';
import { StorySlide } from './components/StorySlide';

interface Props {
    data: WrappedPayload;
}

interface FlatSlide {
    page: WrappedPage;
    sectionId: string;
}

export function WrappedScroll({ data }: Props) {
    const [activeIndex, setActiveIndex] = useState(0);
    const slideRefs = useRef<(HTMLDivElement | null)[]>([]);

    const slides: FlatSlide[] = useMemo(() => {
        const sections = (data.sections ?? []).filter(
            (s): s is WrappedSection => s != null
        );
        return sections.flatMap((section) =>
            (section.pages ?? [])
                .filter((p): p is WrappedPage => p != null)
                .map((page) => ({ page, sectionId: section.id }))
        );
    }, [data.sections]);

    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
                        const idx = slideRefs.current.findIndex(
                            (el) => el === entry.target
                        );
                        if (idx >= 0) setActiveIndex(idx);
                    }
                });
            },
            { threshold: [0.5, 0.75] }
        );

        slideRefs.current.forEach((el) => {
            if (el) observer.observe(el);
        });

        return () => observer.disconnect();
    }, [slides.length]);

    return (
        <div className="wrapped-scroll">
            <nav className="wrapped-progress" aria-label="Wrapped slides">
                {slides.map((slide, idx) => (
                    <button
                        key={`${slide.sectionId}-${slide.page.id}`}
                        type="button"
                        className={`wrapped-progress-dot ${idx === activeIndex ? 'active' : ''}`}
                        aria-label={slide.page.id}
                        onClick={() => {
                            slideRefs.current[idx]?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                            });
                        }}
                    />
                ))}
            </nav>

            {slides.map((slide, idx) => (
                <div
                    key={`${slide.sectionId}-${slide.page.id}`}
                    ref={(el) => {
                        slideRefs.current[idx] = el;
                    }}
                >
                    <StorySlide
                        page={slide.page}
                        accentClass={`accent-${slide.sectionId}`}
                        isActive={idx === activeIndex}
                    />
                </div>
            ))}
        </div>
    );
}