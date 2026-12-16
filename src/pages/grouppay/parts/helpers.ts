// src/pages/grouppay/parts/helpers.ts

import { playSound } from '@/lib/soundManager';
import { haptic } from '@/lib/haptics';
import confetti from 'canvas-confetti';

export const tap = (type: 'light' | 'success' | 'warning' = 'light') => {
    try { playSound('ui-tap'); } catch { }
    try {
        if (type === 'success') haptic(30);
        else if (type === 'warning') haptic(60);
        else haptic(15);
    } catch { }
};

/* ── Phone / WhatsApp / Email — kept identical to original behavior ── */
export const phoneHref = (phone: string): string => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('0')) return `tel:+254${cleaned.substring(1)}`;
    if (cleaned.startsWith('254')) return `tel:+${cleaned}`;
    return `tel:${cleaned}`;
};

export const whatsappUrl = (phone: string): string => {
    const cleaned = phone.replace(/\D/g, '');
    let number = cleaned;
    if (cleaned.startsWith('0')) number = '254' + cleaned.substring(1);
    else if (!cleaned.startsWith('254')) number = '254' + cleaned;
    return `https://wa.me/${number}`;
};

export const emailHref = (email: string): string => `mailto:${email}`;

/* ── Confetti (same 3-second burst) ── */
export const fireConfetti = (): void => {
    try {
        const end = Date.now() + 3000;
        const colors = ['#10b981', '#3b82f6', '#8b5cf6', '#f59e0b', '#e11d48', '#ec4899'];
        (function frame() {
            confetti({ particleCount: 3, angle: 60, spread: 55, origin: { x: 0 }, colors });
            confetti({ particleCount: 3, angle: 120, spread: 55, origin: { x: 1 }, colors });
            if (Date.now() < end) requestAnimationFrame(frame);
        })();
        setTimeout(() => confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 }, colors }), 100);
        setTimeout(() => confetti({ particleCount: 100, spread: 80, origin: { y: 0.5, x: 0.3 }, colors }), 300);
        setTimeout(() => confetti({ particleCount: 100, spread: 80, origin: { y: 0.5, x: 0.7 }, colors }), 500);
    } catch { /* ignore */ }
};

/* ── Success sound — lazily created Audio, reused across calls ── */
let _audio: HTMLAudioElement | null = null;

export const playSuccessSound = (): void => {
    try {
        if (!_audio) {
            _audio = new Audio('/sounds/Toast.mp3');
            _audio.volume = 0.7;
        }
        _audio.currentTime = 0;
        _audio.play().catch(() => { });
    } catch { /* ignore */ }
};