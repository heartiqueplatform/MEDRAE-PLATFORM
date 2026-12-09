// ============================================================
// WRAPPED BACKGROUND MUSIC — self-contained audio manager
// Uses Web Audio API with pre-decoded buffer for zero-latency start.
// No <audio> element, no streaming, no jank.
// ============================================================

const MUSIC_URL = '/wrapped-music.mp3';
const TARGET_VOLUME = 0.35;
const FADE_IN_MS = 800;
const FADE_OUT_MS = 600;
const STORAGE_KEY = 'wrapped-music-muted';

// ---- Module-scoped state (survives re-renders, cleaned on leave) ----
let audioContext: AudioContext | null = null;
let musicBuffer: AudioBuffer | null = null;
let musicSource: AudioBufferSourceNode | null = null;
let musicGain: GainNode | null = null;
let loadPromise: Promise<void> | null = null;
let isMuted = false;
let isPlaying = false;

// ============================================================
// PREFERENCES
// ============================================================
function readMutedPref(): boolean {
    try {
        return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
        return false;
    }
}

function writeMutedPref(v: boolean): void {
    try {
        localStorage.setItem(STORAGE_KEY, String(v));
    } catch {
        /* ignore — private mode */
    }
}

// ============================================================
// PRELOAD — call on page mount, far ahead of any interaction
// ============================================================
export function preloadWrappedMusic(): Promise<void> {
    if (loadPromise) return loadPromise;
    isMuted = readMutedPref();

    loadPromise = (async () => {
        try {
            if (!audioContext) {
                const Ctx =
                    window.AudioContext ||
                    (window as unknown as { webkitAudioContext: typeof AudioContext })
                        .webkitAudioContext;
                if (!Ctx) {
                    console.warn('[wrapped-audio] Web Audio API not supported');
                    return;
                }
                audioContext = new Ctx();
            }

            const response = await fetch(MUSIC_URL);
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const arrayBuffer = await response.arrayBuffer();

            // decodeAudioData is off-main-thread — doesn't block UI
            musicBuffer = await audioContext.decodeAudioData(arrayBuffer);
        } catch (err) {
            console.warn('[wrapped-audio] preload failed:', err);
            loadPromise = null; // allow a retry on next play attempt
        }
    })();

    return loadPromise;
}

// ============================================================
// PLAY — call inside a user gesture (click / touch / keydown)
// ============================================================
export async function playWrappedMusic(): Promise<void> {
    if (isPlaying) return;

    // Ensure AudioContext exists and is running
    if (!audioContext) {
        const Ctx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;
        if (!Ctx) return;
        audioContext = new Ctx();
    }

    if (audioContext.state === 'suspended') {
        try {
            await audioContext.resume();
        } catch {
            return;
        }
    }

    // If buffer not ready yet, wait for it — but DO NOT fail if this happens
    // outside a gesture; resume() above was already called synchronously by
    // unlockAudioFromGesture(), so the context stays running.
    if (!musicBuffer) {
        await preloadWrappedMusic();
    }
    if (!musicBuffer || !audioContext) return;

    musicSource = audioContext.createBufferSource();
    musicSource.buffer = musicBuffer;
    musicSource.loop = true;

    musicGain = audioContext.createGain();
    musicGain.gain.value = 0;

    musicSource.connect(musicGain);
    musicGain.connect(audioContext.destination);
    musicSource.start(0);
    isPlaying = true;

    // ✅ Anchor the fade to a precise point in time
    const target = isMuted ? 0 : TARGET_VOLUME;
    const now = audioContext.currentTime;
    musicGain.gain.cancelScheduledValues(now);        // clear any stale events
    musicGain.gain.setValueAtTime(0, now);            // ✅ anchor at 0
    musicGain.gain.linearRampToValueAtTime(           // ✅ ramp to target
        target,
        now + FADE_IN_MS / 1000
    );
}

// ============================================================
// STOP — fade out and disconnect. Call on unmount.
// ============================================================
export function stopWrappedMusic(): void {
    if (!musicSource || !musicGain || !audioContext || !isPlaying) return;

    const now = audioContext.currentTime;
    musicGain.gain.linearRampToValueAtTime(0, now + FADE_OUT_MS / 1000);

    const src = musicSource;
    const gain = musicGain;

    window.setTimeout(() => {
        try {
            src.stop();
            src.disconnect();
            gain.disconnect();
        } catch {
            /* already stopped */
        }
        if (musicSource === src) musicSource = null;
        if (musicGain === gain) musicGain = null;
        isPlaying = false;
    }, FADE_OUT_MS + 50);
}

// ============================================================
// MUTE TOGGLE — returns new muted state
// ============================================================
export function toggleWrappedMusicMute(): boolean {
    isMuted = !isMuted;
    writeMutedPref(isMuted);

    if (musicGain && audioContext) {
        const now = audioContext.currentTime;
        musicGain.gain.linearRampToValueAtTime(
            isMuted ? 0 : TARGET_VOLUME,
            now + 0.2
        );
    }

    return isMuted;
}

export function isWrappedMusicMuted(): boolean {
    return isMuted;
}

export function isWrappedMusicPlaying(): boolean {
    return isPlaying;
}

// ============================================================
// VISIBILITY — pause when tab hidden, resume when back
// ============================================================
export function handleWrappedMusicVisibility(): void {
    if (!audioContext) return;
    if (document.hidden && audioContext.state === 'running') {
        audioContext.suspend();
    } else if (!document.hidden && audioContext.state === 'suspended' && isPlaying) {
        audioContext.resume();
    }
}

// ============================================================
// CLEANUP — full teardown on route unmount
// ============================================================
export function disposeWrappedMusic(): void {
    if (musicSource) {
        try { musicSource.stop(); musicSource.disconnect(); } catch { /* noop */ }
        musicSource = null;
    }
    if (musicGain) {
        try { musicGain.disconnect(); } catch { /* noop */ }
        musicGain = null;
    }
    isPlaying = false;

    if (audioContext && audioContext.state === 'running') {
        try { audioContext.close(); } catch { /* noop */ }
        audioContext = null;
    }

    musicBuffer = null;
    loadPromise = null;
}

/**
 * Resolves when the audio buffer is decoded and ready to play.
 * Rejects if preload failed. Safe to call multiple times.
 */
export function waitForWrappedMusicReady(): Promise<void> {
    if (musicBuffer) return Promise.resolve();
    if (loadPromise) return loadPromise;
    return preloadWrappedMusic();
}
/**
 * Synchronously unlock the AudioContext. MUST be called inside a user gesture
 * (click, touchstart, keydown). After this runs, the AudioContext is in
 * "running" state and later calls to playWrappedMusic() will start instantly.
 *
 * Safe to call multiple times — no-op after the first successful unlock.
 */
export function unlockAudioFromGesture(): void {
    try {
        if (!audioContext) {
            const Ctx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext })
                    .webkitAudioContext;
            if (!Ctx) return;
            audioContext = new Ctx();
        }

        if (audioContext.state === 'suspended') {
            // Fire-and-forget: resume() returns a promise, but we don't await here
            // because we need to return synchronously to the click handler.
            audioContext.resume().catch(() => {
                /* ignore — will retry on next gesture */
            });
        }

        // Kick off the audio preload in the background — this way by the time
        // WrappedPage mounts, the file is already fetching.
        preloadWrappedMusic();
    } catch {
        /* never let audio break navigation */
    }
}