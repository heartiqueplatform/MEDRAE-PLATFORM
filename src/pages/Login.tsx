import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabaseClient";
import { saveLoginInfo, getLoginInfo } from "@/lib/offlineAuth";
import { loginWithAnyRole, baseEmailFromShadow } from "@/lib/multiAccount";
import sha256 from "crypto-js/sha256";
import ExitOverlay from "@/components/ExitOverlay";
import GoogleAuthButton from "@/components/google/GoogleAuthButton";
import {
  Mail,
  Lock,
  ArrowRight,
  LogIn,
  LogOut,
  Loader2,
  User,
  ShieldCheck,
  GraduationCap,
  Users,
  ArrowUpRight,
  Globe
} from 'lucide-react';

// ==========================================
// 🔒 DEVICE LIMIT POLICY
// Maximum concurrent devices allowed per user.
// ==========================================
const MAX_DEVICES = 2;

const ROLE_CONFIG = {
  student: {
    label: 'Student',
    icon: GraduationCap,
    description: 'Access learning materials and courses',
    color: 'text-blue-600 dark:text-blue-400'
  },
  tutor: {
    label: 'Tutor',
    icon: Users,
    description: 'Create content and teach students',
    color: 'text-emerald-600 dark:text-emerald-400'
  },
  staff: {
    label: 'Staff',
    icon: ShieldCheck,
    description: 'Administrative & management access',
    color: 'text-purple-600 dark:text-purple-400'
  }
};

function getOrCreateDeviceId(): string {
  let id = localStorage.getItem("device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("device_id", id);
  }
  return id;
}

export function Login() {
  useEffect(() => {
    document.documentElement.classList.remove("dark");
  }, []);

  const navigate = useNavigate();
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const backgroundImages = useMemo(() => [
    "high1.png", "high2.png", "high3.png",
    "high4.png", "indexbackground3.jpg", "high6.png",
  ], []);

  const [bgIndex, setBgIndex] = useState(0);
  const [fade, setFade] = useState(true);
  const [showExitOverlay, setShowExitOverlay] = useState(false);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  // Role change message from navigation state
  useEffect(() => {
    const state = location.state as { message?: string; isFreshStart?: boolean };
    if (state?.message) {
      toast({
        title: "Role Updated",
        description: state.message,
        duration: 5000,
      });
    }
  }, [location]);

  // Background slideshow
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    const interval = setInterval(() => {
      setFade(false);
      setTimeout(() => {
        setBgIndex((prev) => (prev + 1) % backgroundImages.length);
        setFade(true);
      }, 1000);
    }, 6000);
    return () => clearInterval(interval);
  }, [backgroundImages]);

  const handleForgotPassword = useCallback(async () => {
    if (!email) {
      toast({
        title: "Email Required",
        description: "Please enter your email to reset your password.",
        variant: "destructive",
      });
      return;
    }
    navigate(`/reset-password?email=${encodeURIComponent(email.trim().toLowerCase())}`);
  }, [email, navigate]);

  const enforceDeviceLimit = useCallback(async (userId: string, deviceId: string) => {
    try {
      await supabase.from("user_sessions").upsert(
        {
          user_id: userId,
          device_id: deviceId,
          device_info: navigator.userAgent,
          last_seen: new Date().toISOString(),
          last_active: new Date().toISOString(),
        },
        { onConflict: "user_id,device_id" }
      );

      const { data: sessions, error } = await supabase
        .from("user_sessions")
        .select("id, device_id, last_seen")
        .eq("user_id", userId)
        .order("last_seen", { ascending: false });

      if (error) {
        console.warn("enforceDeviceLimit: fetch failed (non-fatal):", error.message);
        return;
      }
      if (!sessions || sessions.length <= MAX_DEVICES) return;

      const toEvict = sessions.slice(MAX_DEVICES).map((s) => s.id);
      await supabase.from("user_sessions").delete().in("id", toEvict);
    } catch (err) {
      console.error("🔒 enforceDeviceLimit error:", err);
    }
  }, []);

  const handleLogin = useCallback(async () => {
    if (isLoading) return;

    if (!email || !password) {
      toast({
        title: "Missing Fields",
        description: "Please enter both email and password.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    const baseEmail = email.trim().toLowerCase();
    const passwordHash = sha256(password).toString();

    try {
      if (navigator.onLine) {
        let loginResult;
        try {
          loginResult = await loginWithAnyRole(baseEmail, password);
        } catch (err: any) {
          throw new Error(err?.message || "Invalid email or password");
        }

        const userId = loginResult.userId;
        const deviceId = getOrCreateDeviceId();

        await enforceDeviceLimit(userId, deviceId);

        try {
          await supabase.rpc('handle_user_heartbeat', {
            p_user_id: userId,
            p_device_id: deviceId
          });
        } catch (heartbeatErr) {
          console.error("Heartbeat error:", heartbeatErr);
        }

        const { data: profileData, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("user_id", userId)
          .maybeSingle();

        if (profileError || !profileData) {
          throw new Error("Profile not found. Please contact support.");
        }

        const userRole = profileData.role || loginResult.role || 'student';
        localStorage.setItem(`userRole_${userId}`, userRole);
        localStorage.setItem("last_known_role", userRole);

        await saveLoginInfo(baseEmail, passwordHash);

        const roleConfig = ROLE_CONFIG[userRole as keyof typeof ROLE_CONFIG] || ROLE_CONFIG.student;
        const roleIcon = roleConfig.icon;
        const roleLabel = roleConfig.label;
        const roleColor = roleConfig.color;

        toast({
          title: `Welcome back, ${profileData.name || 'Nurse'}!`,
          description: (
            <div className="flex flex-col gap-1 mt-1">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium">{profileData.name || 'Nurse'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`${roleColor}`}>
                  {React.createElement(roleIcon, { className: "w-4 h-4" })}
                </span>
                <span className="text-sm font-medium capitalize">{roleLabel}</span>
              </div>
              {profileData.institution && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {profileData.institution}
                  </span>
                </div>
              )}
            </div>
          ),
          duration: 6000,
        });

        try {
          const { data: sessionData } = await supabase.auth.getSession();
          const { data: userData } = await supabase.auth.getUser();
          if (userData?.user) {
            localStorage.setItem("supabaseUser", JSON.stringify(userData.user));
          }
          if (sessionData?.session) {
            localStorage.setItem(
              "supabaseUserTokens",
              JSON.stringify({
                access_token: sessionData.session.access_token,
                refresh_token: sessionData.session.refresh_token,
                expires_at: sessionData.session.expires_at,
              })
            );
          }
        } catch { /* ignore quota */ }

        setIsLoading(false);

        setTimeout(() => {
          navigate(`/dashboard/${userRole}`, { replace: true });
        }, 400);

        return;

      } else {
        const saved = await getLoginInfo();
        if (saved && saved.username === baseEmail && saved.passwordHash === passwordHash) {
          const lastRole = localStorage.getItem("last_known_role");
          toast({
            title: "Offline Mode",
            description: "You are logged in with cached credentials.",
            duration: 4000,
          });
          setIsLoading(false);
          const targetRole = lastRole && ['student', 'tutor', 'staff'].includes(lastRole)
            ? lastRole
            : 'student';
          setTimeout(() => {
            navigate(`/dashboard/${targetRole}`, { replace: true });
          }, 300);
          return;
        } else {
          throw new Error("Offline login failed: no cached credentials or wrong password");
        }
      }
    } catch (err: any) {
      console.error("Login error:", err);
      toast({
        title: "Login Failed",
        description: err.message || "Something went wrong. Please try again.",
        variant: "destructive",
        duration: 5000,
      });
      if (isMounted.current) setIsLoading(false);
    }
  }, [isLoading, email, password, navigate, enforceDeviceLimit]);

  const handleExitApp = useCallback(() => setShowExitOverlay(true), []);

  const finalExitAction = useCallback(() => {
    if ((window as any).electronAPI) {
      (window as any).electronAPI.quitApp();
    } else {
      alert("Exit successful. Please close the tab.");
      window.location.href = "https://google.com";
    }
  }, []);

  const state = location.state as { message?: string };

  return (
    <div className="min-h-[100dvh] w-full flex flex-col md:flex-row bg-muted/100 dark:bg-muted/100">
      {/* Exit button — desktop only */}
      <button
        onClick={handleExitApp}
        className="hidden md:flex fixed top-6 left-6 z-[9999]
             bg-white/10 backdrop-blur-md
             hover:bg-white/20 border-0
             text-white/80 hover:text-white
             py-2 px-4 rounded-xl
             transition-all duration-300 active:scale-95
             items-center gap-2.5 group"
      >
        <LogOut className="h-3.5 w-3.5 opacity-70 group-hover:opacity-100 group-hover:text-red-400 transition-all" />
        <span className="text-[11px] font-medium tracking-widest uppercase">
          Exit System
        </span>
      </button>
      {/* Landing page link — desktop only, professional style */}
      <a
        href="https://medrae.vercel.app/"
        target="_blank"
        rel="noopener noreferrer"
        className="hidden md:flex fixed top-6 left-44 z-[9999]
             bg-white/10 backdrop-blur-md
             hover:bg-white/20 border-0
             text-white/80 hover:text-white
             py-2 px-4 rounded-xl
             transition-all duration-300 active:scale-95
             items-center gap-2.5 group"
        aria-label="Learn more about MedRae Nursing"
      >
        <Globe className="h-3.5 w-3.5 opacity-70 group-hover:opacity-100 group-hover:text-emerald-400 transition-all" />
        <span className="text-[11px] font-medium tracking-widest uppercase">
          Learn more about MedRae
        </span>
        <ArrowUpRight className="h-3 w-3 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
      </a>

      <ExitOverlay isOpen={showExitOverlay} onExit={finalExitAction} />

      {/* MOBILE ONLY: fanned-card hero banner above the form */}
      <div className="md:hidden relative w-full overflow-hidden bg-transparent px-4 pt-4 pb-2">
        {/* soft glows — same as the desktop hero behind the logo */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-16 -left-16 h-40 w-40 rounded-full bg-slate-200/60 blur-3xl" />
          <div className="absolute bottom-0 right-0 h-36 w-36 rounded-full bg-blue-100/70 blur-3xl" />
        </div>

        {/* fanned cards — tap anywhere to advance */}
        <button
          type="button"
          onClick={() => setBgIndex((i) => (i + 1) % backgroundImages.length)}
          aria-label="Next image"
          className="relative block mx-auto aspect-[3/4] bg-transparent p-0"
          style={{ width: "min(220px, 30vh)", touchAction: "manipulation" }}
        >
          {backgroundImages.map((img, index) => {
            const total = backgroundImages.length;
            const mid = (total - 1) / 2;
            const offset = index - mid;        // -2.5 … +2.5
            const angle = offset * 9;
            const tx = offset * 22;            // tighter spread for phone
            const ty = Math.abs(offset) * 8;
            const isActive = index === bgIndex;
            const z = isActive ? 50 : 10 + index;

            return (
              <div
                key={index}
                className="absolute inset-0 rounded-xl overflow-hidden
               transition-all duration-700 ease-out
               will-change-transform"
                style={{
                  backgroundImage: `url(/${img})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                  transform: `translate(${tx}px, ${ty}px) rotate(${angle}deg)
                  scale(${isActive ? 1 : 0.94})`,
                  zIndex: z,
                  opacity: isActive ? 1 : 0.92,
                  filter: isActive ? "none" : "brightness(0.72) saturate(0.9)",
                }}
              />
            );
          })}

          {/* flat sheen on active card — no border, no shadow */}
          <div
            className="pointer-events-none absolute inset-0 rounded-xl
           bg-gradient-to-br from-white/15 via-transparent to-slate-900/15"
            style={{ zIndex: 60 }}
          />
        </button>

        {/* optional progress dots */}
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {backgroundImages.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setBgIndex(i)}
              aria-label={`Go to image ${i + 1}`}
              className={`h-1.5 rounded-full transition-all duration-500 ease-out
          ${i === bgIndex ? "w-6 bg-slate-800" : "w-1.5 bg-slate-300 hover:bg-slate-400"}`}
            />
          ))}
        </div>
      </div>
      {/* LEFT: hero (desktop only) — fanned poker-card image stack on white */}
      <div className="hidden md:block md:w-1/2 relative overflow-hidden h-screen sticky top-0 bg-white">
        {/* Soft neutral glows so the white panel isn't flat */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-32 -left-32 h-[420px] w-[420px] rounded-full bg-slate-200/60 blur-[120px]" />
          <div className="absolute bottom-0 right-0 h-[380px] w-[380px] rounded-full bg-blue-100/70 blur-[120px]" />
        </div>

        {/* Fanned cards — tap anywhere on the fan to advance */}
        <div className="absolute inset-0 flex items-center justify-center -translate-y-8">
          <button
            type="button"
            onClick={() => setBgIndex((i) => (i + 1) % backgroundImages.length)}
            aria-label="Next image"
            className="relative block w-[min(58%,420px)] aspect-[3/4] bg-transparent p-0"
            style={{ touchAction: "manipulation" }}
          >
            {backgroundImages.map((img, index) => {
              const total = backgroundImages.length;
              const mid = (total - 1) / 2;
              const offset = index - mid;          // -2.5 … +2.5
              const angle = offset * 9;            // degrees per card
              const tx = offset * 44;              // horizontal spread (px)
              const ty = Math.abs(offset) * 14;    // arc dip toward center
              const isActive = index === bgIndex;
              const z = isActive ? 50 : 10 + index;

              return (
                <div
                  key={index}
                  className="absolute inset-0 rounded-2xl overflow-hidden
                       transition-all duration-700 ease-out
                       will-change-transform"
                  style={{
                    backgroundImage: `url(/${img})`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    transform: `translate(${tx}px, ${ty}px) rotate(${angle}deg)
                          scale(${isActive ? 1 : 0.94})`,
                    zIndex: z,
                    opacity: isActive ? 1 : 0.92,
                    filter: isActive ? "none" : "brightness(0.72) saturate(0.9)",
                  }}
                />
              );
            })}

            {/* Flat sheen on active card — no ring, no shadow */}
            <div
              className="pointer-events-none absolute inset-0 rounded-2xl
                   bg-gradient-to-br from-white/15 via-transparent to-slate-900/15"
              style={{ zIndex: 60 }}
            />
          </button>
        </div>

        {/* Progress dots under the fan */}
        <div className="absolute left-1/2 -translate-x-1/2 bottom-44 z-[65] flex items-center gap-1.5">
          {backgroundImages.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setBgIndex(i)}
              aria-label={`Go to image ${i + 1}`}
              className={`h-1.5 rounded-full transition-all duration-500 ease-out
          ${i === bgIndex ? "w-6 bg-white" : "w-1.5 bg-white/40 hover:bg-white/70"}`}
            />
          ))}
        </div>

        {/* Bottom gradient + copy */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-black/25 pointer-events-none" />
        <div className="absolute bottom-16 left-12 right-12 text-white space-y-4 z-[70]">
          <div className="inline-flex items-center gap-2 bg-blue-600/30 px-3 py-1 rounded-sm text-xs font-semibold tracking-wider uppercase">
            Secure Access
          </div>
          <h1 className="text-5xl font-bold leading-tight">
            Welcome Back to <br />
            <span>
              <span className="text-red-500">
                MedRae
              </span>
              <span className="text-white font-bold"> Nursing</span>
            </span>
          </h1>
          <p className="text-gray-300 text-lg max-w-md">
            Access your medical learning platform and continue your journey to excellence.
          </p>
          <p className="text-gray-400 text-sm italic pt-2">
            We learn with love. We care with heart.
          </p>
        </div>
      </div>
      {/* RIGHT: form — edge-to-edge on mobile, centered on desktop */}
      <div className="w-full md:w-1/2 flex flex-1 md:flex-none items-stretch md:items-center justify-center bg-muted/100 dark:bg-muted/100 px-3 md:px-8 lg:px-12 md:py-10">
        <div className="w-full md:max-w-md flex flex-col">
          {/* Mobile header */}
          <div className="flex flex-col items-center px-2 pt-2 md:pt-0">
            <div className="w-14 h-14 md:w-16 md:h-16 bg-white dark:bg-slate-800 rounded-xl p-3 mb-3 md:mb-4">
              <img
                src="/pwa-192x192.jpeg"
                alt="Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <h1 className="text-slate-800 dark:text-white text-2xl md:text-3xl tracking-tight">
              Welcome Back
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              Sign in to continue your learning
            </p>
            {state?.message && (
              <div className="mt-3 p-2 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg text-xs text-yellow-700 dark:text-yellow-400 text-center max-w-sm w-full">
                {state.message}
              </div>
            )}
          </div>

          {/* Card — flat & full-bleed on mobile, rounded card on desktop */}
          <Card className="w-full bg-white dark:bg-slate-900 border-0 shadow-none rounded-2xl md:rounded-2xl overflow-hidden md:flex-none shadow-[0_4px_16px_rgb(0,0,0,0.04)] md:shadow-[0_8px_30px_rgb(0,0,0,0.06)]">
            <CardHeader className="pt-4 md:pt-8 px-5 md:px-6 pb-2 text-center">
              <CardTitle className="text-xl md:text-2xl font-bold text-slate-800 dark:text-white">
                Sign In
              </CardTitle>
              <CardDescription className="text-slate-500 dark:text-slate-400 font-medium pt-1 text-sm">
                Enter your credentials to continue
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5 md:p-6">
              <div className="space-y-5">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-widest font-bold text-slate-500 dark:text-slate-400 ml-1">
                    Email Address
                  </Label>

                  {/* 🆕 Primary-account warning — appears right before the input */}
                  <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-400 ml-1 pb-1">
                    Use the <b className="text-slate-900 dark:text-white">primary email you registered with </b>
                    every profile (student / tutor / staff) is under this one account.
                  </p>

                  <div className="relative group">
                    <Mail className="absolute left-4 top-3 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                    <Input
                      className="pl-12 h-12 w-full bg-slate-50 dark:bg-slate-800 border-0 rounded-2xl focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500/20 transition-all"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      disabled={isLoading}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center ml-1">
                    <Label className="text-xs uppercase tracking-widest font-bold text-slate-500 dark:text-slate-400">
                      Password
                    </Label>
                    <button
                      onClick={handleForgotPassword}
                      className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                      disabled={isLoading}
                    >
                      Forgot?
                    </button>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-3 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                    <Input
                      type="password"
                      className="pl-12 h-12 w-full bg-slate-50 dark:bg-slate-800 border-0 rounded-2xl focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500/20 transition-all"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      disabled={isLoading}
                    />
                  </div>
                </div>

                <div className="mb-2">
                  <GoogleAuthButton />
                </div>

                <Button
                  disabled={isLoading}
                  onClick={handleLogin}
                  className="w-full h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg shadow-none dark:shadow-blue-900/30 transition-all active:scale-[0.98] mt-2"
                >
                  {isLoading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Authenticating...
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      Log In <LogIn className="w-5 h-5" />
                    </span>
                  )}
                </Button>

                <div className="pt-4 text-center">
                  <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                    New to the platform?{" "}
                    <Link
                      to="/register"
                      className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-bold inline-flex items-center gap-1 group"
                    >
                      Create account{" "}
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Mobile-only: engaging learn-more line */}
          <div className="md:hidden px-2 pt-3 text-center">
            <a
              href="https://medrae.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[12px] leading-snug text-slate-500 hover:text-slate-700 transition-colors group"
            >
              <Globe className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>
                New to nursing?{" "}
                <span className="font-semibold text-blue-600 group-hover:text-blue-700 transition-colors">
                  See how MedRae Nursing
                </span>{" "}
                supports your whole journey  studies, career, and life
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
            </a>
          </div>
          {/* Footer links */}
          <div className="mt-6 md:mt-6 pb-8 md:pb-0 flex justify-center gap-3 px-5">
            <span
              className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer transition-colors"
              onClick={() => navigate("/privacy")}
            >
              Privacy &amp; Policy
            </span>
            <span className="text-[10px] text-slate-300 dark:text-slate-600">•</span>
            <span
              className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer transition-colors"
              onClick={() => navigate("/terms")}
            >
              Terms &amp; Conditions
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}