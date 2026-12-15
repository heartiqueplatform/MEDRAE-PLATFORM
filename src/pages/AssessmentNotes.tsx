// src/pages/AssessmentNotes.tsx
//
// Thin orchestrator. Child components live in src/components/assessment-notes/.
// Upload path (Cloudinary) UNCHANGED — pending product-owner A/B decision.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GlobalLoader } from "@/components/GlobalLoader";
import { CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChevronLeft,
  Info,
  Search,
  UploadCloud,
  GraduationCap,
} from "lucide-react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { useNavigate } from "react-router-dom";
import { useHomeRoute } from "@/hooks/useHomeRoute";
import { useSubscription } from "@/hooks/useSubscription";
import { playSound } from "@/lib/soundManager";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthProvider";
import { UnitPics } from "@/components/deco/UnitPics";
import { UserProfileModal } from "@/components/UserProfileModal";

import { SECTIONS } from "@/components/assessment-notes/types";
import { invalidateNotesCache } from "@/components/assessment-notes/cache";
import { useAssessmentData } from "@/components/assessment-notes/useAssessmentData";
import { useAssessmentFileResolver } from "@/components/assessment-notes/useAssessmentFileResolver";
import { AssessmentNoteCard } from "@/components/assessment-notes/AssessmentNoteCard";
import { SkeletonCard } from "@/components/assessment-notes/SkeletonCard";
import { UploadModal } from "@/components/assessment-notes/UploadModal";
import { PremiumOverlay } from "@/components/assessment-notes/PremiumOverlay";
import { DetailsOverlay } from "@/components/assessment-notes/DetailsOverlay";
import { FullscreenViewer } from "@/components/assessment-notes/FullscreenViewer";

export default function AssessmentNotes() {
  const { isPremium, loading: subscriptionLoading } = useSubscription();
  const navigate = useNavigate();
  const home = useHomeRoute();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const {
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
  } = useAssessmentData();

  const {
    offlineFiles,
    downloadingId,
    handleViewNote,
    handleDownloadNote,
  } = useAssessmentFileResolver(userId);

  const [isTutor, setIsTutor] = useState(false);
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("role")
          .eq("user_id", userId)
          .single();
        if (cancelled || error || !data) return;
        setIsTutor((data as any).role === "tutor");
      } catch {
        /* keep default */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [showDescription, setShowDescription] = useState(false);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [fullscreenNote, setFullscreenNote] = useState<any>(null);
  const [detailsOverlayNote, setDetailsOverlayNote] = useState<any>(null);
  const [showPremiumOverlay, setShowPremiumOverlay] = useState(false);
  const [selectedNoteForOverlay, setSelectedNoteForOverlay] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<string>("");
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>("");
  const [uploaderModalUserId, setUploaderModalUserId] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    setIsDarkMode(mediaQuery.matches);
    const listener = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);
    mediaQuery.addEventListener("change", listener);
    return () => mediaQuery.removeEventListener("change", listener);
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

  const handleBack = useCallback(() => {
    playSound("tap");
    if (navigator.vibrate) navigator.vibrate(20);
    navigate(home, { replace: true });
  }, [navigate, home]);

  const filteredNotes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (q.length === 0) return notes;
    const tokens = q.split(/\s+/).filter(Boolean);
    return notes.filter((note) => {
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
    });
  }, [notes, searchTerm]);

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

  const handleDelete = useCallback(
    async (note: any) => {
      if (!userId) return alert("Login required");
      if (note.uploaded_by !== userId)
        return alert("You can only delete your own uploads");
      if (!confirm("Are you sure you want to delete this record?")) return;
      try {
        const { error: dbErr } = await supabase
          .from("notes")
          .delete()
          .eq("id", note.id);
        if (dbErr) throw dbErr;
        setNotes((prev) => prev.filter((n) => n.id !== note.id));
        invalidateNotesCache(userId);
        alert("Record removed successfully!");
      } catch (err) {
        console.error("Delete error:", err);
        alert("Failed to delete record.");
      }
    },
    [userId, setNotes],
  );

  const handleUpload = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const formData = new FormData(e.currentTarget);
      const file = formData.get("file") as File;
      if (!file || !formData.get("title") || !userId) return;

      setUploading(true);
      setUploadProgress(10);
      try {
        const cloudName = "dpj5vprwf";
        const uploadPreset = "medrae_preset";
        const cloudinaryFormData = new FormData();
        cloudinaryFormData.append("file", file);
        cloudinaryFormData.append("upload_preset", uploadPreset);
        cloudinaryFormData.append("folder", "assessment_notes");

        const response = await fetch(
          `https://api.cloudinary.com/v1_1/${cloudName}/upload`,
          { method: "POST", body: cloudinaryFormData },
        );
        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error.message || "Cloudinary Upload Failed");
        }
        const data = await response.json();
        const file_url = data.secure_url;
        const ext = file.name.split(".").pop();

        const payload = {
          uploaded_by: userId,
          title: formData.get("title"),
          description: formData.get("description"),
          course: formData.get("course"),
          institution: formData.get("institution"),
          unit: formData.get("unit"),
          category: formData.get("category"),
          sub_category: selectedSubcategory,
          block: selectedBlock,
          file_type: ext,
          file_url,
          is_public: true,
          approved: true,
        };

        const { data: dbData, error: insertErr } = await supabase
          .from("notes")
          .insert(payload)
          .select()
          .single();
        if (insertErr) throw insertErr;

        alert("Upload successful!");
        setNotes((prev) => [dbData, ...prev]);
        invalidateNotesCache(userId);
        setShowUploadForm(false);
        setSelectedFile(null);
        setUploadProgress(null);
      } catch (err: any) {
        console.error("Upload process error:", err);
        alert(`Upload failed: ${err.message}`);
      } finally {
        setUploading(false);
        setUploadProgress(null);
      }
    },
    [userId, selectedBlock, selectedSubcategory, setNotes],
  );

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
              Assessment Notes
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
              Assessment <span className="text-blue-600">Notes</span>
            </h1>
            <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-gray-400 truncate">
              Practical guides, case studies, research resources
            </p>
          </div>
          {isTutor && (
            <Badge className="bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200 shrink-0">
              <GraduationCap className="h-3 w-3 mr-1" /> Tutor
            </Badge>
          )}
        </header>

        <div
          ref={contentRef}
          className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden no-scrollbar overscroll-contain"
        >
          <div className="w-full mx-auto max-w-5xl px-3 sm:px-4 md:px-6 py-0 sm:py-4 md:py-6 pb-24 safe-bottom">
            <div className="relative shadow-none transition-all rounded-xl border-0 overflow-hidden bg-white dark:bg-muted/30 mx-0">
              <div className="p-3 md:p-6 pb-2 md:pb-3">
                <div className="text-xs md:text-sm text-muted-foreground pt-1">
                  Access practical guides, case studies, and research resources
                </div>
              </div>
              {(!isOnline || lastSyncFailed) && (
                <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/40 border-0 text-amber-800 dark:text-amber-300 text-xs md:text-sm font-semibold px-3 py-2 rounded-xl">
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
              <div className="p-3 md:p-6 pt-0 md:pt-0 space-y-3 md:space-y-4">
                <div>
                  <p className="text-muted-foreground text-xs md:text-sm leading-relaxed">
                    This page is dedicated to assessment guides, case study guides, and research resources.
                    It brings together universal materials designed to support nursing education across all colleges and training institutions
                    <span
                      className="text-primary font-semibold cursor-pointer ml-1 hover:underline"
                      onClick={() => setShowDescription(!showDescription)}
                    >
                      {showDescription ? " Show less" : " Learn more"}
                    </span>
                  </p>
                  {showDescription && (
                    <div className="mt-2 md:mt-3 text-muted-foreground text-xs md:text-sm leading-relaxed space-y-2">
                      <p>
                        Here, you'll find practical guides, structured case studies, and project references curated to
                        help students prepare effectively, build confidence, and excel both in classroom learning and clinical practice.
                        And note, this does not give you the right to copy-paste it; it only provides a picture to show you what to expect.
                      </p>
                      <p className="text-[10px] md:text-xs italic">
                        Universal nursing assessment resources for all colleges
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2 md:gap-3">
                  <div className="relative flex-1 w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 md:h-4 md:w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by title, description, course, unit, or institution..."
                      className="pl-9 md:pl-10 h-9 md:h-11 rounded-xl text-sm w-full"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <Button
                    variant={showUploadForm ? "destructive" : "default"}
                    onClick={() => setShowUploadForm(!showUploadForm)}
                    disabled={!isOnline}
                    className="rounded-xl font-semibold text-sm h-9 md:h-10 px-3 md:px-4 w-full sm:w-auto flex items-center justify-center gap-1 md:gap-2 disabled:opacity-50 disabled:active:scale-100"
                  >
                    <UploadCloud className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    {showUploadForm ? "Cancel" : "New Upload"}
                  </Button>
                </div>
              </div>
            </div>

            <UploadModal
              open={showUploadForm}
              onClose={() => setShowUploadForm(false)}
              uploading={uploading}
              uploadProgress={uploadProgress}
              selectedFile={selectedFile}
              selectedBlock={selectedBlock}
              selectedSubcategory={selectedSubcategory}
              setSelectedFile={setSelectedFile}
              setSelectedBlock={setSelectedBlock}
              setSelectedSubcategory={setSelectedSubcategory}
              onSubmit={handleUpload}
            />

            <div className="space-y-3 md:space-y-4 px-0">
              {(() => {
                const isSearching = searchTerm.trim().length > 0;

                if (isSearching) {
                  return (
                    <div className="border-0 rounded-xl px-0 md:px-3 bg-card">
                      <div className="py-3 md:py-4">
                        <div className="flex items-center gap-2 px-[4px] md:px-0">
                          <Search className="h-4 w-4 text-muted-foreground" />
                          <span className="text-sm md:text-base font-semibold">
                            Search results for "{searchTerm}"
                          </span>
                          <Badge variant="secondary" className="text-[10px] md:text-xs">
                            {filteredNotes.length}
                          </Badge>
                        </div>
                      </div>

                      <div className="pb-3 md:pb-4">
                        {loadingNotes ? (
                          <div className="grid gap-3 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                            {Array.from({ length: 6 }).map((_, idx) => (
                              <SkeletonCard key={idx} />
                            ))}
                          </div>
                        ) : filteredNotes.length === 0 ? (
                          <div className="col-span-full flex flex-col items-center justify-center py-12 px-6">
                            <Search className="w-8 h-8 text-gray-400 mb-3" />
                            <CardTitle className="text-base md:text-lg text-muted-foreground">
                              No matches for "{searchTerm}"
                            </CardTitle>
                            <CardDescription className="text-xs md:text-sm">
                              Try a different keyword or clear the search.
                            </CardDescription>
                          </div>
                        ) : (
                          <div className="grid gap-3 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2">
                            {filteredNotes.map((note, index) => (
                              <React.Fragment key={note.id}>
                                <AssessmentNoteCard
                                  note={note}
                                  isPremium={isPremium}
                                  downloadingId={downloadingId}
                                  isOfflineCached={offlineFiles.includes(note.id)}
                                  viewCount={viewCounts[note.id] || 0}
                                  likeCount={likeCounts[note.id] || 0}
                                  isLiked={bookmarkedItems.includes(note.id)}
                                  isOwner={userId === note.uploaded_by}
                                  onOpenDetails={setDetailsOverlayNote}
                                  onOpenUploader={setUploaderModalUserId}
                                  onView={onView}
                                  onDownload={onDownload}
                                  onToggleLike={toggleLike}
                                  onDelete={handleDelete}
                                />
                                <UnitPics position={index + 1} />
                              </React.Fragment>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                return SECTIONS.map((section, i) => {
                  const sectionNotes = filteredNotes.filter(
                    (n) => n.block === section.title,
                  );
                  const hasNotes = sectionNotes.length > 0;

                  return (
                    <div key={i} className="border-0 rounded-xl px-0 md:px-3 bg-card">
                      <div className="py-3 md:py-4">
                        <div className="flex items-center gap-2 px-[4px] md:px-0">
                          <span className="text-sm md:text-base font-semibold">
                            {section.title}
                          </span>
                          {hasNotes && (
                            <Badge variant="secondary" className="text-[10px] md:text-xs">
                              {sectionNotes.length}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="pb-3 md:pb-4">
                        <Tabs defaultValue={section.subcategories[0]} className="w-full">
                          <TabsList className="flex flex-wrap gap-1.5 md:gap-2 w-full h-auto bg-transparent px-3 md:px-0 py-1 md:py-0">
                            {section.subcategories.map((sub) => {
                              const subNotesCount = filteredNotes.filter(
                                (n) =>
                                  n.sub_category === sub &&
                                  n.block === section.title,
                              ).length;
                              return (
                                <TabsTrigger
                                  key={sub}
                                  value={sub}
                                  className="text-[10px] md:text-xs whitespace-nowrap data-[state=active]:bg-primary data-[state=active]:text-primary-foreground rounded-lg px-2 md:px-3 py-1 h-7 md:h-8"
                                >
                                  {sub}
                                  {subNotesCount > 0 && (
                                    <span className="ml-0.5 md:ml-1 text-[8px] md:text-xs opacity-70">
                                      ({subNotesCount})
                                    </span>
                                  )}
                                </TabsTrigger>
                              );
                            })}
                          </TabsList>

                          {section.subcategories.map((sub) => {
                            const subNotes = filteredNotes.filter(
                              (n) =>
                                n.sub_category === sub &&
                                n.block === section.title,
                            );

                            return (
                              <TabsContent
                                key={sub}
                                value={sub}
                                className="mt-3 md:mt-4"
                              >
                                {loadingNotes ? (
                                  <div className="grid gap-3 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
                                    {Array.from({ length: 4 }).map((_, idx) => (
                                      <SkeletonCard key={idx} />
                                    ))}
                                  </div>
                                ) : subNotes.length === 0 ? (
                                  <p className="text-xs md:text-sm text-muted-foreground text-center py-6 md:py-8">
                                    No notes yet in {sub}. Check back soon!
                                  </p>
                                ) : (
                                  <div className="grid gap-3 md:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2">
                                    {subNotes.map((note, index) => (
                                      <React.Fragment key={note.id}>
                                        <AssessmentNoteCard
                                          note={note}
                                          isPremium={isPremium}
                                          downloadingId={downloadingId}
                                          isOfflineCached={offlineFiles.includes(note.id)}
                                          viewCount={viewCounts[note.id] || 0}
                                          likeCount={likeCounts[note.id] || 0}
                                          isLiked={bookmarkedItems.includes(note.id)}
                                          isOwner={userId === note.uploaded_by}
                                          onOpenDetails={setDetailsOverlayNote}
                                          onOpenUploader={setUploaderModalUserId}
                                          onView={onView}
                                          onDownload={onDownload}
                                          onToggleLike={toggleLike}
                                          onDelete={handleDelete}
                                        />
                                        <UnitPics position={index + 1} />
                                      </React.Fragment>
                                    ))}
                                  </div>
                                )}
                              </TabsContent>
                            );
                          })}
                        </Tabs>
                      </div>
                    </div>
                  );
                });
              })()}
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