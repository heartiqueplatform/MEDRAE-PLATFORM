// src/components/dailystatus/DailyStatusComposer.tsx
"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
    ChevronDown, ChevronUp, Clock, Camera, X, Loader2,
    Infinity as InfinityIcon, Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { UserAvatar } from "@/components/ui/avatar";

export function DailyStatusComposer({
    profileData,
    dailyContent, setDailyContent,
    dailyDuration, setDailyDuration,
    dailyImage, setDailyImage,
    previewUrl,
    onImagePick,
    onPost,
    uploading,
    isOpen, setIsOpen,
}: {
    profileData: any;
    dailyContent: string;
    setDailyContent: (v: string) => void;
    dailyDuration: string;
    setDailyDuration: (v: string) => void;
    dailyImage: File | null;
    setDailyImage: (f: File | null) => void;
    previewUrl: string | null;
    onImagePick: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onPost: () => void;
    uploading: boolean;
    isOpen: boolean;
    setIsOpen: (v: boolean) => void;
}) {
    const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(previewUrl);

    useEffect(() => {
        if (!dailyImage) { setLocalPreviewUrl(null); return; }
        const url = URL.createObjectURL(dailyImage);
        setLocalPreviewUrl(url);
        return () => { URL.revokeObjectURL(url); };
    }, [dailyImage]);

    return (
        <div className="px-4 sm:px-0 sm:max-w-[680px] sm:mx-auto">
            <div
                onClick={() => setIsOpen(!isOpen)}
                className={`flex items-center justify-between p-4 cursor-pointer rounded-2xl border transition-all ${isOpen
                    ? "bg-slate-50 dark:bg-muted/30 border-0"
                    : "bg-white dark:bg-slate-800 border-0 hover:border-blue-500/30"
                    }`}
            >
                <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-full overflow-hidden">
                        <UserAvatar
                            src={profileData?.avatar_url}
                            name={profileData?.name || profileData?.username || "You"}
                            size="sm"
                        />
                    </div>
                    <span className="text-sm font-bold text-slate-500 dark:text-slate-400">
                        {isOpen ? "Drafting your status..." : "What's happening today?"}
                    </span>
                </div>
                {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-blue-500" />
                ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
            </div>

            <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: isOpen ? "auto" : 0, opacity: isOpen ? 1 : 0 }}
                className="overflow-hidden"
            >
                <div className="mt-4 p-2 rounded-2xl bg-slate-50 dark:bg-muted/30 border-0 space-y-4">
                    <textarea
                        className="w-full min-h-[100px] p-0 bg-transparent text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none text-sm resize-none"
                        placeholder="Educate, inspire, or grow together..."
                        value={dailyContent}
                        onChange={(e) => setDailyContent(e.target.value)}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-0">
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-xl border-0">
                                <Clock className="w-3.5 h-3.5 text-blue-500" />
                                <Select value={dailyDuration} onValueChange={setDailyDuration}>
                                    <SelectTrigger className="h-8 w-[130px] border-0 bg-transparent text-xs font-bold shadow-none">
                                        <SelectValue placeholder="Duration" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="24h">24 Hours</SelectItem>
                                        <SelectItem value="1w">1 Week</SelectItem>
                                        <SelectItem value="1m">1 Month</SelectItem>
                                        <SelectItem value="3m">3 Months</SelectItem>
                                        <SelectItem value="forever">
                                            <span className="inline-flex items-center gap-1">
                                                <InfinityIcon className="w-3 h-3" /> Forever
                                            </span>
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <input
                                id="dailyImageUpload"
                                type="file"
                                accept="image/*"
                                onChange={onImagePick}
                                className="hidden"
                            />
                            <label
                                htmlFor="dailyImageUpload"
                                className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-800 rounded-xl border-0 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                            >
                                <Camera className="w-3.5 h-3.5 text-emerald-500" />
                                <span className="text-xs font-bold dark:text-white">Photo</span>
                            </label>
                        </div>

                        <Button
                            onClick={onPost}
                            disabled={uploading}
                            className="rounded-xl bg-blue-600 hover:bg-blue-700 px-6 font-bold text-xs h-9"
                        >
                            {uploading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <>
                                    <Send className="w-3.5 h-3.5 mr-2" /> Post
                                </>
                            )}
                        </Button>
                    </div>

                    {dailyImage && localPreviewUrl && (
                        <div className="relative mt-2 w-24 h-24 group">
                            <img
                                src={localPreviewUrl}
                                className="w-full h-full object-cover rounded-xl border-0 shadow-md"
                                alt="Preview"
                            />
                            <button
                                onClick={() => setDailyImage(null)}
                                className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full shadow-lg"
                                aria-label="Remove image"
                            >
                                <X className="w-3 h-3" />
                            </button>
                        </div>
                    )}
                </div>
            </motion.div>
        </div>
    );
}