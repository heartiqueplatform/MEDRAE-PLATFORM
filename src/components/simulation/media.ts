// src/components/simulation/media.ts
// Owns camera + mic + AudioContext lifecycle.
// Drawing the waveform is NOT done here — it lives in useWaveform.

export type MediaHandle = {
    videoStream: MediaStream | null;
    audioStream: MediaStream | null;
    audioCtx: AudioContext | null;
    analyser: AnalyserNode | null;
    rafId: number | null;
};

export type StartMediaOptions = {
    needCamera: boolean;
    needMic: boolean;
    /** Return false if the caller is no longer alive. startMedia will
     *  stop any stream it just acquired and throw "cancelled". */
    isAlive?: () => boolean;
    onStreams?: (video: MediaStream | null, audio: MediaStream | null) => void;
    onError?: (err: unknown, kind: "camera" | "mic" | "audio") => void;
};

const STOP_SETTLE_MS = 250;

function sleep(ms: number) {
    return new Promise<void>((r) => setTimeout(r, ms));
}

function alive(opts: StartMediaOptions): boolean {
    return opts.isAlive ? opts.isAlive() : true;
}

export async function startMedia(opts: StartMediaOptions): Promise<MediaHandle> {
    const handle: MediaHandle = {
        videoStream: null,
        audioStream: null,
        audioCtx: null,
        analyser: null,
        rafId: null,
    };

    try {
        if (opts.needCamera) {
            let cam: MediaStream;
            try {
                cam = await navigator.mediaDevices.getUserMedia({ video: true });
            } catch (err) {
                opts.onError?.(err, "camera");
                throw err;
            }
            if (!alive(opts)) {
                cam.getTracks().forEach((t) => t.stop());
                throw new Error("cancelled");
            }
            handle.videoStream = cam;
            opts.onStreams?.(cam, null);
        }

        if (opts.needMic) {
            let mic: MediaStream;
            try {
                mic = await navigator.mediaDevices.getUserMedia({ audio: true });
            } catch (err) {
                opts.onError?.(err, "mic");
                throw err;
            }
            if (!alive(opts)) {
                mic.getTracks().forEach((t) => t.stop());
                handle.videoStream?.getTracks().forEach((t) => t.stop());
                throw new Error("cancelled");
            }
            handle.audioStream = mic;
            opts.onStreams?.(handle.videoStream, mic);

            try {
                const AudioCtx: typeof AudioContext | undefined =
                    window.AudioContext ||
                    (window as any).webkitAudioContext;
                if (!AudioCtx) throw new Error("AudioContext not available");

                const audioCtx = new AudioCtx();
                handle.audioCtx = audioCtx;
                const source = audioCtx.createMediaStreamSource(mic);
                const analyser = audioCtx.createAnalyser();
                source.connect(analyser);
                analyser.fftSize = 256;
                handle.analyser = analyser;
            } catch (err) {
                opts.onError?.(err, "audio");
                throw err;
            }
        }

        return handle;
    } catch (err) {
        stopAllMedia(handle);
        throw err;
    }
}

export function attachVideoStream(
    video: HTMLVideoElement | null,
    stream: MediaStream | null
): void {
    if (!video) return;
    if (video.srcObject !== stream) {
        video.srcObject = stream;
    }
    if (stream) {
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        video.play().catch(() => {
            /* autoplay blocked */
        });
    }
}

export function stopAllMedia(handle: MediaHandle | null): void {
    if (!handle) return;
    if (handle.rafId !== null) {
        cancelAnimationFrame(handle.rafId);
        handle.rafId = null;
    }
    if (handle.videoStream) {
        handle.videoStream.getTracks().forEach((t) => t.stop());
        handle.videoStream = null;
    }
    if (handle.audioStream) {
        handle.audioStream.getTracks().forEach((t) => t.stop());
        handle.audioStream = null;
    }
    if (handle.audioCtx) {
        handle.audioCtx.close().catch(() => { });
        handle.audioCtx = null;
    }
    handle.analyser = null;
}

export async function restartMedia(
    oldHandle: MediaHandle | null,
    opts: StartMediaOptions
): Promise<MediaHandle> {
    stopAllMedia(oldHandle);
    await sleep(STOP_SETTLE_MS);
    return startMedia(opts);
}