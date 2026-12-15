// src/pages/Resources.tsx
//
// Thin orchestrator. Child components live in src/components/resources/.
// Upload path (Cloudinary) UNCHANGED — pending product-owner A/B decision.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GlobalLoader } from "@/components/GlobalLoader";
import { TermsButton } from "@/components/ui/TermsButton";
import { CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CenteredModal } from "@/components/ui/CenteredModal";
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  FileText,
  Info,
  Layers,
  Search,
  UploadCloud,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { useSubscription } from "@/hooks/useSubscription";
import { playSound } from "@/lib/soundManager";
import { supabase } from "@/lib/supabaseClient";
import OfflineLottie from "@/components/OfflineLottie";
import { UnitPics } from "@/components/deco/UnitPics";
import { UserProfileModal } from "@/components/UserProfileModal";

import { BLOCK_CATEGORIES } from "@/components/resources/types";
import {
  invalidateNotesCache,
  readSelectedCourse,
  writeSelectedCourse,
} from "@/components/resources/cache";
import { useResourcesData } from "@/components/resources/useResourcesData";
import { useFileResolver } from "@/components/resources/useFileResolver";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { SkeletonCard } from "@/components/resources/SkeletonCard";
import { UploadModal, type UploadFormState } from "@/components/resources/UploadModal";
import { PremiumOverlay } from "@/components/resources/PremiumOverlay";
import { DetailsOverlay } from "@/components/resources/DetailsOverlay";
import { FullscreenViewer } from "@/components/resources/FullscreenViewer";

export function Resources() {
  const { isPremium, loading: subscriptionLoading } = useSubscription();
  const navigate = useNavigate();
  const home = useHomeRoute();

  const {
    userId,
    notes,
    setNotes,
    loadingNotes,
    lastSyncFailed,
    likeCounts,
    viewCounts,
    bookmarkedItems,
    toggleLike,
    fetchNotes,
    fetchStats,
    userRole,
  } = useResourcesData();

  const {
    offlineFiles,
    downloadingId,
    handleViewNote,
    handleDownloadNote,
  } = useFileResolver(userId);

  const isTutor = userRole === "tutor";

  // ── local UI state ────────────────────────────────────────────────────
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedBlock, setSelectedBlock] = useState("PTS");
  const [floatingBlockOpen, setFloatingBlockOpen] = useState(false);
  const [showDescription, setShowDescription] = useState(false);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [fullscreenNote, setFullscreenNote] = useState<any>(null);
  const [detailsOverlayNote, setDetailsOverlayNote] = useState<any>(null);
  const [showPremiumOverlay, setShowPremiumOverlay] = useState(false);
  const [selectedNoteForOverlay, setSelectedNoteForOverlay] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [uploaderModalUserId, setUploaderModalUserId] = useState<string | null>(null);

  const [uploadForm, setUploadForm] = useState<UploadFormState>({
    title: "",
    description: "",
    block: "PTS",
    course: "",
    fileType: "pdf",
  });
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const uploadAbortController = useRef<AbortController | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setUploadForm((prev) => ({
      ...prev,
      course: readSelectedCourse(userId),
    }));
  }, [userId]);

  useEffect(() => {
    const checkDark = () =>
      setIsDarkMode(document.documentElement.classList.contains("dark"));
    checkDark();
    const observer = new MutationObserver(checkDark);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      fetchNotes();
      fetchStats();
    };
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [fetchNotes, fetchStats]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenNote(null);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const handleBack = useCallback(() => {
    playSound("tap");
    if (navigator.vibrate) navigator.vibrate(20);
    navigate(home, { replace: true });
  }, [navigate, home]);

  const filteredResources = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return notes.filter((note) => {
      if (q.length > 0) {
        const tokens = q.split(/\s+/).filter(Boolean);
        const haystack = [
          note.title,
          note.description,
          note.course,
          note.unit,
          note.institution,
          note.block,
          note.category,
          note.sub_category,
          note.usage_type,
          Array.isArray(note.tags) ? note.tags.join(" ") : "",
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      }
      if (!showUploadForm || !uploadForm.course) return true;
      return (
        (note.course || "").toUpperCase() === uploadForm.course.toUpperCase()
      );
    });
  }, [notes, searchTerm, showUploadForm, uploadForm.course]);

  const notesToShow = useMemo(() => {
    const isSearching = searchTerm.trim().length > 0;
    if (isSearching) return filteredResources;
    return filteredResources.filter((note) =>
      selectedBlock === "OTHER"
        ? !BLOCK_CATEGORIES.slice(0, 7).some(
          (b) => (note.block || "").toUpperCase() === b.id,
        )
        : (note.block || "").toUpperCase() === selectedBlock,
    );
  }, [filteredResources, selectedBlock, searchTerm]);

  const handleOpenPremium = useCallback((note: any) => {
    setSelectedNoteForOverlay(note);
    setShowPremiumOverlay(true);
  }, []);

  const handleIncrementView = useCallback(
    (noteId: string) => {
      setViewCounts((prev: any) => ({
        ...prev,
        [noteId]: (prev[noteId] || 0) + 1,
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const onView = useCallback(
    (note: any) => {
      handleViewNote(
        note,
        isPremium,
        handleOpenPremium,
        setFullscreenNote,
        handleIncrementView,
      );
    },
    [handleViewNote, isPremium, handleOpenPremium, handleIncrementView],
  );

  const onDownload = useCallback(
    (note: any) => {
      handleDownloadNote(note, isPremium, handleOpenPremium);
    },
    [handleDownloadNote, isPremium, handleOpenPremium],
  );

  const handleDeleteNote = useCallback(
    async (note: any) => {
      if (!confirm("Delete this resource forever?")) return;
      try {
        const storagePath = note.file_url.split("/notes/")[1];
        if (storagePath) {
          await supabase.storage.from("notes").remove([storagePath]);
        }
        await supabase.from("notes").delete().eq("id", note.id);
        setNotes((prev) => prev.filter((n) => n.id !== note.id));
        invalidateNotesCache(userId);
      } catch {
        alert("Failed to delete resource");
      }
    },
    [setNotes, userId],
  );

  const handleCourseChange = useCallback(
    (value: string) => {
      setUploadForm((prev) => ({ ...prev, course: value }));
      writeSelectedCourse(userId, value);
    },
    [userId],
  );

  const uploadBatchResources = useCallback(
    async (filesList: File[]) => {
      if (!filesList.length || !userId) {
        alert("Missing files or user session.");
        return;
      }
      setUploading(true);
      setUploadProgress(0);

      const cloudName = "dpj5vprwf";
      const uploadPreset = "medrae_preset";
      const folderName = "medrae_platform_batch";
      const totalSize = filesList.reduce((s, f) => s + f.size, 0);
      let uploadedSize = 0;

      const uploads = await Promise.all(
        filesList.map(async (fileItem) => {
          uploadAbortController.current = new AbortController();
          const interval = setInterval(() => {
            uploadedSize += fileItem.size * 0.05;
            if (uploadedSize > totalSize) uploadedSize = totalSize;
            setUploadProgress((uploadedSize / totalSize) * 100);
          }, 200);
          try {
            const formData = new FormData();
            formData.append("file", fileItem);
            formData.append("upload_preset", uploadPreset);
            formData.append("folder", folderName);
            const res = await fetch(
              `https://api.cloudinary.com/v1_1/${cloudName}/upload`,
              {
                method: "POST",
                body: formData,
                signal: uploadAbortController.current!.signal,
              },
            );
            clearInterval(interval);
            if (!res.ok) return null;
            const data = await res.json();
            const base = fileItem.name.replace(/\.[^/.]+$/, "");
            return {
              title: base,
              description: uploadForm.description || base,
              block: uploadForm.block,
              course: uploadForm.course,
              file_url: data.secure_url,
              file_type: "pdf",
              uploaded_by: userId,
              is_public: true,
              approved: true,
            };
          } catch {
            clearInterval(interval);
            return null;
          }
        }),
      );

      const valid = uploads.filter((u): u is NonNullable<typeof u> => u !== null);
      if (valid.length > 0) {
        const { data, error } = await supabase
          .from("notes")
          .insert(valid)
          .select();
        if (error) {
          alert("Files uploaded to cloud, but database sync failed.");
        } else {
          alert(
            `Upload successful! ${valid.length} file${valid.length === 1 ? "" : "s"} added.`,
          );
          setNotes((prev) => [...(data || []), ...prev]);
          invalidateNotesCache(userId);
          setUploadForm({
            title: "",
            description: "",
            block: "PTS",
            course: readSelectedCourse(userId),
            fileType: "pdf",
          });
          setStagedFiles([]);
          setShowUploadForm(false);
        }
      }
      setUploading(false);
      setTimeout(() => setUploadProgress(null), 1000);
    },
    [userId, uploadForm, setNotes],
  );

  const handleCancelUpload = useCallback(() => {
    uploadAbortController.current?.abort();
    setUploading(false);
    setUploadProgress(null);
    setStagedFiles([]);
    alert("Upload process terminated.");
  }, []);

  if (subscriptionLoading) {
    return (
      <div className="h-[100dvh] w-full flex flex-col bg-background overflow-hidden">
        <header className="flex-shrink-0 w-full flex items-center gap-3 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-gray-100 dark:border-gray-800 bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80 z-30 safe-top">
          <button
            onClick={handleBack}
            aria-label="Go back"
            className="flex items-center justify-center h-10 w-10 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-all touch-manipulation"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-gray-900 dark:text-white truncate">
              Notes &amp; Resources
            </h1>
            <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 truncate">
              Loading your library…
            </p>
          </div>
        </header>
        <div className="flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center">
          <GlobalLoader />
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="h-[100dvh] w-full flex flex-col bg-background overflow-hidden">
        <header className="flex-shrink-0 w-full flex items-center gap-3 px-3 sm:px-6 pt-3 py-2.5 sm:py-3 border-b border-gray-100 dark:border-gray-800 bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80 z-30 safe-top">
          <button
            onClick={handleBack}
            aria-label="Go back"
            className="flex items-center justify-center h-10 w-10 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 active:scale-95 transition-all touch-manipulation"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-gray-900 dark:text-white truncate">
              Nursing Notes &amp; <span className="text-blue-600">Resources</span>
            </h1>
          </div>
        </header>

        <div
          ref={contentRef}
          className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden no-scrollbar overscroll-contain"
        >
          <div className="w-full mx-auto max-w-7xl px-0 sm:px-4 md:px-6 lg:px-8 py-0 sm:py-4 md:py-6 pb-24 safe-bottom">
            <div className="relative overflow-hidden transition-all rounded-none sm:rounded-xl border-0 bg-transparent dark:bg-transparent mx-0">
              <div className="absolute top-0 left-0 w-full h-1.5" />

              <CardContent className="space-y-4 md:space-y-6 px-3 sm:px-4 md:px-0 pb-4 pt-2 md:pb-6">
                {(!isOnline || lastSyncFailed) && (
                  <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/40 border-0 text-amber-800 dark:text-amber-300 text-xs md:text-sm font-semibold px-3 py-2 rounded-xl mx-2 md:mx-0">
                    <Info className="w-4 h-4 shrink-0" />
                    <span className="flex-1">
                      {isOnline
                        ? "Couldn't reach server — showing cached content."
                        : "You're offline — showing cached content. Will refresh when back online."}
                    </span>
                    <button
                      onClick={() => {
                        fetchNotes();
                        fetchStats();
                      }}
                      className="underline underline-offset-2 hover:no-underline whitespace-nowrap"
                    >
                      Retry
                    </button>
                  </div>
                )}

                <div className="bg-gray-50/80 dark:bg-gray-900/50 rounded-xl p-3 md:p-5 border-0 mx-0">
                  <div className="text-gray-600 dark:text-gray-400 text-xs md:text-sm leading-relaxed font-medium">
                    <p>
                      Access a wide range of study materials and academic references.
                      Organized to align closely with the curriculum used in most Kenyan institutions.
                      {!showDescription && (
                        <button
                          onClick={() => setShowDescription(true)}
                          className="text-blue-600 dark:text-blue-400 font-bold ml-1 hover:underline underline-offset-4"
                        >
                          ... Read more
                        </button>
                      )}
                    </p>
                    {showDescription && (
                      <div className="pt-3 md:pt-4 space-y-3 mt-3 border-0">
                        <p className="text-xs md:text-sm">
                          This ensures diverse, high-quality content to support your learning,
                          research, and personal note uploads. While some notes may appear mixed,
                          they cover core blocks and semesters comprehensively.
                        </p>
                        <div className="flex items-center gap-2 text-[10px] md:text-[11px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/30 px-3 py-2 rounded-xl">
                          <Info className="w-3 h-3 md:w-4 md:h-4" /> Curriculum-aligned study references
                        </div>
                        <button
                          onClick={() => setShowDescription(false)}
                          className="text-[10px] md:text-xs font-bold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 underline mt-2"
                        >
                          Show less
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 md:gap-3 px-0 md:px-0">
                  <div className="relative flex-1 group">
                    <Search className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 h-4 w-4 md:h-5 md:w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
                    <Input
                      placeholder="Search by topic, unit, course, institution..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-10 md:h-12 pl-9 md:pl-12 pr-3 md:pr-4 rounded-xl md:rounded-2xl bg-gray-100 dark:bg-gray-900 border-none text-gray-900 dark:text-white placeholder-gray-400 font-medium focus:ring-2 focus:ring-blue-500/50 transition-all outline-none text-sm md:text-base"
                    />
                  </div>
                  <Button
                    onClick={() => setShowUploadForm(!showUploadForm)}
                    disabled={!isOnline}
                    className={`h-10 md:h-12 px-4 md:px-6 rounded-xl font-bold transition-all flex items-center gap-2 shadow-lg active:scale-95 text-sm md:text-base disabled:opacity-50 disabled:active:scale-100 ${showUploadForm
                      ? "bg-red-50 text-red-600 hover:bg-red-100 border-0 dark:bg-red-900/20 dark:border-red-900/30 shadow-none"
                      : "bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-200 dark:shadow-none"
                      }`}
                  >
                    {showUploadForm ? (
                      <>
                        <X className="w-4 h-4" /> Cancel
                      </>
                    ) : (
                      <>
                        <UploadCloud className="w-4 h-4" /> New
                      </>
                    )}
                  </Button>
                </div>

                <UploadModal
                  open={showUploadForm}
                  onClose={() => setShowUploadForm(false)}
                  form={uploadForm}
                  setForm={setUploadForm}
                  stagedFiles={stagedFiles}
                  setStagedFiles={setStagedFiles}
                  uploading={uploading}
                  uploadProgress={uploadProgress}
                  onSubmit={uploadBatchResources}
                  onCancelUpload={handleCancelUpload}
                  onCourseChange={handleCourseChange}
                />

                <div className="relative mt-4 md:mt-6 w-full flex justify-center px-0 sm:px-0">
                  <Button
                    onClick={() => setFloatingBlockOpen(!floatingBlockOpen)}
                    className={`relative z-40 h-10 md:h-12 px-4 md:px-6 rounded-xl transition-all duration-300 flex items-center gap-2 md:gap-3 w-full sm:w-auto shadow-lg active:scale-95 text-sm md:text-base ${floatingBlockOpen
                      ? "bg-blue-600 text-white shadow-blue-200 dark:shadow-none"
                      : "bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 border-0 hover:border-blue-500"
                      }`}
                  >
                    <div
                      className={`p-1 md:p-1.5 rounded-lg transition-colors ${floatingBlockOpen
                        ? "bg-white/20"
                        : "bg-blue-50 dark:bg-blue-900/30"
                        }`}
                    >
                      <Layers
                        className={`w-4 h-4 md:w-5 md:h-5 ${floatingBlockOpen ? "text-white" : "text-blue-600"
                          }`}
                      />
                    </div>
                    <div className="flex flex-col items-start leading-none">
                      <span className="text-[8px] md:text-[10px] font-bold uppercase tracking-widest opacity-60">
                        Category
                      </span>
                      <span className="text-xs md:text-sm font-bold truncate max-w-[150px] md:max-w-[200px]">
                        {BLOCK_CATEGORIES.find((c) => c.id === selectedBlock)
                          ?.name || "Select Block / Semester"}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-3 h-3 md:w-4 md:h-4 ml-1 md:ml-2 transition-transform duration-300 ${floatingBlockOpen ? "rotate-180" : ""
                        }`}
                    />
                  </Button>

                  <CenteredModal
                    open={floatingBlockOpen}
                    onClose={() => setFloatingBlockOpen(false)}
                    title="Select block"
                    subtitle="Filter resources by your current semester or level"
                    maxWidthClass="max-w-md"
                    maxHeight="80vh"
                  >
                    <div className="px-3 pb-4 space-y-1">
                      {BLOCK_CATEGORIES.map((cat) => {
                        const isActive = selectedBlock === cat.id;
                        return (
                          <button
                            key={cat.id}
                            onClick={() => {
                              setSelectedBlock(cat.id);
                              setFloatingBlockOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-3 rounded-xl transition-colors active:scale-[0.99] ${isActive
                              ? "bg-blue-50 dark:bg-blue-400/10 text-blue-700 dark:text-blue-400"
                              : "text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#0d1117]"
                              }`}
                            style={{ touchAction: "manipulation" }}
                          >
                            <span
                              className={`text-[12px] font-bold ${isActive ? "translate-x-0.5" : ""
                                } transition-transform`}
                            >
                              {cat.name}
                            </span>
                            {isActive ? (
                              <CheckCircle2 className="h-4 w-4 fill-current shrink-0" />
                            ) : (
                              <span className="h-4 w-4 rounded-full border-2 border-slate-200 dark:border-white/[0.08] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </CenteredModal>
                </div>

                <div className="space-y-3 md:space-y-4 mt-2 md:mt-4 px-0 sm:px-0">
                  {(() => {
                    const isSearching = searchTerm.trim().length > 0;
                    const headerLabel = isSearching
                      ? `Search results for "${searchTerm}"`
                      : BLOCK_CATEGORIES.find((c) => c.id === selectedBlock)
                        ?.name?.split("/")
                        .pop();

                    return (
                      <>
                        <h2 className="text-lg md:text-2xl font-bold mb-3 md:mb-4 text-center px-2 md:px-0">
                          {headerLabel}
                        </h2>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3 md:gap-4 w-full">
                          {loadingNotes ? (
                            Array.from({ length: 6 }).map((_, i) => (
                              <SkeletonCard key={i} />
                            ))
                          ) : notesToShow.length > 0 ? (
                            notesToShow.map((note, index) => (
                              <React.Fragment key={note.id}>
                                <ResourceCard
                                  note={note}
                                  index={index}
                                  isPremium={isPremium}
                                  uploadingId={downloadingId}
                                  isOfflineCached={offlineFiles.includes(note.id)}
                                  viewCount={viewCounts[note.id] || 0}
                                  likeCount={likeCounts[note.id] || 0}
                                  isLiked={bookmarkedItems.includes(note.id)}
                                  isOwner={userId === note.uploaded_by}
                                  searchTerm={searchTerm}
                                  onOpenDetails={setDetailsOverlayNote}
                                  onOpenUploader={setUploaderModalUserId}
                                  onView={onView}
                                  onDownload={onDownload}
                                  onToggleLike={toggleLike}
                                  onDelete={handleDeleteNote}
                                />
                                <UnitPics position={index + 1} />
                              </React.Fragment>
                            ))
                          ) : !isOnline ? (
                            <div className="col-span-full flex flex-col items-center justify-center py-12 px-6">
                              <div className="w-40 h-40 sm:w-52 sm:h-52 shrink-0">
                                <OfflineLottie />
                              </div>
                              <CardTitle className="mt-4 text-base md:text-lg text-muted-foreground">
                                You're offline
                              </CardTitle>
                              <CardDescription className="text-xs md:text-sm max-w-sm text-center">
                                Notes &amp; Resources need a connection to load. Any downloads you saved earlier are still available offline.
                              </CardDescription>
                            </div>
                          ) : isSearching ? (
                            <div className="col-span-full flex flex-col items-center justify-center py-12 px-6">
                              <Search className="w-8 h-8 text-gray-400 mb-3" />
                              <CardTitle className="text-base md:text-lg text-muted-foreground">
                                No matches for "{searchTerm}"
                              </CardTitle>
                              <CardDescription className="text-xs md:text-sm">
                                Try a different keyword or clear the search.
                              </CardDescription>
                            </div>
                          ) : lastSyncFailed ? (
                            <div className="col-span-full flex flex-col items-center justify-center py-12 px-6">
                              <Info className="w-8 h-8 text-amber-500 mb-3" />
                              <CardTitle className="text-base md:text-lg text-muted-foreground">
                                Couldn't reach the server
                              </CardTitle>
                              <CardDescription className="text-xs md:text-sm mb-3">
                                Showing what we have cached.
                              </CardDescription>
                              <Button
                                size="sm"
                                onClick={() => {
                                  fetchNotes();
                                  fetchStats();
                                }}
                              >
                                Retry
                              </Button>
                            </div>
                          ) : notes.length === 0 ? (
                            <div className="col-span-full flex flex-col items-center justify-center py-12 px-6">
                              <FileText className="w-8 h-8 text-gray-400 mb-3" />
                              <CardTitle className="text-base md:text-lg text-muted-foreground">
                                No resources yet
                              </CardTitle>
                              <CardDescription className="text-xs md:text-sm">
                                Be the first to upload study material for this block.
                              </CardDescription>
                            </div>
                          ) : (
                            <div className="col-span-full flex flex-col items-center justify-center py-12 px-6">
                              <Layers className="w-8 h-8 text-gray-400 mb-3" />
                              <CardTitle className="text-base md:text-lg text-muted-foreground">
                                Nothing in this block yet
                              </CardTitle>
                              <CardDescription className="text-xs md:text-sm">
                                Try a different category or use the search bar above to search across all blocks.
                              </CardDescription>
                            </div>
                          )}
                        </div>
                        <TermsButton />
                      </>
                    );
                  })()}
                </div>
              </CardContent>
            </div>
          </div>
        </div>
      </div>

      <FullscreenViewer
        note={fullscreenNote}
        onClose={() => setFullscreenNote(null)}
        isDarkMode={isDarkMode}
      />

      <PremiumOverlay
        open={showPremiumOverlay}
        onClose={() => setShowPremiumOverlay(false)}
        isTutor={isTutor}
        noteTitle={selectedNoteForOverlay?.title}
      />

      <DetailsOverlay
        note={detailsOverlayNote}
        onClose={() => setDetailsOverlayNote(null)}
        isPremium={isPremium}
        isBusy={downloadingId === detailsOverlayNote?.id}
        viewCount={
          detailsOverlayNote ? viewCounts[detailsOverlayNote.id] || 0 : 0
        }
        likeCount={
          detailsOverlayNote ? likeCounts[detailsOverlayNote.id] || 0 : 0
        }
        isLiked={
          detailsOverlayNote
            ? bookmarkedItems.includes(detailsOverlayNote.id)
            : false
        }
        isOfflineCached={
          detailsOverlayNote
            ? offlineFiles.includes(detailsOverlayNote.id)
            : false
        }
        onView={onView}
        onDownload={onDownload}
        onToggleLike={toggleLike}
      />

      {/* Uploader profile modal — opened when the user taps an uploader's
          avatar on any card. Same component used elsewhere in the app. */}
      <UserProfileModal
        userId={uploaderModalUserId}
        onClose={() => setUploaderModalUserId(null)}
      />
    </>
  );
}