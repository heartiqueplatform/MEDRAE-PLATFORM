import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { ChevronDown } from 'lucide-react';
import { WrappedPayload } from '../hooks/useWrappedData';

interface Props {
    data: WrappedPayload;
}

type ShareTone = 'proud' | 'humble' | 'playful' | 'challenge';

const TONE_LABELS: Record<ShareTone, string> = {
    proud: 'Proud',
    humble: 'Humble',
    playful: 'Playful',
    challenge: 'Challenge',
};

function buildShareMessage(
    data: WrappedPayload,
    tone: ShareTone
): { headline: string; body: string; hashtags: string[] } {
    const name = data.profile.name.split(' ')[0];

    // ✅ Null-safe — sections/pages can contain null entries for periods with no activity
    const findStat = (pageId: string) => {
        const sections = (data.sections ?? []).filter(
            (s): s is NonNullable<typeof s> => s != null
        );
        for (const s of sections) {
            const pages = (s.pages ?? []).filter(
                (p): p is NonNullable<typeof p> => p != null
            );
            const p = pages.find((pg) => pg.id === pageId);
            if (p) return p.big_stat;
        }
        return '0';
    };

    const questions = findStat('questions');
    const accuracy = findStat('accuracy');
    const streak = findStat('current_streak');
    const rank = findStat('school_rank');
    const institution = data.profile.institution || 'my school';

    const qNum = parseInt(questions) || 0;
    const accNum = parseFloat(accuracy) || 0;
    const streakNum = parseInt(streak) || 0;

    let headline = '';
    let body = '';

    if (tone === 'proud') {
        if (qNum >= 500) {
            headline = `${qNum.toLocaleString()} questions. Zero shortcuts.`;
            body = `${name} put in the work this year on Medrae. ${accNum > 0 ? `${accNum}% accuracy. ` : ''}${streakNum > 0 ? `${streakNum}-day streak. ` : ''}Still climbing.`;
        } else if (qNum >= 100) {
            headline = `Every question counts.`;
            body = `${qNum} questions down. ${accNum > 0 ? `${accNum}% accuracy. ` : ''}Progress you cannot fake. On Medrae, this is how nurses level up.`;
        } else {
            headline = `The journey begins.`;
            body = `Every great nurse started somewhere. Day one is greater than someday. My Medrae story is being written.`;
        }
    }

    if (tone === 'humble') {
        headline = `Not where I want to be yet. But closer.`;
        body = `${qNum} questions, ${accNum > 0 ? `${accNum}% accuracy, ` : ''}and a lot of lessons. Grateful for the grind.`;
    }

    if (tone === 'playful') {
        headline = `Medrae Wrapped said what it said.`;
        body = `${qNum} questions later, and ${streakNum > 0 ? `a ${streakNum}-day streak I am not letting go of.` : `a whole lot of nursing knowledge.`} Who else checked their Wrapped?`;
    }

    if (tone === 'challenge') {
        if (rank && rank !== '0' && rank !== 'Top schools') {
            headline = `Ranked #${rank} at ${institution}.`;
            body = `${qNum} questions. ${accNum > 0 ? `${accNum}% accuracy. ` : ''}Who is coming for this spot next term?`;
        } else {
            headline = `${qNum} questions on Medrae. Beat that.`;
            body = `${streakNum > 0 ? `${streakNum}-day streak going strong. ` : ''}If you are a nursing student and not on Medrae yet, what are you waiting for?`;
        }
    }

    const hashtags = ['#MedraeWrapped', '#NursingStudent', '#NCKPrep'];
    if (institution && institution !== 'my school') {
        hashtags.push('#' + institution.replace(/\s+/g, ''));
    }

    return { headline, body, hashtags };
}

export function ShareCard({ data }: Props) {
    const [tone, setTone] = useState<ShareTone>('proud');
    const [copied, setCopied] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const cardRef = useRef<HTMLDivElement>(null);

    const { headline, body, hashtags } = buildShareMessage(data, tone);
    const fullText = `${headline}\n\n${body}\n\n${hashtags.join(' ')}`;

    // ✅ Null-safe render list — same guard as findStat
    const statPages = (data.sections ?? [])
        .filter((s): s is NonNullable<typeof s> => s != null)
        .flatMap((s) =>
            (s.pages ?? []).filter(
                (p): p is NonNullable<typeof p> => p != null
            )
        )
        .filter((p) =>
            ['questions', 'accuracy', 'current_streak', 'school_rank'].includes(
                p.id
            )
        )
        .slice(0, 3);

    // ---- COPY TEXT ----
    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(fullText);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = fullText;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    // ---- DOWNLOAD PNG ----
    const handleDownloadPng = async () => {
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
            const safeName = (data.profile.name || 'medrae')
                .replace(/\s+/g, '-')
                .toLowerCase();
            link.download = `medrae-wrapped-${tone}-${safeName}.png`;
            link.href = dataUrl;
            link.click();
        } catch (err) {
            console.error('[ShareCard] PNG export failed:', err);
            alert('Could not save the image. Try again, or use Copy text instead.');
        } finally {
            setDownloading(false);
        }
    };

    // ---- NATIVE SHARE ----
    const handleNativeShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: 'My Medrae Wrapped',
                    text: fullText,
                    url: window.location.origin + '/wrapped',
                });
            } catch {
                /* user cancelled */
            }
        } else {
            handleCopy();
        }
    };

    // ---- WHATSAPP ----
    const handleWhatsApp = () => {
        const url = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
        window.open(url, '_blank', 'noopener');
    };

    return (
        <div className="wrapped-share-card-wrap">
            {/* Tone selector */}
            <div className="wrapped-share-tone-bar" role="tablist">
                {(Object.keys(TONE_LABELS) as ShareTone[]).map((t) => (
                    <button
                        key={t}
                        role="tab"
                        aria-selected={tone === t}
                        className={`wrapped-share-tone-btn ${tone === t ? 'active' : ''}`}
                        onClick={() => setTone(t)}
                    >
                        {TONE_LABELS[t]}
                    </button>
                ))}
            </div>

            {/* The card */}
            <div ref={cardRef} className={`wrapped-share-card tone-${tone}`}>
                <div className="wrapped-share-card-brand">
                    <span className="wrapped-share-dot" /> MEDRAE WRAPPED
                </div>

                <h2 className="wrapped-share-headline">{headline}</h2>
                <p className="wrapped-share-body">{body}</p>

                {statPages.length > 0 && (
                    <div className="wrapped-share-stats">
                        {statPages.map((p) => (
                            <div key={p.id} className="wrapped-share-stat">
                                <span className="wrapped-share-stat-value">
                                    {p.big_stat}
                                </span>
                                <span className="wrapped-share-stat-label">
                                    {p.id.replace(/_/g, ' ')}
                                </span>
                            </div>
                        ))}
                    </div>
                )}

                <div className="wrapped-share-hashtags">
                    {hashtags.map((h) => (
                        <span key={h} className="wrapped-share-hashtag">
                            {h}
                        </span>
                    ))}
                </div>

                <div className="wrapped-share-watermark">medrae.com</div>
            </div>

            {/* Actions */}
            <div className="wrapped-share-actions">
                <button
                    className="wrapped-btn wrapped-btn-primary"
                    onClick={handleDownloadPng}
                    disabled={downloading}
                >
                    {downloading ? (
                        'Saving…'
                    ) : (
                        <>
                            Download card
                            <ChevronDown
                                size={14}
                                strokeWidth={2.4}
                                style={{ marginLeft: 4, verticalAlign: 'middle' }}
                            />
                        </>
                    )}
                </button>
                <button className="wrapped-btn" onClick={handleNativeShare}>
                    Share
                </button>
                <button className="wrapped-btn" onClick={handleCopy}>
                    {copied ? 'Copied' : 'Copy text'}
                </button>
                <button className="wrapped-btn" onClick={handleWhatsApp}>
                    WhatsApp
                </button>
            </div>

            <p className="wrapped-share-hint">
                Every word is built from your real Medrae activity. No fake flexing.
            </p>
        </div>
    );
}