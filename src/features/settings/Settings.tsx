"use client";
import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { GraduationCap, Save, Trash2, AlertCircle, WifiOff } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { RoleSwitch } from "@/components/settings/RoleSwitch";
import { useUserRole } from "@/context/UserRoleContext";
import { institutions, counties } from "@/components/forms/institutions.data";
import { useNavigate } from "react-router-dom";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { useConnectivity } from "@/context/ConnectivityContext";
import { SettingsHeader } from "./components/SettingsHeader";
import { SettingsSkeleton } from "./components/SettingsSkeleton";
import { SearchableInstitutionPicker } from "./components/SearchableInstitutionPicker";
import { CountyPicker } from "./components/CountyPicker";
import { FormField } from "./components/FormField";
import { SelectField } from "./components/SelectField";
import { useProfileCache } from "./hooks/useProfileCache";
import { useSaveProfile } from "./hooks/useSaveProfile";
import { SECURITY_QUESTIONS, EMPLOYMENT_OPTIONS, LICENSE_STATUS_OPTIONS } from "./constants";
import type { RequiredField } from "./types";

export function Settings() {
    const { refreshRole } = useUserRole();
    const navigate = useNavigate();
    const home = useHomeRoute();
    const { isOnline } = useConnectivity();

    const handleBack = () => navigate(home, { replace: true });

    const {
        profile, setProfile,
        avatarPreview, setAvatarPreview,
        userId,
        fetching,
    } = useProfileCache(isOnline);

    const [avatarFile, setAvatarFile] = useState<File | null>(null);
    const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
    const [roleChanged, setRoleChanged] = useState(false);

    const isStudent = (profile?.role || "").toLowerCase().includes("student");

    const activeRequiredFields: RequiredField[] = useMemo(() => {
        const role = profile?.role?.toLowerCase() || "";
        const base: RequiredField[] = [
            { key: "name", label: "Full Name" },
            { key: "username", label: "Username" },
            { key: "phone", label: "Phone Number" },
            { key: "county", label: "County" },
        ];
        if (role.includes("student")) {
            return [
                ...base,
                { key: "institution", label: "Institution" },
                { key: "course", label: "Course" },
                { key: "block", label: "Block" },
                { key: "nck_number", label: "Exam Number" },
            ];
        }
        return [
            ...base,
            { key: "specialization", label: "Specialization" },
            { key: "workplace", label: "Workplace" },
            { key: "employment_type", label: "Employment Type" },
            { key: "license_status", label: "License Status" },
            { key: "nck_number", label: "NCK Number" },
        ];
    }, [profile?.role]);

    const isFieldMissing = (key: string) => {
        const value = profile?.[key];
        if (value === 0) return false;
        return value === undefined || value === null || String(value).trim() === "";
    };
    const shouldShowError = (key: string) => touchedFields[key] && isFieldMissing(key);
    const handleBlur = (key: string) => setTouchedFields((p) => ({ ...p, [key]: true }));

    const handleChange = (key: string, value: any) => {
        setProfile((prev: any) => ({ ...prev, [key]: value }));
        if (touchedFields[key] && value && value !== "") {
            setTouchedFields((p) => ({ ...p, [key]: false }));
        }
    };

    const {
        loading, handleAvatarChange, handleRemoveAvatar, handleSaveProfile,
    } = useSaveProfile({
        userId, profile, setProfile, avatarFile, setAvatarFile, setAvatarPreview,
        activeRequiredFields, isFieldMissing, setTouchedFields, isOnline, refreshRole,
    });

    // ── Fallback states — both keep the back button ──
    if (fetching && !profile) return <SettingsSkeleton onBack={handleBack} />;

    if (!profile) {
        return (
            <div className="min-h-screen w-full flex flex-col bg-background">
                <SettingsHeader onBack={handleBack} />
                <div className="flex-1 flex justify-center items-center p-4">
                    <Card className="text-center p-6 md:p-8 border-0 shadow-none bg-card rounded-2xl max-w-md">
                        <AlertCircle className="h-10 w-10 md:h-12 md:w-12 text-destructive mx-auto mb-3 md:mb-4" />
                        <CardTitle className="text-lg md:text-xl">Failed to Load Profile</CardTitle>
                        <CardDescription className="text-xs md:text-sm mt-2">
                            {isOnline
                                ? "Could not load your profile data. Please try refreshing the page."
                                : "You're offline and we have no cached profile yet. Reconnect to load your settings."}
                        </CardDescription>
                        <Button onClick={() => window.location.reload()} className="mt-4 text-xs md:text-sm border-0 shadow-none">
                            Refresh
                        </Button>
                    </Card>
                </div>
            </div>
        );
    }

    return (
        <div className="h-[100dvh] w-full flex flex-col bg-background overflow-hidden">
            <SettingsHeader onBack={handleBack} />

            {!isOnline && (
                <div className="mx-auto w-full max-w-3xl px-2">
                    <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
                        <WifiOff className="w-4 h-4 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                            <p className="text-[12px] font-bold leading-tight">You're offline</p>
                            <p className="text-[10px] opacity-80 leading-snug">
                                Showing cached profile. Changes will save when you reconnect.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden custom-scrollbar no-scrollbar">
                <div className="mx-auto w-full max-w-3xl px-2 py-4 md:py-6 pb-24 safe-bottom space-y-3 md:space-y-4">
                    {/* Profile summary card */}
                    <Card className="w-full overflow-hidden p-3 md:p-4 rounded-2xl border-0 shadow-none bg-card">
                        <Tabs defaultValue="profile" className="space-y-1 md:space-y-2">
                            <TabsContent value="profile">
                                <div className="flex flex-col gap-2 md:gap-3">
                                    <div className="flex items-center gap-2 md:gap-3">
                                        <Avatar className="h-16 w-16 md:h-20 md:w-20">
                                            <AvatarImage src={avatarPreview || profile.avatar_url || "/placeholder.svg"} className="object-cover" />
                                            <AvatarFallback className="text-base md:text-lg">
                                                {profile.name?.[0]?.toUpperCase() || "U"}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="flex flex-col gap-0.5 md:gap-1 min-w-0">
                                            <p className="text-base md:text-lg font-semibold truncate">{profile.name || "Not set"}</p>
                                            <p className="text-xs md:text-sm text-muted-foreground truncate">{profile.email || "Not set"}</p>
                                            <p className="text-xs md:text-sm text-muted-foreground truncate">Username: {profile.username || "Not set"}</p>
                                        </div>
                                    </div>
                                    <Separator className="bg-border/60" />
                                    <div className="grid gap-1.5 md:gap-2 md:grid-cols-2">
                                        <p className="text-xs md:text-sm"><span className="font-medium">Name:</span> <span className="text-muted-foreground">{profile.name || "Not set"}</span></p>
                                        <p className="text-xs md:text-sm"><span className="font-medium">Username:</span> <span className="text-muted-foreground">{profile.username || "Not set"}</span></p>
                                        <p className="text-xs md:text-sm"><span className="font-medium">Email:</span> <span className="text-muted-foreground">{profile.email || "Not set"}</span></p>
                                        <p className="text-xs md:text-sm"><span className="font-medium">Phone:</span> <span className="text-muted-foreground">{profile.phone || "Not set"}</span></p>
                                        <p className="text-xs md:text-sm"><span className="font-medium">County:</span> <span className="text-muted-foreground">{counties.find((c) => c.value === profile.county)?.label || profile.county || "Not set"}</span></p>
                                        <p className="text-xs md:text-sm"><span className="font-medium">Institution:</span> <span className="text-muted-foreground">{institutions.find((i) => i.value === profile.institution)?.label || profile.institution || "Not set"}</span></p>
                                        <p className="text-xs md:text-sm"><span className="font-medium">Course:</span> <span className="text-muted-foreground">{profile.course || "Not set"}</span></p>
                                        <p className="text-xs md:text-sm"><span className="font-medium">Block:</span> <span className="text-muted-foreground">{profile.block || "Not set"}</span></p>
                                        <p className="text-xs md:text-sm md:col-span-2"><span className="font-medium">Bio:</span> <span className="text-muted-foreground">{profile.bio || "Not set"}</span></p>
                                    </div>
                                </div>
                            </TabsContent>
                        </Tabs>
                    </Card>

                    <RoleSwitch
                        key={profile?.role}
                        currentRole={profile?.role}
                        userId={userId}
                        onRoleChange={() => setRoleChanged(true)}
                    />

                    <Tabs defaultValue="profile" className="space-y-1 md:space-y-2">
                        {!isStudent && (
                            <TabsList className="grid w-full grid-cols-2 h-10 md:h-11 text-xs md:text-sm rounded-lg md:rounded-xl border-0 shadow-none">
                                <TabsTrigger value="profile" className="rounded-lg md:rounded-xl border-0 shadow-none">Profile</TabsTrigger>
                                <TabsTrigger value="professional" className="rounded-lg md:rounded-xl border-0 shadow-none">Professional</TabsTrigger>
                            </TabsList>
                        )}
                        <TabsContent value="profile">
                            <Card className="rounded-2xl border-0 shadow-none bg-card">
                                <CardHeader className="px-3 md:px-4 pt-3 md:pt-4">
                                    <CardTitle className="text-lg md:text-xl">Edit Profile Information</CardTitle>
                                    <CardDescription className="text-xs md:text-sm">
                                        Update your personal and academic details. Fields marked with <span className="text-destructive">*</span> are required.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-3 md:space-y-4 px-3 md:px-4 pb-3 md:pb-4">
                                    {/* Avatar */}
                                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 md:gap-3">
                                        <Avatar className="h-16 w-16 md:h-20 md:w-20">
                                            <AvatarImage src={avatarPreview || profile.avatar_url || "/placeholder.svg"} className="object-cover" />
                                            <AvatarFallback className="text-base md:text-lg">
                                                {profile.name?.[0]?.toUpperCase() || "U"}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="flex flex-col gap-1 md:gap-2">
                                            <Input type="file" accept="image/*" onChange={handleAvatarChange} className="text-xs md:text-sm h-9 md:h-10 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04]" />
                                            <div className="flex gap-1 md:gap-2">
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button variant="destructive" size="sm" className="text-[10px] md:text-xs h-8 md:h-9 border-0 shadow-none">
                                                            <Trash2 className="h-3.5 w-3.5 md:h-4 md:w-4 mr-1" /> Remove
                                                        </Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent className="border-0 shadow-none">
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Remove your avatar?</AlertDialogTitle>
                                                            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel className="border-0 shadow-none">Cancel</AlertDialogCancel>
                                                            <AlertDialogAction onClick={handleRemoveAvatar} className="border-0 shadow-none">Remove</AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </div>
                                            <p className="text-[10px] md:text-xs text-muted-foreground">JPG, PNG or GIF. Max 10MB.</p>
                                        </div>
                                    </div>

                                    <Separator className="bg-border/60" />

                                    {/* Security */}
                                    <div className="space-y-2 md:space-y-3">
                                        <h3 className="text-sm md:text-lg font-semibold">Security / Recovery Information</h3>
                                        <div className="space-y-1.5 md:space-y-2">
                                            <Label htmlFor="reset_question" className="text-xs md:text-sm">Security Question</Label>
                                            <Select value={profile.reset_question || ""} onValueChange={(v) => handleChange("reset_question", v)}>
                                                <SelectTrigger className="w-full text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04]">
                                                    <SelectValue placeholder="Select a security question" />
                                                </SelectTrigger>
                                                <SelectContent className="border-0 shadow-none bg-popover">
                                                    {SECURITY_QUESTIONS.map((q) => <SelectItem key={q} value={q}>{q}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-1.5 md:space-y-2">
                                            <Label htmlFor="reset_answer" className="text-xs md:text-sm">Security Answer</Label>
                                            <Input id="reset_answer" value={profile.reset_answer || ""} onChange={(e) => handleChange("reset_answer", e.target.value)} placeholder="Your answer here" type="password" className="text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-ring/30" />
                                            <p className="text-[10px] md:text-xs text-muted-foreground">Used to verify identity if you forget your password.</p>
                                        </div>
                                    </div>

                                    <Separator className="bg-border/60" />

                                    {/* Personal */}
                                    <div className="grid gap-2 md:gap-3 md:grid-cols-2">
                                        <FormField label="Full Name" id="name" value={profile.name} onChange={(e: any) => handleChange("name", e.target.value)} onBlur={() => handleBlur("name")} showError={shouldShowError("name")} required placeholder="Enter your full name" />
                                        <FormField label="Username" id="username" value={profile.username} onChange={(e: any) => handleChange("username", e.target.value)} onBlur={() => handleBlur("username")} showError={shouldShowError("username")} required placeholder="Choose a username" />
                                    </div>
                                    <div className="grid gap-2 md:gap-3 md:grid-cols-2">
                                        <div className="space-y-1.5 md:space-y-2">
                                            <Label htmlFor="email" className="text-xs md:text-sm">Email</Label>
                                            <Input id="email" value={profile.email || ""} onChange={(e) => handleChange("email", e.target.value)} disabled className="text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/60 dark:bg-white/[0.02] text-muted-foreground" />
                                            <p className="text-[10px] md:text-xs text-muted-foreground">Email cannot be changed here</p>
                                        </div>
                                        <FormField label="Phone Number" id="phone" value={profile.phone} onChange={(e: any) => handleChange("phone", e.target.value)} onBlur={() => handleBlur("phone")} showError={shouldShowError("phone")} required placeholder="Enter your phone number" />
                                    </div>

                                    {/* Academic */}
                                    <Separator className="bg-border/60" />
                                    <div className="space-y-2 md:space-y-3">
                                        <h3 className="text-sm md:text-lg font-semibold flex items-center gap-1.5 md:gap-2">
                                            <GraduationCap className="h-4 w-4 md:h-5 md:w-5" /> Academic Information
                                        </h3>
                                        <div className="grid gap-2 md:gap-3 md:grid-cols-2">
                                            <div className="space-y-1.5 md:space-y-2">
                                                <Label className={`text-xs md:text-sm ${shouldShowError("institution") ? "text-destructive" : ""}`}>
                                                    Institution <span className="text-destructive">*</span>
                                                </Label>
                                                <SearchableInstitutionPicker value={profile.institution || ""} onChange={(v) => handleChange("institution", v)} hasError={shouldShowError("institution")} />
                                                {shouldShowError("institution") && (
                                                    <p className="text-[10px] md:text-xs text-destructive flex items-center gap-1">
                                                        <AlertCircle className="h-3 w-3" /> Institution is required
                                                    </p>
                                                )}
                                                <p className="text-[10px] md:text-xs text-muted-foreground">Used for School Wars leaderboard</p>
                                            </div>
                                            <FormField label="Course" id="course" value={profile.course} onChange={(e: any) => handleChange("course", e.target.value)} onBlur={() => handleBlur("course")} showError={shouldShowError("course")} required placeholder="Course name" />
                                        </div>
                                        <div className="grid gap-2 md:gap-3 md:grid-cols-2">
                                            <FormField label="Block" id="block" value={profile.block} onChange={(e: any) => handleChange("block", e.target.value)} onBlur={() => handleBlur("block")} showError={shouldShowError("block")} required placeholder="Your block/year" />
                                            <div className="space-y-1.5 md:space-y-2">
                                                <Label className={`text-xs md:text-sm ${shouldShowError("county") ? "text-destructive" : ""}`}>
                                                    County <span className="text-destructive">*</span>
                                                </Label>
                                                <CountyPicker value={profile.county || ""} onChange={(v) => handleChange("county", v)} hasError={shouldShowError("county")} />
                                                {shouldShowError("county") && (
                                                    <p className="text-[10px] md:text-xs text-destructive flex items-center gap-1">
                                                        <AlertCircle className="h-3 w-3" /> County is required
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        <div className="space-y-1.5 md:space-y-2">
                                            <Label htmlFor="bio" className="text-xs md:text-sm">Bio</Label>
                                            <Input id="bio" value={profile.bio || ""} onChange={(e) => handleChange("bio", e.target.value)} placeholder="Tell us about yourself" className="text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-ring/30" />
                                        </div>
                                    </div>

                                    {/* Professional + License — hidden for students */}
                                    {!isStudent && (
                                        <>
                                            <Separator className="bg-border/60" />
                                            <div className="space-y-2 md:space-y-3">
                                                <h3 className="text-sm md:text-lg font-semibold">Professional Information</h3>
                                                <div className="grid gap-2 md:gap-3 md:grid-cols-2">
                                                    <FormField label="NCK Number" id="nck_number" value={profile.nck_number} onChange={(e: any) => handleChange("nck_number", e.target.value)} onBlur={() => handleBlur("nck_number")} showError={shouldShowError("nck_number")} required placeholder="Your NCK number" />
                                                    <FormField label="Specialization" id="specialization" value={profile.specialization} onChange={(e: any) => handleChange("specialization", e.target.value)} onBlur={() => handleBlur("specialization")} showError={shouldShowError("specialization")} required placeholder="Your medical specialization" />
                                                </div>
                                                <div className="grid gap-2 md:gap-3 md:grid-cols-2">
                                                    <div className="space-y-1.5 md:space-y-2">
                                                        <Label htmlFor="years_experience" className="text-xs md:text-sm">Years of Experience</Label>
                                                        <Input id="years_experience" type="number" value={profile.years_experience ?? ""} onChange={(e) => handleChange("years_experience", e.target.value === "" ? null : Number(e.target.value))} placeholder="Years of experience" className="text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-ring/30" />
                                                    </div>
                                                    <FormField label="Workplace" id="workplace" value={profile.workplace} onChange={(e: any) => handleChange("workplace", e.target.value)} onBlur={() => handleBlur("workplace")} showError={shouldShowError("workplace")} required placeholder="Where do you work?" />
                                                </div>
                                                <SelectField label="Employment Type" id="employment_type" value={profile.employment_type} onValueChange={(v: string) => handleChange("employment_type", v)} onBlur={() => handleBlur("employment_type")} showError={shouldShowError("employment_type")} required options={EMPLOYMENT_OPTIONS} placeholder="Select employment type" />
                                            </div>

                                            <Separator className="bg-border/60" />
                                            <div className="space-y-2 md:space-y-3">
                                                <h3 className="text-sm md:text-lg font-semibold">License Information</h3>
                                                <div className="grid gap-2 md:gap-3 md:grid-cols-2">
                                                    <div className="space-y-1.5 md:space-y-2">
                                                        <Label htmlFor="license_issue_date" className="text-xs md:text-sm">License Issue Date</Label>
                                                        <Input id="license_issue_date" type="date" value={profile.license_issue_date || ""} onChange={(e) => handleChange("license_issue_date", e.target.value)} className="text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-ring/30" />
                                                    </div>
                                                    <div className="space-y-1.5 md:space-y-2">
                                                        <Label htmlFor="license_expiry_date" className="text-xs md:text-sm">License Expiry Date</Label>
                                                        <Input id="license_expiry_date" type="date" value={profile.license_expiry_date || ""} onChange={(e) => handleChange("license_expiry_date", e.target.value)} className="text-xs md:text-sm h-10 md:h-11 border-0 shadow-none bg-muted/40 dark:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-ring/30" />
                                                    </div>
                                                </div>
                                                <SelectField label="License Status" id="license_status" value={profile.license_status} onValueChange={(v: string) => handleChange("license_status", v)} onBlur={() => handleBlur("license_status")} showError={shouldShowError("license_status")} required options={LICENSE_STATUS_OPTIONS} placeholder="Select license status" />
                                            </div>
                                        </>
                                    )}

                                    {/* Student banner */}
                                    {isStudent && (
                                        <>
                                            <Separator className="bg-border/60" />
                                            <div className="rounded-2xl bg-blue-50/60 dark:bg-blue-950/20 p-3 md:p-4 space-y-1.5 md:space-y-2 border-0 shadow-none">
                                                <h3 className="text-sm md:text-base font-semibold text-blue-900 dark:text-blue-100 flex items-center gap-2">
                                                    <AlertCircle className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                                                    Professional info isn't needed for students
                                                </h3>
                                                <p className="text-[11px] md:text-xs text-blue-800/90 dark:text-blue-200/80 leading-relaxed">
                                                    Fields like <strong>Specialization</strong>, <strong>Workplace</strong>, <strong>Employment Type</strong>, and <strong>License details</strong> apply to registered nurses and staff — not students. Once you graduate and register with the Nursing Council of Kenya (NCK), those fields unlock automatically on your account.
                                                </p>
                                                <p className="text-[10px] md:text-xs text-blue-700/70 dark:text-blue-300/70 leading-relaxed pt-0.5">
                                                    For now, focus on your <strong>Academic Information</strong> and <strong>Exam Number</strong> — those are what we use to place you in quizzes and School Wars.
                                                </p>
                                            </div>
                                        </>
                                    )}

                                    {/* Student exam details */}
                                    {isStudent && (
                                        <>
                                            <Separator className="bg-border/60" />
                                            <div className="space-y-2 md:space-y-3">
                                                <h3 className="text-sm md:text-lg font-semibold">Exam Details</h3>
                                                <FormField label="NCK / Exam Number" id="nck_number_student" value={profile.nck_number} onChange={(e: any) => handleChange("nck_number", e.target.value)} onBlur={() => handleBlur("nck_number")} showError={shouldShowError("nck_number")} required placeholder="Your exam number" />
                                                <p className="text-[10px] md:text-xs text-muted-foreground">
                                                    Your index number for the NCK / FQE exam. Provided by your institution.
                                                </p>
                                            </div>
                                        </>
                                    )}

                                    <Button onClick={handleSaveProfile} className="flex items-center gap-1.5 md:gap-2 w-full sm:w-auto text-xs md:text-sm h-10 md:h-11 border-0 shadow-none" disabled={loading || !isOnline}>
                                        <Save className="h-3.5 w-3.5 md:h-4 md:w-4" />
                                        {loading ? "Saving..." : !isOnline ? "Offline — Can't Save" : "Save Changes"}
                                    </Button>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    </Tabs>
                </div>
            </div>
        </div>
    );
}