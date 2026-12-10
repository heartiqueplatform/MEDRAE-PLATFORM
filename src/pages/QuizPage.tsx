// src/pages/QuizPage.tsx

"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useUser } from "@supabase/auth-helpers-react";
import { supabase } from "@/lib/supabaseClient";
import { playSound } from "@/lib/soundManager";
import { GlobalLoader } from "@/components/GlobalLoader";
import { ExplanationOverlay } from "@/components/QuizPage/ExplanationOverlay";
import { QuestionInsights } from "@/components/QuizPage/QuestionInsights";
import { SubmitQuizButton } from "@/components/QuizPage/SubmitQuizButton";
import { CheckpointOverlay } from "@/components/QuizPage/CheckpointOverlay";
import { QuizProgressOverlay } from "@/components/QuizPage/QuizProgressOverlay";
import { QuizResultsPanel } from "@/components/QuizPage/QuizResultsPanel";
import { HelpMeOverlay } from "@/components/QuizPage/HelpMeOverlay";
import { ReflectionSheet } from "@/components/QuizPage/ReflectionSheet";
import { NotesEvaluationPanel } from "@/components/QuizPage/NotesEvaluationPanel";
import { LeaveQuizModal } from "@/components/QuizPage/LeaveQuizModal";
import OverlayAI from "@/components/OverlayAI";
import { UserProfileModal } from "@/components/UserProfileModal";
import HeroLottie from "@/components/HeroLottie";
import { ChevronLeft, AlertTriangle, ArrowUp } from "lucide-react";
import { saveAnswersOffline, getAnswersOffline } from "@/lib/indexedDb";
import { openDB } from "idb";
import { useQuizLoader } from "./quiz/useQuizLoader";
import { useQuestionActions } from "./quiz/useQuestionActions";
import { useQuizHeaderState } from "./quiz/useQuizHeaderState";
import { QUESTIONS_PER_BATCH } from "./quiz/types";
import { fetchTotalQuestionCount } from "./quiz/utils";
import { QuizHeader } from "./quiz/components/QuizHeader";
import { QuestionNavigator } from "./quiz/components/QuestionNavigator";
import { QuestionCard } from "./quiz/components/QuestionCard";
import { LockedQuestionCard } from "./quiz/components/LockedQuestionCard";
import { DeleteQuestionModal } from "./quiz/components/DeleteQuestionModal";
import { EditQuestionModal } from "./quiz/components/EditQuestionModal";
import { getMyReferralCode, getMyReferralStats, type ReferralStats } from "@/lib/referrals";
import { RefreshHintCard } from "./quiz/components/RefreshHintCard";

export default function QuizPage() {
  const user = useUser();
  const userId = user?.id;
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const unit = params.get("unit");
  const fromNsc = params.get("from") === "nsc";
  const loader = useQuizLoader(unit, userId);
  const {
    questions, setQuestions, quizId, quizCreator,
    hydrated, isPremium, totalQuestions,
    timerEnd, setTimerEnd, initialAnswers,
  } = loader;

  /* ── Local UI state ── */
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedbackShown, setFeedbackShown] = useState<Record<string, boolean>>({});
  const [lockedVisible, setLockedVisible] = useState<Record<string, boolean>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedCourse, setSelectedCourse] = useState("All");
  const [showMineOnly, setShowMineOnly] = useState(false);
  const [showUnansweredOnly, setShowUnansweredOnly] = useState(false);

  // 🔁 Restored: notes / confidence / question-start / attemptsCount
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [confidenceLevels, setConfidenceLevels] = useState<Record<string, string>>({});
  const [questionStartTime, setQuestionStartTime] = useState<number>(() => Date.now());
  const [attemptsCount, setAttemptsCount] = useState<Record<string, number>>({});
  const [recentlyAnsweredId, setRecentlyAnsweredId] = useState<string | null>(null);

  // 🆕 Real total question count from backend (fixes LockedQuestionCard math)
  const [backendTotal, setBackendTotal] = useState<number>(0);

  const [progressOpen, setProgressOpen] = useState(false);
  const [checkpointOverlay, setCheckpointOverlay] = useState<{
    visible: boolean; reached: number; total: number; percentCompleted?: number;
  } | null>(null);
  const [lastCheckpoint, setLastCheckpoint] = useState(0);
  const [openExplanationFor, setOpenExplanationFor] = useState<string | null>(null);
  const [reflectionSheetFor, setReflectionSheetFor] = useState<string | null>(null);
  const [pendingReflectionIds, setPendingReflectionIds] = useState<Record<string, boolean>>({});
  const [showReasonBox, setShowReasonBox] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem("showReasonBox");
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });
  const [selectedReason, setSelectedReason] = useState<Record<string, string | null>>(() => {
    try {
      const raw = localStorage.getItem("selectedReason");
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  });
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
  const [pendingBack, setPendingBack] = useState(false);
  const [leavingQuiz, setLeavingQuiz] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [quizFinished, setQuizFinished] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [isAIOverlayOpen, setAIOverlayOpen] = useState(false);
  const [aiPrefillQuestion, setAIPrefillQuestion] = useState("");
  const [helpMeOverlayOpen, setHelpMeOverlayOpen] = useState(false);
  const [helpMeHelpers, setHelpMeHelpers] = useState<any[]>([]);
  const [currentQuestionText, setCurrentQuestionText] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [understood, setUnderstood] = useState<Record<string, boolean>>({});
  const [notUnderstood, setNotUnderstood] = useState<Record<string, boolean>>({});
  const [helpOthersDisabled, setHelpOthersDisabled] = useState<Record<string, boolean>>({});
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [referralStats, setReferralStats] = useState<ReferralStats | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const questionTopRef = useRef<HTMLDivElement>(null);
  const circleRefs = useRef<Array<HTMLDivElement | null>>([]);
  const recordedMistakesRef = useRef<Set<string>>(new Set());

  const reasonOptions = ["Misread question", "Concept gap", "Rushed", "Guess"];
  const courseOptions = ["All", "BSN", "KRCHN", "KRN"];

  /* ── unit-change full reset (restored) ── */
  useEffect(() => {
    setAnswers({});
    setFeedbackShown({});
    setLockedVisible({});
    setNotes({});
    setUnderstood({});
    setNotUnderstood({});
    setAttemptsCount({});
    setConfidenceLevels({});
    setShowReasonBox({});
    setSelectedReason({});
    setCurrentQuestionIndex(0);
    setLastCheckpoint(0);
    setQuizFinished(false);
    setFinalScore(0);
    setAttempts([]);
    setOpenExplanationFor(null);
    setRecentlyAnsweredId(null);
    setSelectedCourse("All");
    setShowMineOnly(false);
    setShowUnansweredOnly(false);
    setPendingReflectionIds({});
    setReflectionSheetFor(null);
    setBackendTotal(0);
    setQuestionStartTime(Date.now());
    recordedMistakesRef.current.clear();
  }, [unit]);

  /* ── localStorage persists (original behavior) ── */
  useEffect(() => {
    try { localStorage.setItem("showReasonBox", JSON.stringify(showReasonBox)); } catch { /* ignore */ }
  }, [showReasonBox]);

  useEffect(() => {
    try { localStorage.setItem("selectedReason", JSON.stringify(selectedReason)); } catch { /* ignore */ }
  }, [selectedReason]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("confidenceLevels");
      if (raw) setConfidenceLevels(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  /* ── Offline note helpers ── */
  const saveNoteOfflineFn = useCallback(async (questionId: string, noteText: string) => {
    try {
      const savedNotes = JSON.parse(localStorage.getItem("offlineNotes") || "{}");
      savedNotes[questionId] = noteText;
      localStorage.setItem("offlineNotes", JSON.stringify(savedNotes));
    } catch (err) {
      console.error("Failed to save note offline:", err);
    }
  }, []);

  const loadOfflineNotes = useCallback((): Record<string, string> => {
    try {
      return JSON.parse(localStorage.getItem("offlineNotes") || "{}");
    } catch (err) {
      console.error("Failed to load offline notes:", err);
      return {};
    }
  }, []);

  /* ── Sync offline answers on `online` ── */
  const syncOfflineAnswers = useCallback(async () => {
    if (!unit || !userId) return;
    try {
      const offline = await getAnswersOffline(unit);
      if (!offline || !(offline as any).pending) return;
      const { error } = await supabase
        .from("quiz_answers")
        .upsert({
          user_id: userId,
          unit_id: unit,
          answers: (offline as any).answers,
          updated_at: new Date(),
        });
      if (!error) {
        const db = await openDB("MedraeDB", 1);
        await db.put("answers", {
          unitId: unit,
          answers: (offline as any).answers,
          pending: false,
        });
      }
    } catch (err) {
      console.warn("[QuizPage] syncOfflineAnswers failed:", err);
    }
  }, [unit, userId]);

  useEffect(() => {
    const onOnline = () => { syncOfflineAnswers(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [syncOfflineAnswers]);

  /* ── Referrals ── */
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const [code, stats] = await Promise.all([
          getMyReferralCode(userId),
          getMyReferralStats(userId),
        ]);
        if (!cancelled) {
          setReferralCode(code);
          setReferralStats(stats);
        }
      } catch (err) {
        console.warn("referral fetch failed:", err);
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  /* ── beforeunload warning ── */
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const pending = Object.keys(answers).length - lastCheckpoint;
      if (pending > 0 && pending < 10) {
        const message = `You have ${pending} unsaved answers in this batch. Complete 10 questions to auto-save before leaving!`;
        e.preventDefault();
        e.returnValue = message;
        return message;
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [answers, lastCheckpoint]);

  /* ── backend total question count ── */
  useEffect(() => {
    if (!quizId) return;
    let cancelled = false;
    (async () => {
      const count = await fetchTotalQuestionCount(quizId);
      if (!cancelled && count > 0) setBackendTotal(count);
    })();
    return () => { cancelled = true; };
  }, [quizId]);

  /* ── Rehydrate answers from loader ── */
  useEffect(() => {
    if (!hydrated) return;
    setAnswers(initialAnswers);
    const fb: Record<string, boolean> = {};
    Object.keys(initialAnswers).forEach((id) => { fb[id] = true; });
    setFeedbackShown(fb);
    setLastCheckpoint(Object.keys(initialAnswers).length);
    const firstUnanswered = questions.findIndex((q) => !initialAnswers[q.id]);
    if (firstUnanswered !== -1) setCurrentQuestionIndex(firstUnanswered);
  }, [hydrated, initialAnswers, questions]);

  /* ── Bulk-load notes/understood/notUnderstood/attempts ── */
  useEffect(() => {
    if (!questions || questions.length === 0) return;

    const offlineNotes = loadOfflineNotes();
    const notesMap: Record<string, string> = {};
    for (const q of questions) {
      if (offlineNotes[q.id]) notesMap[q.id] = offlineNotes[q.id];
    }

    (async () => {
      try {
        if (!userId) return;
        const { getNotesOfflineBulk } = await import("@/lib/indexedDb");
        const all = await (getNotesOfflineBulk as any)(
          questions.map((q) => q.id),
          userId
        );
        const understoodMap: Record<string, boolean> = {};
        const notUnderstoodMap: Record<string, boolean> = {};
        const attemptsMap: Record<string, number> = {};
        for (const qid of Object.keys(all)) {
          const row = all[qid];
          if (!row) continue;
          if (row.note_text) notesMap[qid] = row.note_text;
          if (typeof row.understood !== "undefined") understoodMap[qid] = !!row.understood;
          if (typeof row.is_not_understood !== "undefined") notUnderstoodMap[qid] = !!row.is_not_understood;
          if (typeof row.attempts !== "undefined") attemptsMap[qid] = row.attempts || 0;
        }
        setNotes((prev) => ({ ...prev, ...notesMap }));
        setUnderstood((prev) => ({ ...prev, ...understoodMap }));
        setNotUnderstood((prev) => ({ ...prev, ...notUnderstoodMap }));
        setAttemptsCount((prev) => ({ ...prev, ...attemptsMap }));
      } catch (err) {
        console.warn("[QuizPage] bulk offline load failed:", err);
        setNotes((prev) => ({ ...prev, ...notesMap }));
      }
    })();
  }, [questions, userId, loadOfflineNotes]);

  /* ── Authoritative server fetch: question_notes ── */
  useEffect(() => {
    if (!userId || !questions.length) return;

    const fingerprint = `${userId}:${questions.length}:${questions[0]?.id ?? ""}`;
    if ((window as any).__lastNotesFingerprint === fingerprint) return;
    (window as any).__lastNotesFingerprint = fingerprint;

    const load = async () => {
      try {
        const { data, error } = await supabase
          .from("question_notes")
          .select("question_id, note_text, understood, is_not_understood, attempts, help_others")
          .eq("user_id", String(userId));
        if (error) throw error;
        if (!data) return;

        const validIds = new Set(questions.map((q) => String(q.id)));
        const filtered = data.filter((row) => validIds.has(String(row.question_id)));

        const newNotes: Record<string, string> = {};
        const newUnderstood: Record<string, boolean> = {};
        const newNotUnderstood: Record<string, boolean> = {};
        const newAttempts: Record<string, number> = {};
        const newHelpDisabled: Record<string, boolean> = {};

        filtered.forEach((row) => {
          const qid = String(row.question_id);
          newNotes[qid] = row.note_text || "";
          newUnderstood[qid] = !!row.understood;
          newNotUnderstood[qid] = !!row.is_not_understood;
          newAttempts[qid] = row.attempts || 0;
          newHelpDisabled[qid] = !!row.help_others;
        });

        setNotes(newNotes);
        setUnderstood(newUnderstood);
        setNotUnderstood(newNotUnderstood);
        setAttemptsCount(newAttempts);
        setHelpOthersDisabled(newHelpDisabled);
      } catch (err) {
        console.error("Error loading saved question state:", err);
      }
    };
    load();
  }, [questions, userId]);

  /* ── quiz_attempts fetch ── */
  useEffect(() => {
    if (!quizId || !userId) return;
    const run = async () => {
      const { data } = await supabase
        .from("quiz_attempts")
        .select("*")
        .eq("quiz_id", quizId)
        .eq("user_id", userId)
        .order("submitted_at", { ascending: false });
      setAttempts(data || []);
    };
    run();
  }, [quizId, userId]);

  /* ── Derived filters ── */
  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchesCourse = selectedCourse === "All" || q.course_tag === selectedCourse;
      const matchesMine = !showMineOnly || (!!userId && q.created_by === userId);
      const matchesUnanswered =
        !showUnansweredOnly || (!answers[q.id] || lockedVisible[q.id]);
      return matchesCourse && matchesMine && matchesUnanswered;
    });
  }, [questions, selectedCourse, showMineOnly, showUnansweredOnly, answers, lockedVisible, userId]);

  const myCount = useMemo(
    () => questions.filter((q) => q.created_by === userId).length,
    [questions, userId]
  );

  /* ── Header state ── */
  const {
    isMuted,
    toggleMute: handleToggleMute,
    isDarkMode,
    showScrollTop,
  } = useQuizHeaderState();

  /* ── Question actions hook ── */
  const actions = useQuestionActions(
    userId, questions, setQuestions, filteredQuestions,
    setCurrentQuestionIndex, navigate, unit, isMuted
  );

  /* ── Locking ── */
  const isQuestionLocked = useCallback(
    (idx: number) => {
      const q = filteredQuestions[idx];
      if (!q) return false;
      if (actions.isMine(q)) return false;
      const originalIdx = questions.findIndex((x) => x.id === q.id);
      return !isPremium && originalIdx >= QUESTIONS_PER_BATCH;
    },
    [filteredQuestions, questions, isPremium, actions]
  );

  /* ── Strip auto-center ── */
  useEffect(() => {
    if (!hydrated) return;

    const center = () => {
      const strip = stripRef.current;
      if (!strip) return;
      const chip = strip.querySelector<HTMLElement>(
        `[data-strip-idx="${currentQuestionIndex}"]`
      );
      if (!chip) return;
      chip.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    };

    const raf = requestAnimationFrame(center);

    let ro: ResizeObserver | null = null;
    if (stripRef.current && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => center());
      ro.observe(stripRef.current);
    }

    window.addEventListener("resize", center);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", center);
      ro?.disconnect();
    };
  }, [currentQuestionIndex, hydrated, filteredQuestions.length]);

  /* ── circleRefs scroll ── */
  useEffect(() => {
    const el = circleRefs.current[currentQuestionIndex];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [currentQuestionIndex]);

  /* ── Snap card to top on index change ── */
  useEffect(() => {
    if (!hydrated) return;
    const main = document.querySelector("main");
    if (main) main.scrollTo({ top: 0, behavior: "auto" });
  }, [currentQuestionIndex, hydrated]);

  /* ── Mistake dedupe helper ── */
  const recordMistake = useCallback(
    async (question: { id: string }, selected: string) => {
      if (!userId) return;
      const key = `${userId}:${question.id}`;
      if (recordedMistakesRef.current.has(key)) return;
      const { error } = await supabase.rpc("increment_mistake", {
        user_uuid: userId,
        question_uuid: question.id,
        selected_option: selected,
      });
      if (!error) recordedMistakesRef.current.add(key);
      else console.error("[mistake] increment_mistake failed:", error);
    },
    [userId]
  );

  /* ── Answer handler ── */
  const handleSelectOption = useCallback(
    (qid: string, letter: string) => {
      if (!hydrated) {
        console.warn("[QuizPage] handleSelectOption blocked — not hydrated yet");
        return;
      }
      if (answers[qid] || quizFinished) return;
      const q = questions.find((x) => x.id === qid);
      if (!q) return;

      const correct = q.correct_answer === letter;

      const nextIndex = filteredQuestions.findIndex((x) => x.id === qid);
      if (nextIndex !== -1) setCurrentQuestionIndex(nextIndex);

      if (!isMuted) playSound(correct ? "tap-correct" : "tap-wrong");
      if (navigator.vibrate) navigator.vibrate(correct ? 50 : [100, 50, 100]);

      // ── confidence inference ──
      const timeTaken = (Date.now() - questionStartTime) / 1000;
      let confidence = "";
      if (correct) confidence = "High confidence";
      else if (timeTaken <= 10) confidence = "Overconfident";
      else if (timeTaken <= 20) confidence = "Medium confidence";
      else confidence = "Low confidence";

      setConfidenceLevels((prev) => {
        const updated = { ...prev, [qid]: confidence };
        try { localStorage.setItem("confidenceLevels", JSON.stringify(updated)); } catch { /* ignore */ }
        return updated;
      });

      // ── persist answer ──
      const updated = { ...answers, [qid]: letter };
      setAnswers(updated);
      setFeedbackShown((p) => ({ ...p, [qid]: true }));
      saveAnswersOffline(unit, updated).catch(() => { });
      try { localStorage.setItem(`quiz-${quizId}-answers`, JSON.stringify(updated)); } catch { /* ignore */ }

      // ── auto-note append ──
      const now = new Date();
      const stamp = `Hey! Great job! You answered this question on ${now.toLocaleDateString()} at ${now.toLocaleTimeString()}. Keep up the good work!`;
      const existingNote = notes[qid] || "";
      const updatedNote = existingNote ? existingNote + "\n" + stamp : stamp;
      saveNoteOfflineFn(qid, updatedNote);
      try { localStorage.setItem(`note-${qid}`, updatedNote); } catch { /* ignore */ }
      setNotes((prev) => ({ ...prev, [qid]: updatedNote }));

      // ── checkpoint ──
      const CHECKPOINT_SIZE = 10;
      const nextCount = Object.keys(updated).length;
      if (nextCount > 0 && nextCount % CHECKPOINT_SIZE === 0 && nextCount > lastCheckpoint) {
        const startIndex = nextCount - CHECKPOINT_SIZE;
        const batchIds = Object.keys(updated).slice(startIndex, nextCount);
        const correctInBatch = batchIds.reduce((n, id) => {
          const qq = questions.find((x) => x.id === id);
          return qq && updated[id] === qq.correct_answer ? n + 1 : n;
        }, 0);
        const percentCompleted = Math.round((correctInBatch / CHECKPOINT_SIZE) * 100);
        setLastCheckpoint(nextCount);
        setCheckpointOverlay({
          visible: true,
          reached: correctInBatch,
          total: CHECKPOINT_SIZE,
          percentCompleted,
        });
        if (!isMuted) playSound("notification");
      }

      // ── reflection / explanation routing ──
      if (!correct) {
        setPendingReflectionIds((p) => ({ ...p, [qid]: true }));
        setReflectionSheetFor(qid);
        recordMistake(q, letter);
        setShowReasonBox((prev) => ({ ...prev, [qid]: true }));
      } else {
        setOpenExplanationFor(qid);
      }

      // ── live_answer_events analytics ──
      if (userId) {
        supabase
          .from("live_answer_events")
          .insert({
            user_id: userId,
            question_id: qid,
            event_type: correct ? "answered_correct" : "answered_wrong",
            is_correct: correct,
            streak_count: null,
            points: correct ? 1 : 0,
          })
          .then(({ error }) => {
            if (error) console.error("Error inserting live event:", error);
          });
      }

      setQuestionStartTime(Date.now());
      setRecentlyAnsweredId(qid);

      // ── showUnansweredOnly: lock answered out of the filtered list ──
      if (showUnansweredOnly) {
        setLockedVisible((prev) => ({ ...prev, [qid]: true }));
      }
    },
    [
      hydrated, answers, questions, filteredQuestions, quizId, unit,
      lastCheckpoint, isMuted, userId, questionStartTime,
      notes, quizFinished, recordMistake, saveNoteOfflineFn, showUnansweredOnly,
    ]
  );

  /* ── Report question ── */
  const handleReportQuestion = useCallback(
    async (qid: string) => {
      const q = questions.find((x) => x.id === qid);
      if (!q) return;
      alert("You are reporting this question. A new AI window is opening to discuss this question as Medrae team reviews it. You can send your input directly.");
      const { error } = await supabase
        .from("quiz_questions")
        .update({ is_flagged: true })
        .eq("id", qid);
      if (error) {
        console.error("Error flagging question:", error);
        alert("Failed to flag question.");
        return;
      }
      const optionsText = ["A", "B", "C", "D"]
        .map((L) => `${L}: ${q[`option_${L.toLowerCase()}` as keyof typeof q]}`)
        .join("\n");
      const fullText = `Let's discuss this question in NCK/NCLEX format:
Question: ${q.question_text}
Options:
${optionsText}
User Answer: ${answers[qid] || "No answer selected"}
Please provide a detailed discussion and guidance.`;
      setAIPrefillQuestion(fullText);
      setAIOverlayOpen(true);
    },
    [questions, answers]
  );

  /* ── Submit ── */
  const handleSubmit = useCallback(async (auto = false) => {
    if (quizFinished || !quizId || !userId) return;
    const correct = Object.entries(answers).reduce((n, [qid, sel]) => {
      const q = questions.find((x) => x.id === qid);
      return q && q.correct_answer === sel ? n + 1 : n;
    }, 0);

    if (!fromNsc) {
      const { error } = await supabase.from("quiz_attempts").insert([{
        quiz_id: quizId, user_id: userId, score: correct,
        answers_json: answers, attempt_number: 1,
      }]);
      if (error) { if (!auto) alert("Submission failed."); return; }
      await supabase.from("quiz_results").insert([{
        quiz_id: quizId, user_id: userId, unit, score: correct,
        total_questions: questions.length,
      }]);
    }

    try {
      if (unit) {
        const submitted = JSON.parse(localStorage.getItem("submittedUnits") || "[]");
        if (!submitted.includes(unit)) {
          submitted.push(unit);
          localStorage.setItem("submittedUnits", JSON.stringify(submitted));
        }
      }
    } catch { /* ignore */ }

    setFinalScore(correct);
    setQuizFinished(true);
    localStorage.removeItem(`quiz-${quizId}-end`);
  }, [quizFinished, quizId, userId, answers, questions, unit, fromNsc]);

  const handleResetTimer = useCallback(() => {
    if (!quizId) return;
    if (!window.confirm("Reset timer?")) return;
    const end = Date.now() + 300_000;
    setTimerEnd(end);
    localStorage.setItem(`quiz-${quizId}-end`, end.toString());
  }, [quizId, setTimerEnd]);

  const handleReset = useCallback(() => {
    if (!quizId || resetting) return;
    if (!window.confirm(
      "Reset & Restart Quiz\n\n" +
      "This will:\n" +
      "• Clear all your answers for this quiz\n" +
      "• Remove explanations and feedback\n" +
      "• Restart the quiz from the beginning\n\n" +
      "This will NOT:\n" +
      "• Delete your account\n" +
      "• Affect other units or quizzes\n" +
      "• Remove saved notes\n\n" +
      "Do you want to continue?"
    )) return;
    setResetting(true);
    setTimeout(() => {
      localStorage.removeItem(`quiz-${quizId}-answers`);
      localStorage.removeItem(`quiz-${quizId}-end`);
      recordedMistakesRef.current.clear();
      setAnswers({});
      setFeedbackShown({});
      setLockedVisible({});
      setQuizFinished(false);
      setFinalScore(0);
      setQuestionStartTime(Date.now());
      setResetting(false);
    }, 600);
  }, [quizId, resetting]);

  const jumpToIndex = (idx: number) => {
    setCurrentQuestionIndex(idx);
    questionTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const jumpToMine = () => {
    setShowMineOnly(true);
    setSelectedCourse("All");
    setCurrentQuestionIndex(0);
    if (navigator.vibrate) navigator.vibrate(20);
    if (!isMuted) playSound("tap");
    requestAnimationFrame(() => {
      questionTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  /* ── Effective total: prefer backend count once it arrives ── */
  const effectiveTotal = backendTotal > 0 ? backendTotal : totalQuestions;

  /* ── Early renders ── */
  if (!hydrated) return <GlobalLoader />;

  if (questions.length === 0) {
    return (
      <div className="min-h-[100dvh] w-full flex flex-col bg-background">
        <header className="shrink-0 w-full border-b bg-background/95 backdrop-blur-sm z-30">
          <div className="w-full px-3 md:px-5 py-2.5 md:py-3 flex items-center gap-2">
            <button onClick={() => navigate(-1)} className="p-2 -ml-1 rounded-full hover:bg-muted">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h1 className="font-bold text-lg md:text-xl truncate">{unit}</h1>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center px-4 py-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">
          <div className="w-full max-w-sm mx-auto text-center">
            <div className="mx-auto w-[120px] h-[120px] sm:w-[140px] sm:h-[140px] overflow-hidden">
              <HeroLottie />
            </div>
            <h2 className="mt-1 text-base font-bold">No questions here yet</h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              <strong>{unit}</strong> hasn't been filled in yet.
            </p>
            <div className="mt-3 rounded-xl bg-muted/40 dark:bg-white/[0.04] px-3 py-2.5 text-left">
              <p className="text-[11px] font-semibold text-foreground/80 leading-snug">Why is this empty?</p>
              <ul className="mt-1.5 space-y-1 text-[11px] text-muted-foreground leading-snug">
                <li className="flex gap-1.5"><span className="text-blue-500">•</span><span>The question bank for this unit may still be in progress.</span></li>
                <li className="flex gap-1.5"><span className="text-blue-500">•</span><span>If it's your first time opening this unit and you're offline, questions can't load yet.</span></li>
                <li className="flex gap-1.5"><span className="text-blue-500">•</span><span>Once questions are added, they'll appear here automatically.</span></li>
              </ul>
            </div>
            <div className="mt-4 space-y-2">
              <button onClick={() => window.location.reload()} className="w-full h-11 rounded-xl bg-primary text-primary-foreground text-[13px] font-bold">
                Try again
              </button>
              <button onClick={() => navigate(-1)} className="w-full h-9 rounded-xl text-[12px] font-semibold text-muted-foreground">
                Back to dashboard
              </button>
            </div>
            <p className="mt-4 text-[11px] text-muted-foreground">
              Still need help?{" "}
              <a href="https://wa.me/254704473503" target="_blank" rel="noopener noreferrer"
                className="font-semibold text-emerald-600 dark:text-emerald-400 underline underline-offset-2">
                Chat with us on WhatsApp
              </a>{" "}
              <span className="font-semibold">0704473503</span>
            </p>
          </div>
        </main>
      </div>
    );
  }

  /* ── Main render ── */
  const currentQ = filteredQuestions[currentQuestionIndex];
  const selectedAnswer = currentQ ? answers[currentQ.id] : undefined;
  const showFeedback = currentQ ? !!feedbackShown[currentQ.id] : false;
  const isLocked = isQuestionLocked(currentQuestionIndex);
  const showPremiumUnlock =
    currentQ && !isPremium && !actions.isMine(currentQ) &&
    questions.findIndex((x) => x.id === currentQ.id) === QUESTIONS_PER_BATCH - 1;

  const nextUnansweredIdx = (() => {
    if (!selectedAnswer) return null;
    const idx = filteredQuestions.findIndex(
      (qq, i) => i > currentQuestionIndex && !answers[qq.id]
    );
    return idx === -1 ? null : idx;
  })();

  return (
    <div className="fixed inset-0 flex flex-col bg-background">
      <QuizHeader
        unit={unit}
        quizCreator={quizCreator}
        onBack={() => {
          const pending = Object.keys(answers).length - lastCheckpoint;
          if (pending > 0 && pending < 10) { setPendingBack(true); return; }
          navigate(-1);
        }}
        onOpenOwnerProfile={() => {
          if (!quizCreator?.user_id) return;
          if (navigator.vibrate) navigator.vibrate(20);
          setSelectedCreatorId(quizCreator.user_id);
        }}
        currentQuestionIndex={currentQuestionIndex}
        answers={answers}
        questionsTotal={questions.length}
        filteredQuestions={filteredQuestions}
        isPremium={isPremium}
        totalQuestions={effectiveTotal}
        timerEnd={timerEnd}
        onTimerComplete={() => handleSubmit(true)}
        stripRef={stripRef}
        onJumpToIndex={jumpToIndex}
        isLocked={isQuestionLocked}
        onOpenProgressOverlay={() => setProgressOpen(true)}
        myCount={myCount}
        onJumpToMine={jumpToMine}
      />

      <QuizProgressOverlay
        progressOpen={progressOpen}
        setProgressOpen={setProgressOpen}
        answers={answers}
        questions={questions}
        circleRefs={circleRefs}
        setCurrentQuestionIndex={setCurrentQuestionIndex}
      />
      <CheckpointOverlay
        checkpointOverlay={checkpointOverlay}
        quizId={quizId}
        userId={userId}
        unit={unit}
        lastCheckpoint={lastCheckpoint}
        answers={answers}
        questions={questions}
        supabase={supabase}
        setCheckpointOverlay={setCheckpointOverlay}
        playSound={playSound}
        isDarkMode={isDarkMode}
        referralCode={referralCode}
        referralStats={referralStats}
      />

      <main className="flex-1 min-h-0 overflow-y-auto custom-scrollbar no-scrollbar">
        <div className="w-full px-0 md:px-2 lg:px-6 py-3 md:py-5">
          <div className="flex flex-col items-center">
            <div ref={questionTopRef} className="w-full min-h-[500px] relative px-0">
              <QuestionNavigator
                courseOptions={courseOptions}
                selectedCourse={selectedCourse}
                onCourseChange={(c) => { setSelectedCourse(c); setCurrentQuestionIndex(0); }}
                showMineOnly={showMineOnly}
                onToggleMine={() => { setShowMineOnly((v) => !v); setCurrentQuestionIndex(0); }}
                canShowMine={myCount > 0}
                showUnansweredOnly={showUnansweredOnly}          // ✅ new
                onToggleUnanswered={() => {                       // ✅ new
                  setShowUnansweredOnly((v) => !v);
                  setCurrentQuestionIndex(0);
                }}
              />
              <RefreshHintCard />
              {isLocked ? (
                <LockedQuestionCard
                  totalQuestions={effectiveTotal}
                  batchLimit={QUESTIONS_PER_BATCH}
                  onUpgrade={() => navigate("/subscription")}
                />
              ) : currentQ ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 w-full items-stretch">
                  <QuestionCard
                    q={currentQ}
                    displayIndex={currentQuestionIndex}
                    totalQuestions={filteredQuestions.length}
                    quizCreator={quizCreator}
                    selectedAnswer={selectedAnswer}
                    showFeedback={showFeedback}
                    isMine={actions.isMine(currentQ)}
                    isMuted={isMuted}
                    resetting={resetting}
                    onSelectOption={(letter) => handleSelectOption(currentQ.id, letter)}
                    onPrev={() => setCurrentQuestionIndex((p) => Math.max(0, p - 1))}
                    onNext={() => setCurrentQuestionIndex((p) =>
                      Math.min(filteredQuestions.length - 1, p + 1)
                    )}
                    onSkipToNextUnanswered={
                      nextUnansweredIdx !== null
                        ? () => setCurrentQuestionIndex(nextUnansweredIdx)
                        : null
                    }
                    onShowRationale={() => setOpenExplanationFor(currentQ.id)}
                    onEdit={() => actions.openEditModal(currentQ)}
                    onDelete={() => actions.openDeleteModal(currentQ)}
                    onToggleMute={handleToggleMute}
                    onReset={handleReset}
                    onResetTimer={handleResetTimer}
                    onReport={() => handleReportQuestion(currentQ.id)}
                    onOpenCreatorProfile={setSelectedCreatorId}
                    onSubmitQuiz={
                      <SubmitQuizButton
                        quizFinished={quizFinished}
                        answers={answers}
                        questions={questions}
                        handleSubmit={handleSubmit}
                      />
                    }
                    isFirst={currentQuestionIndex === 0}
                    isLast={currentQuestionIndex === filteredQuestions.length - 1}
                    isPremium={isPremium}
                    onUnlockClick={() => navigate("/subscription")}
                    showPremiumUnlock={!!showPremiumUnlock}
                  />

                  <aside className="flex flex-col h-full">
                    <QuestionInsights
                      confidenceLevel={confidenceLevels[currentQ.id]}
                      showReasonBox={showReasonBox[currentQ.id]}
                      selectedReason={selectedReason[currentQ.id]}
                      reasonOptions={reasonOptions}
                      onReasonSelect={async (reason) => {
                        setSelectedReason((prev) => ({ ...prev, [currentQ.id]: reason }));
                        setShowReasonBox((prev) => ({ ...prev, [currentQ.id]: false }));
                        setPendingReflectionIds((prev) => {
                          const next = { ...prev };
                          delete next[currentQ.id];
                          return next;
                        });
                        setReflectionSheetFor(null);
                        if (!userId) return;
                        try {
                          const { error } = await supabase
                            .from("user_mistakes")
                            .update({ mistake_reason: reason })
                            .eq("user_id", userId)
                            .eq("question_id", currentQ.id);
                          if (error) throw error;
                        } catch (err) {
                          console.error("Error saving mistake reason:", err);
                        }
                      }}
                    />
                    <div className="w-full flex-1 min-h-0">
                      <NotesEvaluationPanel
                        q={currentQ}
                        userId={userId}
                        notes={notes}
                        setNotes={setNotes}
                        understood={understood}
                        setUnderstood={setUnderstood}
                        notUnderstood={notUnderstood}
                        setNotUnderstood={setNotUnderstood}
                        attempts={attempts}
                        setAttempts={setAttempts}
                        saving={saving}
                        setSaving={setSaving}
                        saved={saved}
                        setSaved={setSaved}
                        helpOthersDisabled={helpOthersDisabled}
                        setHelpOthersDisabled={setHelpOthersDisabled}
                        setHelpMeHelpers={setHelpMeHelpers}
                        setCurrentQuestionText={setCurrentQuestionText}
                        setHelpMeOverlayOpen={setHelpMeOverlayOpen}
                        saveNoteOffline={saveNoteOfflineFn}
                        saveAnswersOffline={saveAnswersOffline}
                        supabase={supabase}
                      />
                    </div>
                  </aside>
                </div>
              ) : (
                <div className="text-center py-16 px-4 bg-white dark:bg-[#161b22] rounded-2xl">
                  <AlertTriangle className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                  <p className="text-slate-600 dark:text-slate-400">No questions match this filter.</p>
                  <button
                    onClick={() => {
                      setSelectedCourse("All");
                      setShowMineOnly(false);
                      setShowUnansweredOnly(false);
                    }}
                    className="mt-4 text-indigo-600 font-bold"
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>

            <ExplanationOverlay
              open={!!openExplanationFor}
              onClose={() => {
                setOpenExplanationFor(null);
                setCurrentQuestionIndex((prev) => {
                  const max = Math.max(0, filteredQuestions.length - 1);
                  return prev < max ? prev + 1 : max;
                });
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    document.querySelector("main")?.scrollTo({ top: 0, behavior: "auto" });
                  });
                });
              }}
              isCorrect={
                questions.find((q) => q.id === openExplanationFor)?.correct_answer ===
                answers[openExplanationFor || ""]
              }
              correctAnswer={questions.find((q) => q.id === openExplanationFor)?.correct_answer}
              explanation={questions.find((q) => q.id === openExplanationFor)?.explanation}
              additional={questions.find((q) => q.id === openExplanationFor)?.additional}
            />

            <ReflectionSheet
              open={!!reflectionSheetFor}
              onClose={() => {
                const qid = reflectionSheetFor;
                setReflectionSheetFor(null);
                if (qid) setOpenExplanationFor(qid);
                else {
                  setCurrentQuestionIndex((prev) => {
                    const max = Math.max(0, filteredQuestions.length - 1);
                    return prev < max ? prev + 1 : max;
                  });
                }
              }}
              questionText={questions.find((q) => q.id === reflectionSheetFor)?.question_text}
              reasonOptions={reasonOptions}
              onReasonSelect={async (reason) => {
                const qid = reflectionSheetFor;
                if (!qid) return;
                setSelectedReason((prev) => ({ ...prev, [qid]: reason }));
                setShowReasonBox((prev) => ({ ...prev, [qid]: false }));
                setPendingReflectionIds((prev) => {
                  const next = { ...prev };
                  delete next[qid];
                  return next;
                });
                if (!userId) return;
                try {
                  await supabase
                    .from("user_mistakes")
                    .update({ mistake_reason: reason })
                    .eq("user_id", userId)
                    .eq("question_id", qid);
                } catch (err) {
                  console.error("Error saving mistake reason from sheet:", err);
                }
              }}
            />

            <HelpMeOverlay
              helpMeOverlayOpen={helpMeOverlayOpen}
              setHelpMeOverlayOpen={setHelpMeOverlayOpen}
              helpMeHelpers={helpMeHelpers}
              currentQuestionText={currentQuestionText}
            />
            <QuizResultsPanel
              quizFinished={quizFinished}
              finalScore={finalScore}
              questions={questions}
              attempts={attempts}
              playSound={playSound}
            />
            <OverlayAI
              isOpen={isAIOverlayOpen}
              onClose={() => setAIOverlayOpen(false)}
              prefillQuestion={aiPrefillQuestion}
              isDarkTheme={isDarkMode}
            />
            <UserProfileModal userId={selectedCreatorId} onClose={() => setSelectedCreatorId(null)} />

            <DeleteQuestionModal
              open={!!actions.deletingQuestionId}
              onClose={() => actions.setDeletingQuestionId(null)}
              onConfirm={actions.confirmDelete}
              deleting={actions.deleting}
              unitName={unit}
            />
            <EditQuestionModal
              open={!!actions.editingQuestionId}
              onClose={() => actions.setEditingQuestionId(null)}
              onOpenEditor={actions.goToEditPage}
            />

            {showScrollTop && (
              <button
                onClick={() => document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" })}
                className={`fixed bottom-6 right-6 p-3 rounded-full shadow-lg hover:scale-110 transition-transform z-40
                                    ${isDarkMode ? "bg-white text-gray-900" : "bg-gray-900 text-white"}`}
              >
                <ArrowUp size={20} strokeWidth={2} />
              </button>
            )}
          </div>
        </div>
      </main>

      <LeaveQuizModal
        open={pendingBack}
        onClose={() => { if (!leavingQuiz) setPendingBack(false); }}
        answeredCount={Object.keys(answers).length - lastCheckpoint}
        leaving={leavingQuiz}
        quizId={quizId}
        unitCode={unit ?? undefined}
        onStay={() => { if (!leavingQuiz) setPendingBack(false); }}
        onConfirmLeave={() => {
          if (leavingQuiz) return;
          setLeavingQuiz(true);
          if (navigator.vibrate) navigator.vibrate([30, 20, 80, 20, 30]);
          if (!isMuted) playSound("tap");
          requestAnimationFrame(() => {
            setTimeout(() => {
              navigate(-1);
              setTimeout(() => { setLeavingQuiz(false); setPendingBack(false); }, 4000);
            }, 200);
          });
        }}
      />
    </div>
  );
}