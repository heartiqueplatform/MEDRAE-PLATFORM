import { useState } from "react";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { writeCachedProfile, writeLegacyProfile } from "../storage";
import { CLOUDINARY, ALLOWED_AVATAR_TYPES, MAX_AVATAR_SIZE } from "../constants";
import { institutions, counties } from "@/components/forms/institutions.data";
import type { Profile, RequiredField } from "../types";

export function useSaveProfile({
    userId, profile, setProfile, avatarFile, setAvatarFile, setAvatarPreview,
    activeRequiredFields, isFieldMissing, setTouchedFields,
    isOnline, refreshRole,
}: {
    userId: string | null;
    profile: Profile | null;
    setProfile: (p: Profile) => void;
    avatarFile: File | null;
    setAvatarFile: (f: File | null) => void;
    setAvatarPreview: (url: string | null) => void;
    activeRequiredFields: RequiredField[];
    isFieldMissing: (key: string) => boolean;
    setTouchedFields: (t: Record<string, boolean>) => void;
    isOnline: boolean;
    refreshRole: () => Promise<void> | void;
}) {
    const [loading, setLoading] = useState(false);

    const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
            toast({ title: "Unsupported Image", description: "Please select a JPG, PNG, GIF, or WEBP image." });
            return;
        }
        if (file.size <= MAX_AVATAR_SIZE) {
            setAvatarFile(file);
            setAvatarPreview(URL.createObjectURL(file));
        } else {
            toast({ title: "Image too large", description: "Please select a file less than 10MB" });
        }
    };

    const uploadToCloudinary = async (file: File) => {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("upload_preset", CLOUDINARY.uploadPreset);
        const response = await fetch(
            `https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`,
            { method: "POST", body: formData }
        );
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error?.message || "Cloudinary upload failed");
        }
        const data = await response.json();
        return data.secure_url as string;
    };

    const uploadAvatar = async () => {
        if (!avatarFile || !userId) return null;
        try { return await uploadToCloudinary(avatarFile); }
        catch {
            toast({ title: "Upload Failed", description: "This image could not be uploaded. Please try another image." });
            return null;
        }
    };

    const handleRemoveAvatar = async () => {
        if (!userId || !profile) return;
        if (!isOnline) {
            toast({ title: "You're offline", description: "Reconnect to remove your avatar.", variant: "error" });
            return;
        }
        try {
            const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("user_id", userId);
            if (error) { toast({ title: "Error", description: "Failed to remove avatar reference" }); return; }
            const updated = { ...profile, avatar_url: null };
            setProfile(updated);
            setAvatarPreview(null);
            setAvatarFile(null);
            writeCachedProfile(updated);
            writeLegacyProfile(updated);
            window.dispatchEvent(new CustomEvent("profileUpdated", { detail: updated }));
            toast({ title: "Avatar Removed", description: "Your profile picture has been cleared." });
        } catch {
            toast({ title: "Error", description: "Unexpected error while removing avatar" });
        }
    };

    const handleSaveProfile = async () => {
        if (!userId || !profile) return;
        if (!isOnline) {
            toast({ title: "You're offline", description: "Changes will save when you reconnect.", variant: "error" });
            return;
        }

        const allTouched: Record<string, boolean> = {};
        activeRequiredFields.forEach((f) => { allTouched[f.key] = true; });
        setTouchedFields(allTouched);

        const missing = activeRequiredFields.filter((f) => isFieldMissing(f.key));
        if (missing.length > 0) {
            toast({
                title: "Missing Required Fields",
                description: `Please fill in: ${missing.map((f) => f.label).join(", ")}`,
                variant: "error",
            });
            return;
        }

        if (profile.institution && profile.institution !== "other") {
            if (!institutions.some((i) => i.value === profile.institution)) {
                toast({ title: "Invalid Institution", description: "Please select your institution from the dropdown list.", variant: "error" });
                return;
            }
        }
        if (profile.county && !counties.some((c) => c.value === profile.county)) {
            toast({ title: "Invalid County", description: "Please select your county from the dropdown list.", variant: "error" });
            return;
        }

        setLoading(true);
        try {
            let avatarUrl = profile.avatar_url;
            if (avatarFile) {
                const uploaded = await uploadAvatar();
                if (uploaded) avatarUrl = uploaded;
            }

            const oldRole = localStorage.getItem("last_known_role");

            const updatableFields: any = {
                name: profile.name,
                username: profile.username,
                phone: profile.phone,
                institution: profile.institution,
                course: profile.course,
                block: profile.block,
                county: profile.county,
                bio: profile.bio,
                reset_question: profile.reset_question,
                reset_answer: profile.reset_answer,
                nck_number: profile.nck_number,
                specialization: profile.specialization,
                years_experience: profile.years_experience,
                workplace: profile.workplace,
                employment_type: profile.employment_type,
                license_issue_date: profile.license_issue_date,
                license_expiry_date: profile.license_expiry_date,
                license_status: profile.license_status,
                target_score: profile.target_score,
                avatar_url: avatarUrl,
                role: profile.role,
            };

            Object.keys(updatableFields).forEach((k) => {
                if (updatableFields[k] === undefined) delete updatableFields[k];
            });

            const { data, error } = await supabase
                .from("profiles")
                .update(updatableFields)
                .eq("user_id", userId)
                .select("*");
            if (error) throw error;

            const updated = data?.[0] || { ...profile, ...updatableFields };
            if (profile.role) {
                localStorage.setItem(`userRole_${userId}`, profile.role);
                localStorage.setItem("last_known_role", profile.role);
            }

            setProfile(updated);
            writeCachedProfile(updated);
            writeLegacyProfile(updated);
            window.dispatchEvent(new CustomEvent("profileUpdated", { detail: updated }));

            if (profile.role && oldRole && profile.role !== oldRole) {
                await refreshRole();
                window.dispatchEvent(new CustomEvent("roleChanged", { detail: { role: profile.role, userId } }));
                toast({ title: "Role Updated!", description: "Page will reload to apply changes." });
                setTimeout(() => { window.location.reload(); }, 1500);
                setLoading(false);
                return;
            }

            toast({ title: "Profile Saved!", description: "Your profile was updated successfully." });
        } catch (err: any) {
            toast({ title: "Error", description: err.message || "Failed to save profile" });
        } finally {
            setLoading(false);
        }
    };

    return {
        loading,
        handleAvatarChange,
        handleRemoveAvatar,
        handleSaveProfile,
    };
}