import { useLocation, Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { Home, ArrowLeft, Brain, Target, BookOpen, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import NotFoundLottie from "@/components/lottie/NotFoundLottie";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Diagnostic: Route Flattened at", location.pathname);
  }, [location.pathname]);

  const smartMessages = [
    {
      icon: Brain,
      title: "Smart Navigation",
      description:
        "Our intelligent routing system helps you find exactly what you're looking for. Every path is designed to guide you to success.",
    },
    {
      icon: Target,
      title: "Focused Learning",
      description:
        "Medrae Nursing Kenya is built to keep you on track. Even when you wander, we help you find your way back to progress.",
    },
    {
      icon: BookOpen,
      title: "Knowledge at Your Fingertips",
      description:
        "With 6,500+ NCK-style questions and structured revision units, you're never lost in your nursing journey.",
    },
    {
      icon: Sparkles,
      title: "Your Nursing Companion",
      description:
        "Every click brings you closer to your goals. We're here to support your nursing education every step of the way.",
    },
  ];

  const [currentMessage] = useState(
    smartMessages[Math.floor(Math.random() * smartMessages.length)]
  );
  const MessageIcon = currentMessage.icon;

  return (
    <div
      className="relative min-h-screen w-full flex items-center justify-center
                 bg-slate-50 dark:bg-[#0d1117] px-4 py-12
                 text-slate-900 dark:text-white font-sans overflow-hidden"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="w-full max-w-md relative z-10"
      >
        {/* ── Lottie hero ─────────────────────────────────── */}
        <div className="flex justify-center">
          <div className="w-48 h-48 sm:w-56 sm:h-56 md:w-64 md:h-64">
            <NotFoundLottie />
          </div>
        </div>

        {/* ── Headline ────────────────────────────────────── */}
        <div className="text-center mt-2">
          <p className="text-[11px] font-bold tracking-[0.25em] uppercase text-indigo-500 dark:text-indigo-400">
            404 · Route Offline
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            This page went off the map
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
            The link you followed may be broken, or the page may have moved.
            Let's get you back on track.
          </p>
        </div>

        {/* ── Smart message card ──────────────────────────── */}
        <div
          className="mt-8 rounded-2xl p-4
                     bg-white dark:bg-[#161b22]
                     shadow-sm"
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-400/10 shrink-0">
              <MessageIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {currentMessage.title}
              </h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                {currentMessage.description}
              </p>
            </div>
          </div>
        </div>

        {/* ── Actions ─────────────────────────────────────── */}
        <div className="mt-6 flex flex-col sm:flex-row items-center gap-3">
          <Link
            to="/"
            className="group flex items-center justify-center gap-2 px-5 py-3 rounded-2xl
                       w-full sm:w-auto font-bold text-sm
                       bg-indigo-600 text-white hover:bg-indigo-700
                       transition-all duration-200 shadow-lg shadow-indigo-500/20
                       active:scale-95"
          >
            <Home className="w-4 h-4" />
            Return to Dashboard
          </Link>

          <button
            type="button"
            onClick={() => window.history.back()}
            className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl
                       w-full sm:w-auto font-bold text-sm
                       bg-slate-100 text-slate-900 hover:bg-slate-200
                       dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.1]
                       transition-all active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous Page
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default NotFound;