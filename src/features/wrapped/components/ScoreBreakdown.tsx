import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';

interface Dimension {
    id: string;
    label: string;
    weight: string;
    score: number;
    active: boolean;
    detail: string;
}

interface Props {
    dimensions: Dimension[];
    scoreTotal?: number;
    scoreTier?: string;
    scoreConfidence?: string;
    userName?: string;
    userAvatar?: string | null;
}

// Weight percentages — matches the RPC's scoring weights
const WEIGHT_NUM: Record<string, number> = {
    accuracy: 0.30,
    consistency: 0.25,
    coverage: 0.20,
    clinical: 0.15,
    mastery: 0.10,
};

const ARC_COLORS: Record<string, string> = {
    accuracy: '#7b6cff',
    consistency: '#50c8ff',
    coverage: '#ff7ba8',
    clinical: '#6ee7a8',
    mastery: '#ffe066',
};

const ARC_INACTIVE = 'rgba(255,255,255,0.08)';

export function ScoreBreakdown({
    dimensions,
    scoreTotal,
    scoreTier,
    scoreConfidence,
    userName,
    userAvatar,
}: Props) {
    const cardRef = useRef<HTMLDivElement>(null);
    const [downloading, setDownloading] = useState(false);

    const hasScore = scoreTotal !== undefined && scoreTotal !== null;

    const handleDownload = async () => {
        if (!cardRef.current) return;
        setDownloading(true);
        try {
            await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });

            const dataUrl = await toPng(cardRef.current, {
                pixelRatio: 2,
                cacheBust: true,
                backgroundColor: '#0e0e18',
            });

            const link = document.createElement('a');
            const safeName = (userName || 'medrae').replace(/\s+/g, '-').toLowerCase();
            link.download = `medrae-score-${safeName}.png`;
            link.href = dataUrl;
            link.click();
        } catch (err) {
            console.error('[ScoreBreakdown] download failed:', err);
            alert('Could not save the image. Try again.');
        } finally {
            setDownloading(false);
        }
    };

    // ---- Build donut arcs ----
    // Each dimension gets an arc proportional to its weight * active
    const totalActiveWeight = dimensions.reduce(
        (sum, d) => sum + (d.active ? WEIGHT_NUM[d.id] ?? 0 : 0),
        0
    );

    const arcs = dimensions.map((d) => {
        const weight = WEIGHT_NUM[d.id] ?? 0;
        const active = d.active && weight > 0;
        // normalized fraction of the ring this dimension occupies
        const fraction = active && totalActiveWeight > 0 ? weight / totalActiveWeight : 0;
        // arc "filled" percentage = score out of 100 scaled into the ring
        const fillPct = active ? Math.min(100, Math.max(0, d.score)) : 0;
        return { d, fraction, fillPct, color: ARC_COLORS[d.id] ?? '#7b6cff' };
    });

    // Donut geometry
    const SIZE = 160;
    const STROKE = 14;
    const R = (SIZE - STROKE) / 2;
    const CX = SIZE / 2;
    const CY = SIZE / 2;
    const CIRC = 2 * Math.PI * R;

    let cumulative = 0; // fraction already consumed on the ring

    return (
        <div className="wrapped-score-wrap">
            <div ref={cardRef} className="wrapped-score-card">
                {/* User identity — avatar + name, top right */}
                {(userAvatar || userName) && (
                    <div className="wrapped-score-identity">
                        {userName && (
                            <span className="wrapped-score-identity-name">{userName}</span>
                        )}
                        {userAvatar && (
                            <img
                                src={userAvatar}
                                alt=""
                                className="wrapped-score-identity-avatar"
                                crossOrigin="anonymous"
                            />
                        )}
                    </div>
                )}

                {/* Brand lockup */}
                <div className="wrapped-score-brand-centered">
                    <div className="wrapped-score-brand-icon">
                        <MedraeLogo />
                    </div>
                    <div className="wrapped-score-wordmark">
                        <span className="wrapped-score-word-medrae">MEDRAE</span>
                        <span className="wrapped-score-word-nursing">NURSING</span>
                    </div>
                    <h3 className="wrapped-score-inner-title">Your Medrae Score</h3>
                </div>

                {/* Donut + center score */}
                <div className="wrapped-score-donut-wrap">
                    <svg
                        width={SIZE}
                        height={SIZE}
                        viewBox={`0 0 ${SIZE} ${SIZE}`}
                        className="wrapped-score-donut"
                        role="img"
                        aria-label={
                            hasScore
                                ? `Medrae score ${scoreTotal} out of 100`
                                : 'Not enough data for score'
                        }
                    >
                        {/* Background ring */}
                        <circle
                            cx={CX}
                            cy={CY}
                            r={R}
                            fill="none"
                            stroke="rgba(255,255,255,0.06)"
                            strokeWidth={STROKE}
                        />
                        {/* Dimension arcs — rotated -90deg so first starts at top */}
                        <g transform={`rotate(-90 ${CX} ${CY})`}>
                            {arcs.map(({ d, fraction, fillPct, color }) => {
                                if (fraction === 0) {
                                    // inactive dimension → dull segment at its weight slot
                                    const weight = WEIGHT_NUM[d.id] ?? 0;
                                    const slotFrac =
                                        totalActiveWeight > 0
                                            ? 0 // if nothing active, ring is just background
                                            : 1 / dimensions.length;
                                    const dash = slotFrac * CIRC;
                                    const offset = cumulative * CIRC;
                                    cumulative += slotFrac;
                                    return (
                                        <circle
                                            key={d.id}
                                            cx={CX}
                                            cy={CY}
                                            r={R}
                                            fill="none"
                                            stroke={ARC_INACTIVE}
                                            strokeWidth={STROKE}
                                            strokeDasharray={`${dash} ${CIRC - dash}`}
                                            strokeDashoffset={-offset}
                                            strokeLinecap="butt"
                                        />
                                    );
                                }
                                // Arc length = its weight slot; fill = score inside that slot
                                const arcLen = fraction * CIRC;
                                const filledLen = (fillPct / 100) * arcLen;
                                const gapLen = arcLen - filledLen;
                                const offset = cumulative * CIRC;
                                cumulative += fraction;
                                return (
                                    <g key={d.id}>
                                        {/* Track for this dimension */}
                                        <circle
                                            cx={CX}
                                            cy={CY}
                                            r={R}
                                            fill="none"
                                            stroke="rgba(255,255,255,0.08)"
                                            strokeWidth={STROKE}
                                            strokeDasharray={`${arcLen} ${CIRC - arcLen}`}
                                            strokeDashoffset={-offset}
                                            strokeLinecap="butt"
                                        />
                                        {/* Filled portion */}
                                        {filledLen > 0 && (
                                            <circle
                                                cx={CX}
                                                cy={CY}
                                                r={R}
                                                fill="none"
                                                stroke={color}
                                                strokeWidth={STROKE}
                                                strokeDasharray={`${filledLen} ${CIRC - filledLen}`}
                                                strokeDashoffset={-offset}
                                                strokeLinecap="butt"
                                            />
                                        )}
                                    </g>
                                );
                            })}
                        </g>
                    </svg>

                    {/* Center label */}
                    <div className="wrapped-score-donut-center">
                        {hasScore ? (
                            <>
                                <span className="wrapped-score-donut-num">{scoreTotal}</span>
                                <span className="wrapped-score-donut-of">/ 100</span>
                                <span className="wrapped-score-donut-tier">{scoreTier}</span>
                            </>
                        ) : (
                            <span className="wrapped-score-donut-empty">No score yet</span>
                        )}
                    </div>
                </div>

                {scoreConfidence && (
                    <div className="wrapped-score-confidence-row">
                        {scoreConfidence} confidence
                    </div>
                )}

                {/* Compact legend — 2 columns, one line per dimension */}
                <div className="wrapped-score-legend">
                    {dimensions.map((d) => (
                        <div
                            key={d.id}
                            className={`wrapped-score-legend-item ${d.active ? '' : 'is-inactive'}`}
                        >
                            <span
                                className="wrapped-score-legend-dot"
                                style={{
                                    background: d.active
                                        ? ARC_COLORS[d.id] ?? '#7b6cff'
                                        : 'rgba(255,255,255,0.15)',
                                }}
                            />
                            <span className="wrapped-score-legend-label">{d.label}</span>
                            <span className="wrapped-score-legend-score">
                                {d.active ? d.score : '—'}
                            </span>
                        </div>
                    ))}
                </div>

                {/* Watermark */}
                <div className="wrapped-score-watermark">
                    <span>medrae.com</span>
                </div>
            </div>

            <div className="wrapped-score-actions">
                <button
                    type="button"
                    className="wrapped-cta-btn"
                    onClick={handleDownload}
                    disabled={downloading}
                >
                    {downloading ? 'Saving…' : 'Download'}
                    <span className="wrapped-cta-arrow">↓</span>
                </button>
            </div>
        </div>
    );
}

function MedraeLogo() {
    return (
        <svg
            viewBox="0 0 192 192"
            xmlns="http://www.w3.org/2000/svg"
            className="wrapped-score-logo"
            aria-label="Medrae"
        >
            <rect x="0" y="0" width="192" height="192" rx="35" fill="#FFFFFF" />
            <path
                d="M96 169 C91 165 31 116 20 91 C8 64 23 38 48 32 C67 27 84 35 96 50 C108 35 125 27 144 32 C169 38 184 64 172 91 C161 116 101 165 96 169 Z"
                fill="#FF1F1F"
            />
            <path d="M44 82 L96 63 L150 82 L96 101 Z" fill="#FFFFFF" />
            <path
                d="M62 88 V105 C62 111 77 119 96 122 C115 119 130 111 130 105 V88 L96 101 Z"
                fill="#FFFFFF"
            />
            <path
                d="M62 91 V105 C62 111 77 119 96 122 C115 119 130 111 130 105 V91"
                fill="none"
                stroke="#FF1F1F"
                strokeWidth="3"
                strokeLinecap="round"
            />
            <path d="M96 82 V101" stroke="#FF1F1F" strokeWidth="2.5" />
            <circle cx="94" cy="82" r="3.5" fill="#FF1F1F" />
            <path
                d="M94 82 C86 86 75 88 63 89"
                fill="none"
                stroke="#FF1F1F"
                strokeWidth="2"
            />
            <path
                d="M63 89 C61 94 61 98 61 103"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.5"
                strokeLinecap="round"
            />
            <circle cx="61" cy="105" r="4" fill="#FFFFFF" />
            <path d="M57 108 L65 108 L67 122 C63 124 59 124 55 122 Z" fill="#FFFFFF" />
        </svg>
    );
}