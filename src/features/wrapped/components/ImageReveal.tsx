import { useState } from 'react';

interface Props {
    src: string;
    alt?: string;
    visible: boolean;
}

export function ImageReveal({ src, alt = '', visible }: Props) {
    const [loaded, setLoaded] = useState(false);

    return (
        <div
            className={`wrapped-image-wrap ${visible ? 'is-visible' : ''} ${loaded ? 'is-loaded' : ''
                }`}
        >
            <img
                src={src}
                alt={alt}
                loading="lazy"
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
            />
        </div>
    );
}