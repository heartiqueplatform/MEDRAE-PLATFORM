import { useState, useRef, useEffect } from 'react';
import { useWrappedData, WrappedPeriod } from './hooks/useWrappedData';
import { useConnectivity } from '@/context/ConnectivityContext';
import OfflineLottie from '@/components/OfflineLottie';
import { WrappedScroll } from './WrappedScroll';
import './wrapped.css';
import { ShareCard } from './components/ShareCard';
import {
    ChevronDown,
    ChevronLeft,
    Volume2,
    VolumeX,
} from 'lucide-react';
import {
    preloadWrappedMusic,
    waitForWrappedMusicReady,
    playWrappedMusic,
    stopWrappedMusic,
    toggleWrappedMusicMute,
    isWrappedMusicMuted,
    handleWrappedMusicVisibility,
    disposeWrappedMusic,
} from './utils/wrappedAudio';

const PERIODS: { key: WrappedPeriod; label: string }[] = [
    { key: 'weekly', label: 'This week' },
    { key: 'monthly', label: 'This month' },
    { key: 'yearly', label: 'This year' },
    { key: 'lifetime', label: 'All time' },
];

const TAP_MAX_PX = 10;
const TAP_MAX_MS = 400;

export default function WrappedPage() {
    const [period, setPeriod] = useState<WrappedPeriod>('yearly');
    const { data, loading: dataLoading, error, reload } = useWrappedData(period);

    // ✅ Smart offline awareness
    const { isOnline } = useConnectivity();

    // Audio readiness — gates the spinner so music is decoded before page shows
    const [audioReady, setAudioReady] = useState(false);

    const tapRef = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
    const musicStartedRef = useRef(false);
    const [musicMuted, setMusicMuted] = useState<boolean>(() =>
        isWrappedMusicMuted()
    );

    // Spinner stays until BOTH data and audio are ready
    const loading = dataLoading || !audioReady;

    // ---- 1. Kick off audio preload immediately on mount ----
    useEffect(() => {
        let cancelled = false;

        (async () => {
            preloadWrappedMusic();
            try {
                await waitForWrappedMusicReady();
            } catch {
                /* silent — will retry on first play */
            }
            if (!cancelled) setAudioReady(true);
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    // ---- 2. Start playback on first user gesture ----
    useEffect(() => {
        if (loading) return;

        const start = () => {
            if (musicStartedRef.current) return;
            musicStartedRef.current = true;
            playWrappedMusic();
            setMusicMuted(isWrappedMusicMuted());
        };

        const root = document.querySelector('.wrapped-root');
        if (!root) return;

        root.addEventListener('click', start, { once: true });
        root.addEventListener('touchstart', start, { once: true, passive: true });
        root.addEventListener('keydown', start, { once: true });

        return () => {
            root.removeEventListener('click', start);
            root.removeEventListener('touchstart', start);
            root.removeEventListener('keydown', start);
        };
    }, [loading]);

    // ---- 3. Pause on tab hide + teardown on unmount ----
    useEffect(() => {
        document.addEventListener(
            'visibilitychange',
            handleWrappedMusicVisibility
        );
        return () => {
            document.removeEventListener(
                'visibilitychange',
                handleWrappedMusicVisibility
            );
            stopWrappedMusic();
            window.setTimeout(disposeWrappedMusic, 1000);
        };
    }, []);

    const handleMuteToggle = (e: React.MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
        setMusicMuted(toggleWrappedMusicMute());
    };

    // ---- Tap detection ----
    const onTapDown = (e: React.PointerEvent) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        tapRef.current = {
            x: e.clientX,
            y: e.clientY,
            t: performance.now(),
            id: e.pointerId,
        };
    };

    const isRealTap = (e: React.PointerEvent): boolean => {
        const s = tapRef.current;
        tapRef.current = null;
        if (!s || s.id !== e.pointerId) return false;
        const dx = Math.abs(e.clientX - s.x);
        const dy = Math.abs(e.clientY - s.y);
        const dt = performance.now() - s.t;
        return dx <= TAP_MAX_PX && dy <= TAP_MAX_PX && dt <= TAP_MAX_MS;
    };

    const handleBack = () => {
        if (window.history.length > 1) {
            window.history.back();
        } else {
            window.location.assign('/');
        }
    };

    const handleAdvance = () => {
        const scroller = document.querySelector(
            '.wrapped-scroll'
        ) as HTMLElement | null;
        if (!scroller) return;
        const vh = scroller.clientHeight;
        scroller.scrollBy({ top: vh, behavior: 'smooth' });
    };

    // ---- Loading ----
    if (loading) {
        return (
            <div
                className="wrapped-root wrapped-centered"
                style={{ isolation: 'isolate' }}
            >
                <div className="wrapped-galaxy-bg" aria-hidden />
                <div className="wrapped-loader">
                    <div className="wrapped-loader-ring" />
                    <p>
                        {dataLoading
                            ? 'Preparing your Medrae story…'
                            : 'Loading music…'}
                    </p>
                </div>
            </div>
        );
    }

    // ---- Offline (smart fallback, only when we have NOTHING to show) ----
    if (!isOnline && !data) {
        return (
            <div
                className="wrapped-root wrapped-centered"
                style={{ isolation: 'isolate' }}
            >
                <div className="wrapped-galaxy-bg" aria-hidden />

                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        padding: '0 24px',
                        maxWidth: 420,
                        margin: '0 auto',
                    }}
                >
                    <div style={{ width: 180, height: 180, flexShrink: 0 }}>
                        <OfflineLottie />
                    </div>

                    <h2
                        style={{
                            marginTop: 16,
                            fontSize: 22,
                            fontWeight: 800,
                            color: '#fff',
                            letterSpacing: '-0.02em',
                        }}
                    >
                        You&apos;re offline
                    </h2>

                    <p
                        style={{
                            marginTop: 8,
                            fontSize: 14,
                            lineHeight: 1.5,
                            color: 'rgba(255,255,255,0.65)',
                        }}
                    >
                        Your Wrapped needs an internet connection to load.
                        Please reconnect and try again.
                    </p>

                    <button
                        onClick={reload}
                        className="wrapped-btn"
                        style={{ marginTop: 20 }}
                    >
                        Retry when online
                    </button>
                </div>
            </div>
        );
    }

    // ---- Error (genuine server / permission error, user IS online) ----
    if (error) {
        return (
            <div
                className="wrapped-root wrapped-centered"
                style={{ isolation: 'isolate' }}
            >
                <div className="wrapped-galaxy-bg" aria-hidden />
                <div className="wrapped-error">
                    <h2>Couldn&apos;t load your Wrapped</h2>
                    <p>{error}</p>
                    <button onClick={reload} className="wrapped-btn">
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    // ---- Empty ----
    if (!data) {
        return (
            <div
                className="wrapped-root wrapped-centered"
                style={{ isolation: 'isolate' }}
            >
                <div className="wrapped-galaxy-bg" aria-hidden />
                <div className="wrapped-empty">
                    <h2>No Wrapped data yet</h2>
                    <p>Come back after you&apos;ve explored Medrae a bit.</p>
                </div>
            </div>
        );
    }

    // ---- Soft offline pill — keep Wrapped visible if it's already loaded ----
    const showOfflinePill = !isOnline && !!data;

    // ---- Main ----
    return (
        <div className="wrapped-root" style={{ isolation: 'isolate' }}>
            <div className="wrapped-galaxy-bg" aria-hidden />

            {showOfflinePill && (
                <div
                    style={{
                        position: 'fixed',
                        top: 12,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 50,
                        background: 'rgba(239,68,68,0.15)',
                        border: '1px solid rgba(239,68,68,0.35)',
                        color: '#fecaca',
                        fontSize: 11,
                        fontWeight: 700,
                        padding: '6px 12px',
                        borderRadius: 999,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        pointerEvents: 'none',
                    }}
                >
                    Offline · showing cached
                </div>
            )}

            {/* Floating period switcher */}
            <div className="wrapped-period-bar-wrap">
                <div className="wrapped-period-bar-row">
                    <button
                        type="button"
                        className="wrapped-back-btn"
                        onPointerDown={onTapDown}
                        onPointerUp={(e) => {
                            if (isRealTap(e)) handleBack();
                        }}
                        onPointerCancel={() => {
                            tapRef.current = null;
                        }}
                        onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                        }}
                        aria-label="Go back"
                        title="Go back"
                    >
                        <ChevronLeft size={18} strokeWidth={2.2} />
                    </button>

                    <div
                        className="wrapped-period-bar"
                        role="tablist"
                        aria-label="Choose period"
                    >
                        {PERIODS.map((p) => (
                            <button
                                key={p.key}
                                role="tab"
                                aria-selected={period === p.key}
                                className={`wrapped-period-btn ${period === p.key ? 'active' : ''
                                    }`}
                                onPointerDown={onTapDown}
                                onPointerUp={(e) => {
                                    if (isRealTap(e)) setPeriod(p.key);
                                }}
                                onPointerCancel={() => {
                                    tapRef.current = null;
                                }}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                }}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Floating hint — bottom-left, tappable chevron */}
            <button
                type="button"
                className="wrapped-swipe-hint"
                onPointerDown={onTapDown}
                onPointerUp={(e) => {
                    if (isRealTap(e)) handleAdvance();
                }}
                onPointerCancel={() => {
                    tapRef.current = null;
                }}
                onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                }}
                aria-label="Next slide"
            >
                <ChevronDown size={20} strokeWidth={2.2} />
                <span>Next</span>
            </button>

            {/* Floating mute toggle — bottom-right */}
            <button
                type="button"
                className="wrapped-mute-btn"
                onClick={handleMuteToggle}
                onPointerDown={(e) => e.stopPropagation()}
                aria-label={musicMuted ? 'Unmute music' : 'Mute music'}
                title={musicMuted ? 'Unmute music' : 'Mute music'}
            >
                {musicMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>

            {/* Main content */}
            <div className="wrapped-content-column">
                <WrappedScroll data={data} />

                <div className="wrapped-footer-actions">
                    <button
                        className="wrapped-btn wrapped-btn-primary"
                        onClick={() =>
                            window.scrollTo({ top: 0, behavior: 'smooth' })
                        }
                    >
                        Replay from top
                    </button>
                </div>

                <ShareCard data={data} />
            </div>
        </div>
    );
}