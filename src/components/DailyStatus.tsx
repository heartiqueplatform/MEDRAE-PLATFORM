// src/components/DailyStatus.tsx
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useUser } from "@supabase/auth-helpers-react";
import { supabase } from "@/lib/supabaseClient";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import Cropper from "react-easy-crop";
import { useConnectivity } from "@/context/ConnectivityContext";
import OfflineLottie from "@/components/OfflineLottie";
import {
    User,
    ChevronDown,
    ChevronUp,
    Send,
    Clock,
    Camera,
    X,
    Loader2,
    Infinity as InfinityIcon,
    Sparkles,
} from "lucide-react";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { bumpPulse, clearPulse } from "@/lib/dailystatus/pulseStore";
import { createPortal } from "react-dom";
import CreatePostLottie from "./CreatePostLottie";

import { loadSeenSet, saveSeenSet } from "./dailystatus/seenStore";
import {
    uploadToCloudinary,
    getCroppedImg,
    prettyDuration,
    normalizePost,
} from "./dailystatus/helpers";
import { type FeedFilter } from "./dailystatus/types";
import { PostSkeleton } from "./dailystatus/PostImage";
import { CommentsDrawer } from "./dailystatus/CommentsDrawer";
import { FeedFilterBar } from "./dailystatus/FeedFilterBar";
import { PostCard } from "./dailystatus/PostCard";

export default function DailyStatus() {
    const user = useUser();
    const { isOnline } = useConnectivity();
    const [isOpen, setIsOpen] = useState(false);
    const [dailyContent, setDailyContent] = useState("");
    const [dailyDuration, setDailyDuration] = useState("24h");
    const [dailyImage, setDailyImage] = useState<File | null>(null);
    const [dailyPosts, setDailyPosts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [openProfileId, setOpenProfileId] = useState<number | null>(null);
    const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
    const [showCropModal, setShowCropModal] = useState(false);
    const [imageToCrop, setImageToCrop] = useState<string | null>(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
    const [profileData, setProfileData] = useState<any>(null);
    const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);
    const [commentsForPost, setCommentsForPost] = useState<any | null>(null);
    const [newPostsBanner, setNewPostsBanner] = useState(0);
    const [editingDurationPostId, setEditingDurationPostId] = useState<number | null>(null);
    const [savingDuration, setSavingDuration] = useState(false);
    const [filter, setFilter] = useState<FeedFilter>("all");
    const [showSeen, setShowSeen] = useState(false);
    const [seenPostIds, setSeenPostIds] = useState<Set<number>>(() => new Set());

    const isFetchingRef = useRef(false);
    const viewedRef = useRef(new Set<number>());
    const seenDwellRef = useRef(new Map<number, ReturnType<typeof setTimeout>>());
    const pendingLikesRef = useRef(new Set<number>());
    const observerRef = useRef<IntersectionObserver | null>(null);
    const latestCreatedAtRef = useRef<string | null>(null);
    const realtimeRef = useRef<any>(null);
    const hasLoadedOnceRef = useRef(false);
    const cardRef = useRef<HTMLDivElement>(null);
    const seenSnapshotRef = useRef<Set<number>>(new Set());

    useEffect(() => {
        if (!user?.id) {
            setSeenPostIds(new Set());
            return;
        }
        setSeenPostIds(loadSeenSet(user.id));
        viewedRef.current = new Set();
        seenDwellRef.current.clear();
    }, [user?.id]);

    useEffect(() => {
        if (user?.id) {
            supabase
                .from("profiles")
                .select("username, name, avatar_url, institution, county")
                .eq("user_id", user.id)
                .single()
                .then(({ data }) => {
                    if (data) {
                        setProfileData(data);
                        setMyAvatarUrl(data.avatar_url);
                    }
                });
        }
    }, [user]);

    const loadRankedFeed = useCallback(async () => {
        if (!user?.id) return;
        if (!isOnline) { setLoading(false); return; }
        if (isFetchingRef.current) return;
        isFetchingRef.current = true;

        try {
            const { data, error } = await supabase.rpc("get_daily_feed", {
                p_limit: 20,
            });
            if (error) throw error;

            const list = (data || []).map(normalizePost);
            setDailyPosts(list);
            const persisted = loadSeenSet(user.id);
            seenSnapshotRef.current = new Set(persisted);

            const newest = list.reduce(
                (acc, p) => (!acc || p.created_at > acc ? p.created_at : acc),
                null
            );
            if (newest) latestCreatedAtRef.current = newest;

            hasLoadedOnceRef.current = true;
            setNewPostsBanner(0);
        } catch (err) {
            console.error("Ranked feed load failed:", err);
        } finally {
            setLoading(false);
            isFetchingRef.current = false;
        }
    }, [user?.id, isOnline]);

    const pullNewPosts = useCallback(async () => {
        if (!user?.id) return;
        try {
            const { data, error } = await supabase.rpc("get_latest_daily_posts", {
                p_since: latestCreatedAtRef.current,
                p_limit: 20,
            });
            if (error) throw error;
            const incoming = (data || []).map(normalizePost);
            if (incoming.length === 0) return;

            setDailyPosts((prev) => {
                const existingIds = new Set(prev.map((p) => p.id));
                const fresh = incoming.filter((p) => !existingIds.has(p.id));
                if (fresh.length === 0) return prev;
                setNewPostsBanner((n) => n + fresh.length);
                bumpPulse(fresh.length);
                return [...fresh, ...prev];
            });
            const newest = incoming.reduce(
                (acc, p) => (!acc || p.created_at > acc ? p.created_at : acc),
                latestCreatedAtRef.current
            );
            latestCreatedAtRef.current = newest;
        } catch (err) {
            console.error("Pull new posts failed:", err);
        }
    }, [user?.id]);

    const handleManualRefresh = useCallback(async () => {
        setRefreshing(true);
        setNewPostsBanner(0);
        await loadRankedFeed();
        setRefreshing(false);
        toast.success("Feed refreshed");
    }, [loadRankedFeed]);

    useEffect(() => {
        if (!user?.id) return;
        if (!isOnline) {
            setLoading(false);
            return;
        }
        loadRankedFeed();
    }, [user?.id, loadRankedFeed, isOnline]);

    useEffect(() => {
        const onFocus = () => {
            if (!user?.id || !hasLoadedOnceRef.current) return;
            if (document.hidden) return;
            if (document.visibilityState === "visible") {
                pullNewPosts();
            }
        };
        const onVis = () => {
            if (!document.hidden && user?.id && hasLoadedOnceRef.current) {
                pullNewPosts();
            }
        };
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onVis);
        return () => {
            window.removeEventListener("focus", onFocus);
            document.removeEventListener("visibilitychange", onVis);
        };
    }, [user?.id, pullNewPosts]);

    useEffect(() => {
        if (!user?.id) return;
        if (realtimeRef.current) supabase.removeChannel(realtimeRef.current);

        const ch = supabase
            .channel("daily-feed-realtime")
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "daily_posts" },
                (payload) => {
                    const newRow = payload.new;
                    if (!newRow) return;
                    if (newRow.user_id === user.id) return;
                    setNewPostsBanner((n) => n + 1);
                    bumpPulse(1);
                }
            )
            .on(
                "postgres_changes",
                { event: "UPDATE", schema: "public", table: "daily_posts" },
                (payload) => {
                    const updated = payload.new;
                    if (!updated) return;
                    setDailyPosts((prev) =>
                        prev.map((p) =>
                            p.id === Number(updated.id)
                                ? {
                                    ...p,
                                    like_count:
                                        typeof updated.like_count === "number"
                                            ? updated.like_count
                                            : p.like_count,
                                    comment_count:
                                        typeof updated.comment_count === "number"
                                            ? updated.comment_count
                                            : p.comment_count,
                                    view_count:
                                        typeof updated.view_count === "number"
                                            ? updated.view_count
                                            : p.view_count,
                                }
                                : p
                        )
                    );
                }
            )
            .on(
                "postgres_changes",
                { event: "DELETE", schema: "public", table: "daily_posts" },
                (payload) => {
                    const oldId = Number(payload.old?.id);
                    if (!oldId) return;
                    setDailyPosts((prev) => prev.filter((p) => p.id !== oldId));
                }
            )
            .subscribe();

        realtimeRef.current = ch;
        return () => {
            supabase.removeChannel(ch);
            realtimeRef.current = null;
        };
    }, [user?.id]);

    useEffect(() => {
        if (!cardRef.current) return;
        const obs = new IntersectionObserver(
            (entries) => {
                entries.forEach((e) => {
                    if (e.isIntersecting) {
                        clearPulse();
                        setNewPostsBanner(0);
                    }
                });
            },
            { threshold: 0.4 }
        );
        obs.observe(cardRef.current);
        return () => obs.disconnect();
    }, []);

    const SEEN_DWELL_MS = 1200;

    useEffect(() => {
        if (!user?.id) return;
        if (observerRef.current) observerRef.current.disconnect();

        observerRef.current = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    const idAttr = entry.target.getAttribute("data-post-id");
                    if (!idAttr) return;
                    const numericId = Number(idAttr);
                    if (!numericId) return;

                    if (!entry.isIntersecting) {
                        const t = seenDwellRef.current.get(numericId);
                        if (t) {
                            clearTimeout(t);
                            seenDwellRef.current.delete(numericId);
                        }
                        return;
                    }

                    if (!viewedRef.current.has(numericId)) {
                        viewedRef.current.add(numericId);
                        supabase
                            .rpc("record_daily_post_view", { p_post_id: numericId })
                            .then(({ error }) => {
                                if (error) {
                                    viewedRef.current.delete(numericId);
                                    console.warn("View record failed:", error.message);
                                }
                            });
                    }

                    if (seenDwellRef.current.has(numericId)) return;
                    const timer = setTimeout(() => {
                        seenDwellRef.current.delete(numericId);
                        setSeenPostIds((prev) => {
                            if (prev.has(numericId)) return prev;
                            const next = new Set(prev);
                            next.add(numericId);
                            saveSeenSet(user.id, next);
                            return next;
                        });
                    }, SEEN_DWELL_MS);
                    seenDwellRef.current.set(numericId, timer);
                });
            },
            { threshold: 0.5 }
        );

        return () => {
            observerRef.current?.disconnect();
            seenDwellRef.current.forEach((t) => clearTimeout(t));
            seenDwellRef.current.clear();
        };
    }, [user?.id]);

    const setPostRef = useCallback((el: HTMLDivElement | null) => {
        if (!el) return;
        if (!observerRef.current) return;
        observerRef.current.observe(el);
    }, []);

    const handleToggleLike = useCallback(async (postId: number, currentlyLiked: boolean) => {
        if (!user?.id) {
            toast.error("Sign in to like posts");
            return;
        }
        const idNum = Number(postId);
        if (pendingLikesRef.current.has(idNum)) return;
        pendingLikesRef.current.add(idNum);

        const delta = currentlyLiked ? -1 : 1;
        setDailyPosts((prev) =>
            prev.map((p) =>
                p.id === idNum
                    ? {
                        ...p,
                        liked_by_me: !currentlyLiked,
                        like_count: Math.max((p.like_count || 0) + delta, 0),
                    }
                    : p
            )
        );

        try {
            const { data: nowLiked, error } = await supabase.rpc("toggle_daily_post_like", {
                p_post_id: idNum,
            });
            if (error) throw error;

            if (Boolean(nowLiked) !== !currentlyLiked) {
                setDailyPosts((prev) =>
                    prev.map((p) =>
                        p.id === idNum ? { ...p, liked_by_me: Boolean(nowLiked) } : p
                    )
                );
            }
        } catch (err) {
            console.error("Like toggle failed:", err);
            setDailyPosts((prev) =>
                prev.map((p) =>
                    p.id === idNum
                        ? {
                            ...p,
                            liked_by_me: currentlyLiked,
                            like_count: Math.max((p.like_count || 0) - delta, 0),
                        }
                        : p
                )
            );
            toast.error("Couldn't update like");
        } finally {
            pendingLikesRef.current.delete(idNum);
        }
    }, [user?.id]);

    const handlePost = async () => {
        if (!dailyContent.trim() && !dailyImage) {
            toast.error("Cannot post empty content", {
                description: "Please write something or attach an image before posting.",
            });
            return;
        }

        setUploading(true);
        try {
            let image_url: string | null = null;
            if (dailyImage) {
                image_url = await uploadToCloudinary(dailyImage);
            }

            const isForever = dailyDuration === "forever";

            const { data: post, error: insertError } = await supabase
                .from("daily_posts")
                .insert({
                    user_id: user!.id,
                    content: dailyContent,
                    image_url,
                    duration: dailyDuration,
                    is_forever: isForever,
                })
                .select()
                .single();

            if (insertError) throw insertError;

            const postWithProfile = {
                ...post,
                like_count: 0,
                comment_count: 0,
                view_count: 0,
                liked_by_me: false,
                is_forever: isForever,
                expires_at: isForever ? null : post.expires_at,
                profiles: {
                    username: profileData?.username || "You",
                    name: profileData?.name || "You",
                    avatar_url: profileData?.avatar_url || null,
                    institution: profileData?.institution || "N/A",
                    county: profileData?.county || "N/A",
                },
            };

            setDailyPosts((prev) => [postWithProfile, ...prev]);
            latestCreatedAtRef.current = post.created_at || new Date().toISOString();
            setDailyContent("");
            setDailyImage(null);
            setIsOpen(false);
            setFilter("mine");
            toast.success("Posted successfully!", {
                description: "Your status has been shared.",
            });
        } catch (err) {
            console.error("Error posting:", err);
            toast.error("Upload failed", {
                description: "Could not save your post. Please check your connection.",
            });
        } finally {
            setUploading(false);
        }
    };

    const handleDeletePost = useCallback(async (postId: number, postUserId: string) => {
        if (user?.id !== postUserId) {
            toast.error("Permission denied", {
                description: "You can only delete your own posts",
            });
            return;
        }
        if (!confirm("Are you sure you want to delete this post?")) return;

        const prev = dailyPosts;
        setDailyPosts((p) => p.filter((x) => x.id !== postId));

        const { error } = await supabase.from("daily_posts").delete().eq("id", postId);
        if (error) {
            toast.error("Error", { description: "Could not delete the post." });
            setDailyPosts(prev);
            return;
        }
        toast.success("Deleted", { description: "Your post was successfully deleted." });
    }, [user?.id, dailyPosts]);

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            setImageToCrop(reader.result as string);
            setShowCropModal(true);
        };
        reader.readAsDataURL(file);
    };

    const handleCropComplete = async () => {
        if (imageToCrop && croppedAreaPixels) {
            try {
                const croppedFile = await getCroppedImg(imageToCrop, croppedAreaPixels);
                setDailyImage(croppedFile);
                setShowCropModal(false);
                setImageToCrop(null);
                toast.success("Image cropped successfully!");
            } catch (e) {
                console.error("Crop error:", e);
                toast.error("Failed to crop image");
            }
        }
    };

    const handleCommentCountChange = useCallback((postId: number, delta: number) => {
        setDailyPosts((prev) =>
            prev.map((p) =>
                p.id === postId
                    ? { ...p, comment_count: Math.max(0, (p.comment_count || 0) + delta) }
                    : p
            )
        );
    }, []);

    const handleDurationChange = useCallback(async (post: any, newDuration: string) => {
        if (!user?.id) return;
        if (post.user_id !== user.id) return;
        if (newDuration === post.duration) {
            setEditingDurationPostId(null);
            return;
        }

        setSavingDuration(true);
        const prevPosts = dailyPosts;
        const isForever = newDuration === "forever";

        setDailyPosts((prev) =>
            prev.map((p) => {
                if (p.id !== post.id) return p;
                let newExpiresAt = null;
                if (!isForever) {
                    const base = new Date(p.created_at).getTime();
                    const ms = {
                        "24h": 24 * 60 * 60 * 1000,
                        "1w": 7 * 24 * 60 * 60 * 1000,
                        "1m": 30 * 24 * 60 * 60 * 1000,
                        "3m": 90 * 24 * 60 * 60 * 1000,
                    }[newDuration] || 24 * 60 * 60 * 1000;
                    newExpiresAt = new Date(base + ms).toISOString();
                }
                return {
                    ...p,
                    duration: newDuration,
                    is_forever: isForever,
                    expires_at: newExpiresAt,
                };
            })
        );

        try {
            const { error } = await supabase
                .from("daily_posts")
                .update({ duration: newDuration, is_forever: isForever })
                .eq("id", post.id)
                .eq("user_id", user.id);

            if (error) throw error;

            toast.success("Duration updated", {
                description: isForever
                    ? "This post will stay forever."
                    : `Post will now expire in ${prettyDuration(newDuration)}.`,
            });
            setEditingDurationPostId(null);
        } catch (err) {
            console.error("Duration update failed:", err);
            toast.error("Couldn't update duration");
            setDailyPosts(prevPosts);
        } finally {
            setSavingDuration(false);
        }
    }, [user?.id, dailyPosts]);

    const mine = useMemo(
        () => dailyPosts.filter((p) => p.user_id === user?.id),
        [dailyPosts, user?.id]
    );
    const others = useMemo(
        () => dailyPosts.filter((p) => p.user_id !== user?.id),
        [dailyPosts, user?.id]
    );
    const unseenOthers = useMemo(
        () => others.filter((p) => !seenSnapshotRef.current.has(p.id)),
        [others]
    );
    const seenOthers = useMemo(
        () => others.filter((p) => seenSnapshotRef.current.has(p.id)),
        [others]
    );
    const likedPosts = useMemo(
        () => dailyPosts.filter((p) => p.liked_by_me),
        [dailyPosts]
    );
    const withImage = useMemo(
        () => dailyPosts.filter((p) => !!p.image_url),
        [dailyPosts]
    );
    const withComments = useMemo(
        () => dailyPosts.filter((p) => (p.comment_count || 0) > 0),
        [dailyPosts]
    );

    const counts = useMemo(
        () => ({
            all: dailyPosts.length,
            mine: mine.length,
            unseen: unseenOthers.length,
            seen: seenOthers.length,
            liked: likedPosts.length,
            with_image: withImage.length,
            with_comments: withComments.length,
        }),
        [
            dailyPosts.length,
            mine.length,
            unseenOthers.length,
            seenOthers.length,
            likedPosts.length,
            withImage.length,
            withComments.length,
        ]
    );

    const visiblePosts = useMemo(() => {
        switch (filter) {
            case "mine":
                return mine;
            case "unseen":
                return unseenOthers;
            case "seen":
                return seenOthers;
            case "liked":
                return likedPosts;
            case "with_image":
                return withImage;
            case "with_comments":
                return withComments;
            case "all":
            default:
                if (showSeen) return others;
                return unseenOthers;
        }
    }, [
        filter,
        showSeen,
        mine,
        others,
        unseenOthers,
        seenOthers,
        likedPosts,
        withImage,
        withComments,
    ]);

    const hiddenOtherCount = useMemo(
        () => others.filter((p) => seenPostIds.has(p.id)).length,
        [others, seenPostIds]
    );

    const emptyCopy = useMemo(() => {
        switch (filter) {
            case "mine":
                return {
                    title: "No posts from you yet",
                    body: "Share an update above and it'll appear here.",
                };
            case "unseen":
                return {
                    title: "You're all caught up",
                    body: "You've seen everything new from others. Your own posts stay here for you to manage.",
                };
            case "seen":
                return {
                    title: "Nothing seen yet",
                    body: "Posts you've already read from others will show up here.",
                };
            case "liked":
                return {
                    title: "No liked posts",
                    body: "Tap the heart on posts you want to keep handy.",
                };
            case "with_image":
                return {
                    title: "No image posts",
                    body: "Posts with photos will collect here.",
                };
            case "with_comments":
                return {
                    title: "No conversations yet",
                    body: "Posts with comments will show up here.",
                };
            case "all":
            default:
                if (hiddenOtherCount > 0) {
                    return {
                        title: "You're all caught up",
                        body: "You've seen everything new from others. Tap “+ seen” to revisit them, or open “Mine” to see your own posts.",
                    };
                }
                return {
                    title: "The pulse is quiet",
                    body: "No posts from others yet. Tap “Mine” to see your own posts, or share something new above.",
                };
        }
    }, [filter, hiddenOtherCount]);

    return (
        <>
            <Card
                ref={cardRef}
                className="w-full border-0 bg-card sm:bg-transparent shadow-sm sm:shadow-none rounded-xl sm:rounded-none overflow-hidden sm:overflow-visible"
            >
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-amber-500" />
                            <CardTitle className="text-xl tracking-tight dark:text-white">
                                Community Pulse
                            </CardTitle>
                        </div>
                        <button
                            onClick={handleManualRefresh}
                            disabled={refreshing}
                            className="inline-flex items-center px-2.5 py-1.5 rounded-full text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-50 disabled:cursor-not-allowed transition"
                        >
                            {refreshing ? "Refreshing..." : "Refresh"}
                        </button>
                    </div>
                </CardHeader>

                <CardContent className="p-0">
                    <div className="space-y-4">
                        {/* Composer */}
                        <div className="px-4 sm:px-0 sm:max-w-[680px] sm:mx-auto">
                            <div
                                onClick={() => setIsOpen(!isOpen)}
                                className={`flex items-center justify-between p-4 cursor-pointer rounded-2xl border transition-all ${isOpen
                                    ? "bg-slate-50 dark:bg-muted/30 border-0"
                                    : "bg-white dark:bg-slate-800 border-0 hover:border-blue-500/30"
                                    }`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
                                        {myAvatarUrl ? (
                                            <img
                                                src={myAvatarUrl}
                                                alt="avatar"
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <User className="w-4 h-4 text-slate-500" />
                                        )}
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
                                                <Select
                                                    value={dailyDuration}
                                                    onValueChange={setDailyDuration}
                                                >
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
                                                onChange={handleImageUpload}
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
                                            onClick={handlePost}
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

                                    {dailyImage && (
                                        <div className="relative mt-2 w-24 h-24 group">
                                            <img
                                                src={URL.createObjectURL(dailyImage)}
                                                className="w-full h-full object-cover rounded-xl border-0 shadow-md"
                                                alt="Preview"
                                            />
                                            <button
                                                onClick={() => setDailyImage(null)}
                                                className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full shadow-lg"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        </div>

                        {/* New posts banner */}
                        <AnimatePresence>
                            {newPostsBanner > 0 && (
                                <motion.div
                                    initial={{ opacity: 0, y: -10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    className="px-4 sm:px-0 sm:max-w-[680px] sm:mx-auto"
                                >
                                    <button
                                        onClick={handleManualRefresh}
                                        className="w-full py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg"
                                    >
                                        <Sparkles className="w-3.5 h-3.5" />
                                        {newPostsBanner} new post{newPostsBanner === 1 ? "" : "s"} —
                                        tap to refresh
                                    </button>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* Filter bar */}
                        <FeedFilterBar
                            filter={filter}
                            setFilter={setFilter}
                            counts={counts as any}
                            hiddenOtherCount={hiddenOtherCount}
                            showSeen={showSeen}
                            setShowSeen={setShowSeen}
                        />

                        {/* Feed */}
                        <div className="space-y-4">
                            {loading ? (
                                <div className="space-y-4">
                                    <PostSkeleton hasImage />
                                    <PostSkeleton hasImage />
                                    <PostSkeleton hasImage={false} />
                                    <PostSkeleton hasImage />
                                </div>
                            ) : visiblePosts.length > 0 ? (
                                visiblePosts.map((post) => (
                                    <PostCard
                                        key={post.id}
                                        post={post}
                                        index={0}
                                        isMine={user?.id === post.user_id}
                                        openProfileId={openProfileId}
                                        editingDurationPostId={editingDurationPostId}
                                        savingDuration={savingDuration}
                                        setPostRef={setPostRef}
                                        setOpenProfileId={setOpenProfileId}
                                        setCommentsForPost={setCommentsForPost}
                                        setFullscreenImage={setFullscreenImage}
                                        setEditingDurationPostId={setEditingDurationPostId}
                                        handleToggleLike={handleToggleLike}
                                        handleDeletePost={handleDeletePost}
                                        handleDurationChange={handleDurationChange}
                                    />
                                ))
                            ) : !isOnline ? (
                                <div className="w-full py-10">
                                    <div className="flex flex-col items-center text-center px-6 max-w-sm mx-auto">
                                        <div className="w-40 h-40 sm:w-52 sm:h-52 shrink-0">
                                            <OfflineLottie />
                                        </div>
                                        <p className="mt-4 font-semibold text-slate-700 dark:text-slate-300">
                                            You're offline
                                        </p>
                                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                            Community Pulse needs a connection. Posts you already loaded will stay visible.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="w-full py-10">
                                    <div className="flex flex-col items-center text-center px-6 max-w-sm mx-auto">
                                        <div className="w-32 h-32 sm:w-40 sm:h-40 shrink-0 opacity-80">
                                            <CreatePostLottie />
                                        </div>
                                        <p className="mt-4 font-semibold text-slate-700 dark:text-slate-300">
                                            {emptyCopy.title}
                                        </p>
                                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                                            {emptyCopy.body}
                                        </p>
                                        {filter === "all" && counts.mine > 0 && (
                                            <button
                                                onClick={() => setFilter("mine")}
                                                className="mt-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold bg-blue-600 text-white hover:bg-blue-700 transition"
                                            >
                                                View my {counts.mine} post{counts.mine === 1 ? "" : "s"}
                                            </button>
                                        )}
                                        {filter !== "all" && (
                                            <button
                                                onClick={() => setFilter("all")}
                                                className="mt-4 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition"
                                            >
                                                Clear filter
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>

            <AnimatePresence>
                {commentsForPost && (
                    <CommentsDrawer
                        post={commentsForPost}
                        onClose={() => setCommentsForPost(null)}
                        currentUser={user}
                        currentProfile={profileData}
                        onCountChange={handleCommentCountChange}
                    />
                )}
            </AnimatePresence>

            <AnimatePresence>
                {showCropModal && imageToCrop && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[110] bg-black/80 flex items-center justify-center p-0"
                    >
                        <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-muted/30 p-4 shadow-2xl">
                            <div className="relative h-80 w-full rounded-2xl overflow-hidden bg-black">
                                <Cropper
                                    image={imageToCrop}
                                    crop={crop}
                                    zoom={zoom}
                                    aspect={1}
                                    onCropChange={setCrop}
                                    onZoomChange={setZoom}
                                    onCropComplete={(_, croppedPixels) =>
                                        setCroppedAreaPixels(croppedPixels)
                                    }
                                />
                            </div>
                            <div className="mt-4 space-y-4">
                                <input
                                    type="range"
                                    min={1}
                                    max={3}
                                    step={0.1}
                                    value={zoom}
                                    onChange={(e) => setZoom(Number(e.target.value))}
                                    className="w-full"
                                />
                                <div className="flex justify-end gap-3">
                                    <Button
                                        variant="ghost"
                                        onClick={() => {
                                            setShowCropModal(false);
                                            setImageToCrop(null);
                                        }}
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        onClick={handleCropComplete}
                                        className="bg-blue-600 hover:bg-blue-700"
                                    >
                                        Done Cropping
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {typeof document !== "undefined" &&
                createPortal(
                    <AnimatePresence>
                        {fullscreenImage && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="fixed inset-0 z-[2147483647] bg-black flex items-center justify-center"
                                onClick={() => setFullscreenImage(null)}
                            >
                                <img
                                    src={fullscreenImage}
                                    className="max-w-full max-h-full object-contain"
                                    alt="fullscreen"
                                />
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setFullscreenImage(null);
                                    }}
                                    className="absolute top-6 right-6 z-[2147483647] text-white p-2 hover:bg-white/10 rounded-full"
                                >
                                    <X className="w-8 h-8" />
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>,
                    document.body
                )}
        </>
    );
}