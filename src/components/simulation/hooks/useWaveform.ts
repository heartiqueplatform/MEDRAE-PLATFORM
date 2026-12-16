// src/components/simulation/hooks/useWaveform.ts
// Draws the live audio waveform on whichever <canvas> is currently
// mounted. The canvas is read fresh every frame via a getter, so the
// loop survives canvas element swaps (MediaGate → QuestionView) without
// needing to re-bind. Loud detection keeps working even if no canvas
// is mounted.
import { useEffect } from "react";

const LOUD_THRESHOLD = 150;
const LOUD_THROTTLE_MS = 500;

/**
 * @param analyser    AnalyserNode from the mic — null until mic is ready.
 * @param getCanvas   Returns the currently mounted canvas (or null).
 *                    Read every frame — safe to swap the element.
 * @param onLoudChange Called when the loud/quiet boolean changes.
 */
export function useWaveform(
    analyser: AnalyserNode | null,
    getCanvas: () => HTMLCanvasElement | null,
    onLoudChange: (loud: boolean) => void
) {
    useEffect(() => {
        if (!analyser) return;

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        let rafId: number | null = null;
        let cancelled = false;
        let lastLoud = false;
        let lastLoudAt = 0;

        const draw = () => {
            if (cancelled) return;
            rafId = requestAnimationFrame(draw);

            // Always read the frequency data — loud detection must work
            // even if no canvas is mounted (e.g. between gate and question).
            analyser.getByteFrequencyData(dataArray);
            let maxVolume = 0;
            for (let i = 0; i < bufferLength; i++) {
                if (dataArray[i] > maxVolume) maxVolume = dataArray[i];
            }

            const now = performance.now();
            const loud = maxVolume > LOUD_THRESHOLD;
            if (loud !== lastLoud && now - lastLoudAt > LOUD_THROTTLE_MS) {
                lastLoud = loud;
                lastLoudAt = now;
                onLoudChange(loud);
            }

            // Draw only if a canvas is currently mounted.
            const canvas = getCanvas();
            if (!canvas) return;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;

            // Resize to the element's current size if it changed.
            if (
                canvas.width !== canvas.clientWidth &&
                canvas.clientWidth > 0
            ) {
                canvas.width = canvas.clientWidth;
            }
            if (
                canvas.height !== canvas.clientHeight &&
                canvas.clientHeight > 0
            ) {
                canvas.height = canvas.clientHeight;
            }

            ctx.fillStyle = "#f3f4f6";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            const barWidth = (canvas.width / bufferLength) * 2.5;
            let x = 0;
            for (let i = 0; i < bufferLength; i++) {
                const barHeight = dataArray[i] / 2;
                let color = "green";
                if (barHeight > 40 && barHeight <= 80) color = "blue";
                if (barHeight > 80) color = "red";
                ctx.fillStyle = color;
                ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
                x += barWidth + 1;
            }
        };
        draw();

        return () => {
            cancelled = true;
            if (rafId !== null) cancelAnimationFrame(rafId);
        };
    }, [analyser, getCanvas, onLoudChange]);
}