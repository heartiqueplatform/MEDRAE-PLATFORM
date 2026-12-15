// src/components/dailystatus/helpers.ts
export const uploadToCloudinary = async (file: File): Promise<string> => {
    const cloudName = "dpj5vprwf";
    const uploadPreset = "js1gxxdv";
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", uploadPreset);
    const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        { method: "POST", body: formData }
    );
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error.message);
    }
    const data = await response.json();
    return data.secure_url;
};

export const getCroppedImg = async (imageSrc: string, pixelCrop: any): Promise<File> => {
    const image = new Image();
    image.src = imageSrc;
    await new Promise((resolve) => (image.onload = resolve));
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2d context");
    canvas.width = pixelCrop.width;
    canvas.height = pixelCrop.height;
    ctx.drawImage(
        image,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        pixelCrop.width,
        pixelCrop.height
    );
    return new Promise((resolve) => {
        canvas.toBlob((blob) => {
            if (!blob) return;
            const file = new File([blob], "cropped_image.jpg", { type: "image/jpeg" });
            resolve(file);
        }, "image/jpeg");
    });
};

export const prettyDuration = (d: string): string => {
    switch (d) {
        case "24h": return "24 hours";
        case "1w": return "1 week";
        case "1m": return "1 month";
        case "3m": return "3 months";
        case "forever": return "forever";
        default: return d;
    }
};

export const formatCount = (n: number): string => {
    const num = Number(n) || 0;
    if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
    if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return String(num);
};

export const normalizePost = (p: any) => ({
    ...p,
    id: Number(p.id),
    like_count: Number(p.like_count) || 0,
    comment_count: Number(p.comment_count) || 0,
    view_count: Number(p.view_count) || 0,
    liked_by_me: Boolean(p.liked_by_me),
    is_forever: Boolean(p.is_forever) || p.duration === "forever",
});