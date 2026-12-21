import { SHARE_IMAGE_PATH } from "../constants";
import { buildReferralLink } from "@/lib/referrals";
export const buildShareMessage = (code: string): string =>
    `🎓 I am studying smarter with *Medrae*, a smarter study companion for nursing students.\n\n` +
    `Use my link and we BOTH get FREE Premium:\n` +
    `👉 ${buildReferralLink(code)}\n\n` +
    `You get 1 day free. I get 2. Everyone wins 💚`;

export const loadShareImageFile = async (): Promise<File | null> => {
    try {
        const res = await fetch(SHARE_IMAGE_PATH);
        if (!res.ok) return null;
        const blob = await res.blob();
        return new File([blob], "medrae.jpeg", { type: blob.type || "image/jpeg" });
    } catch {
        return null;
    }
};