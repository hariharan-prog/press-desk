"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Newspaper,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import { EMPTY_MANIFEST, fetchManifest } from "@/lib/data";
import type { Manifest } from "@/types/epaper";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LAST_EMAIL_KEY = "pressdesk_last_email";
const THEME_STORAGE_KEY = "pressdesk_theme";

type AuthView = "signin" | "signup" | "reset";

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const initialMode: AuthView =
    searchParams.get("mode") === "signup" ? "signup" : "signin";

  const [manifest, setManifest] = useState<Manifest>(EMPTY_MANIFEST);
  const [view, setView] = useState<AuthView>(initialMode);
  const [isDark, setIsDark] = useState(false);

  // Sign-in state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  // Sign-up state
  const [fullName, setFullName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Reset state
  const [resetEmail, setResetEmail] = useState("");
  const [resetting, setResetting] = useState(false);

  // Feedback
  const [alert, setAlert] = useState<{
    type: "error" | "success" | "info";
    text: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setView(searchParams.get("mode") === "signup" ? "signup" : "signin");
  }, [searchParams]);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    try {
      const saved = localStorage.getItem(LAST_EMAIL_KEY);
      if (saved) {
        setEmail(saved);
        setRemember(true);
      }
    } catch {
      // Ignore storage errors
    }
    void fetchManifest().then(setManifest);
  }, []);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleCapsCheck = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState("CapsLock"));
  };

  const switchMode = (target: AuthView) => {
    setAlert(null);
    setView(target);
  };

  const handleSignIn = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAlert(null);

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setAlert({ type: "error", text: "Please enter a valid email address." });
      return;
    }
    if (!password) {
      setAlert({ type: "error", text: "Please enter your password." });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      const data = (await res.json()) as { error?: string; user?: { email: string } };
      if (!res.ok) {
        setAlert({
          type: "error",
          text: data.error ?? "Invalid email or password.",
        });
        return;
      }

      try {
        if (remember) {
          localStorage.setItem(LAST_EMAIL_KEY, trimmedEmail);
        } else {
          localStorage.removeItem(LAST_EMAIL_KEY);
        }
      } catch {
        // Ignore storage errors
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setAlert({
        type: "error",
        text: "Network error while signing in. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAlert(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setAlert({ type: "error", text: "Please enter your full name." });
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setAlert({ type: "error", text: "Please enter a valid email address." });
      return;
    }
    if (password.length < 6) {
      setAlert({
        type: "error",
        text: "Password must be at least 6 characters.",
      });
      return;
    }
    if (password !== confirmPassword) {
      setAlert({
        type: "error",
        text: "Passwords do not match.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          password,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        requiresEmailConfirmation?: boolean;
        message?: string;
      };
      if (!res.ok) {
        setAlert({
          type: "error",
          text: data.error ?? "Could not create your account.",
        });
        return;
      }

      if (data.requiresEmailConfirmation) {
        setAlert({
          type: "success",
          text:
            data.message ??
            "Account created! Check your email to confirm, then sign in.",
        });
        setView("signin");
        return;
      }

      try {
        localStorage.setItem(LAST_EMAIL_KEY, trimmedEmail);
      } catch {
        // Ignore storage errors
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setAlert({
        type: "error",
        text: "Network error while creating account. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAlert(null);
    const trimmed = resetEmail.trim();
    if (!EMAIL_REGEX.test(trimmed)) {
      setAlert({ type: "error", text: "Please enter a valid email address." });
      return;
    }
    setResetting(true);
    window.setTimeout(() => {
      setResetting(false);
      setAlert({
        type: "success",
        text: `If an account exists for ${trimmed}, contact your PressDesk administrator to reset your password.`,
      });
    }, 500);
  };

  const liveEditions = manifest.totalEditions;
  const liveLanguages = manifest.languages.length;

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-[minmax(420px,1.08fr)_minmax(380px,1fr)] bg-[var(--paper-bg)]">
      {/* Left Editorial Showcase Panel */}
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#14202e] via-[#0e1722] to-[#091018] p-12 text-[#f4f1ea]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(244,241,234,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(244,241,234,0.18) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
            maskImage: "radial-gradient(ellipse at 25% 25%, #000 0%, transparent 72%)",
            WebkitMaskImage: "radial-gradient(ellipse at 25% 25%, #000 0%, transparent 72%)",
          }}
        />

        <Link href="/" className="relative z-10 flex items-center gap-3 w-fit">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-white/10">
            <Newspaper className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="font-editorial text-lg font-bold tracking-tight">PressDesk</div>
            <div className="text-[11px] uppercase tracking-widest text-[#f4f1ea]/60">
              ePaper Automation
            </div>
          </div>
        </Link>

        <div className="relative z-10 my-10 max-w-lg">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-[#f4f1ea]/85">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.22)]" />
            Subscriber Access Portal
          </div>

          <h1 className="mt-5 font-editorial text-5xl font-bold leading-[1.08] tracking-tight text-[#faf8f3]">
            Every edition,
            <br />
            <span className="italic font-normal text-[#d9c7a7]">harvested, indexed,</span>
            <br />
            and ready to read.
          </h1>

          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#f4f1ea]/70">
            Browse the newsstand freely, then sign in or create an account to read
            complete daily regional PDF editions and categorized news stories.
          </p>

          <div className="mt-8 rounded-2xl border border-white/15 bg-white/5 p-5 shadow-2xl backdrop-blur-md">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-[#f4f1ea]/55">
                  Live Manifest Bridge
                </div>
                <div className="mt-1 text-base font-semibold text-[#faf8f3]">
                  {liveEditions > 0
                    ? `${liveEditions} Live ePaper PDFs Ready`
                    : "Daily Edition Scheduler"}
                </div>
              </div>
              <span className="rounded-full border border-[#d9c7a7]/30 bg-[#d9c7a7]/15 px-2.5 py-0.5 font-mono text-[11px] text-[#f5dcb6]">
                {liveLanguages > 0 ? `${liveLanguages} Languages` : "07:30 IST"}
              </span>
            </div>

            <ul className="mt-3.5 space-y-2.5 text-sm">
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5 text-[#f4f1ea]/90">
                  <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-emerald-300 text-[#0e1722]">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                  Persistent encrypted account storage
                </span>
                <span className="font-mono text-[11px] text-[#f4f1ea]/55">scrypt</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5 text-[#f4f1ea]/90">
                  <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-emerald-300 text-[#0e1722]">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                  Full multi-page PDF reader unlocked
                </span>
                <span className="font-mono text-[11px] text-[#f4f1ea]/55">In-App</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5 text-[#f4f1ea]/90">
                  <span className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-emerald-300 text-[#0e1722]">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                  Daily automated harvest at 07:30 IST
                </span>
                <span className="font-mono text-[11px] text-[#f4f1ea]/55">
                  {manifest.availableDates[0] ?? "Live"}
                </span>
              </li>
            </ul>
          </div>
        </div>

        <footer className="relative z-10 flex flex-wrap items-center gap-2.5 text-xs text-[#f4f1ea]/50">
          <span>Newsroom Ops Console</span>
          <span aria-hidden="true">·</span>
          <span>Regional Multi-Edition Sync</span>
          <span aria-hidden="true">·</span>
          <span>In-App PDF Reader</span>
        </footer>
      </section>

      {/* Right Authentication Panel */}
      <section className="relative flex flex-col items-center justify-center px-5 py-14">
        <div className="absolute right-5 top-5 flex items-center gap-2">
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
          >
            <Newspaper className="h-3.5 w-3.5" />
            Newsstand
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ink-border)] bg-[var(--paper-surface)] text-[var(--ink-primary)] hover:bg-[var(--paper-subtle)]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="w-full max-w-[430px] rounded-2xl border border-[var(--ink-border)] bg-[var(--paper-surface)] p-7 sm:p-9 shadow-sm">
          {/* Mobile Brand */}
          <div className="mb-5 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#14202e] text-[#f6f3ed] dark:bg-[#5b93d6] dark:text-[#0f141b]">
              <Newspaper className="h-5 w-5" />
            </div>
            <div className="font-editorial text-lg font-bold text-[var(--ink-primary)]">
              PressDesk{" "}
              <span className="font-sans text-xs font-normal text-[var(--ink-secondary)]">
                ePaper
              </span>
            </div>
          </div>

          {view !== "reset" && (
            <div
              className="mb-6 grid grid-cols-2 rounded-lg border border-[var(--ink-border)] bg-[var(--paper-subtle)] p-1"
              role="tablist"
              aria-label="Authentication mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === "signin"}
                onClick={() => switchMode("signin")}
                className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                  view === "signin"
                    ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "signup"}
                onClick={() => switchMode("signup")}
                className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                  view === "signup"
                    ? "bg-[var(--paper-surface)] text-[var(--ink-primary)] shadow-sm"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Sign up
              </button>
            </div>
          )}

          {nextPath !== "/" && view !== "reset" && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              Sign in or create an account to continue reading your selected newspaper.
            </div>
          )}

          {alert && (
            <div
              role="alert"
              className={`mb-4 rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${
                alert.type === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                  : alert.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200"
              }`}
            >
              {alert.text}
            </div>
          )}

          {view === "signin" && (
            <>
              <header className="mb-5">
                <h2 className="font-editorial text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                  Welcome back
                </h2>
                <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                  Sign in with your stored account to unlock all ePapers and news.
                </p>
              </header>

              <form onSubmit={(e) => void handleSignIn(e)} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="signin-email"
                    className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
                    <input
                      id="signin-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                      className="h-11 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="signin-password"
                      className="text-xs font-semibold text-[var(--ink-primary)]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email.trim());
                        switchMode("reset");
                      }}
                      className="text-xs font-medium text-[var(--accent-press)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
                    <input
                      id="signin-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={handleCapsCheck}
                      onKeyUp={handleCapsCheck}
                      onBlur={() => setCapsLockOn(false)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      required
                      className="h-11 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-9 pr-10 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {capsLockOn && (
                    <p className="mt-1 font-mono text-[10px] text-amber-600 dark:text-amber-400">
                      Caps Lock is on
                    </p>
                  )}
                </div>

                <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--ink-border)] accent-[#1e3a5f]"
                  />
                  Remember my email on this device
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#14202e] text-sm font-semibold text-[#f6f3ed] transition-colors hover:bg-[#1e3a5f] disabled:opacity-70 dark:bg-[#5b93d6] dark:text-[#0f141b] dark:hover:bg-[#77a8e0]"
                >
                  {submitting && (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white dark:border-black/25 dark:border-t-black" />
                  )}
                  {submitting ? "Signing in…" : "Sign in"}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-[var(--ink-secondary)]">
                New to PressDesk?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="font-semibold text-[var(--accent-press)] hover:underline"
                >
                  Create an account
                </button>
              </p>
            </>
          )}

          {view === "signup" && (
            <>
              <header className="mb-5">
                <h2 className="font-editorial text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                  Create your account
                </h2>
                <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                  Register once to unlock all 52 regional newspapers and daily PDFs.
                </p>
              </header>

              <form onSubmit={(e) => void handleSignUp(e)} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="signup-name"
                    className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
                    <input
                      id="signup-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      autoComplete="name"
                      required
                      className="h-11 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-email"
                    className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
                    <input
                      id="signup-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                      className="h-11 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-password"
                    className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Password (min 6 characters)
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
                    <input
                      id="signup-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a password"
                      autoComplete="new-password"
                      required
                      className="h-11 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-9 pr-10 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--paper-subtle)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="signup-confirm"
                    className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
                    <input
                      id="signup-confirm"
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      required
                      className="h-11 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-9 pr-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#14202e] text-sm font-semibold text-[#f6f3ed] transition-colors hover:bg-[#1e3a5f] disabled:opacity-70 dark:bg-[#5b93d6] dark:text-[#0f141b] dark:hover:bg-[#77a8e0]"
                >
                  {submitting && (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white dark:border-black/25 dark:border-t-black" />
                  )}
                  {submitting ? "Creating account…" : "Create account & continue"}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-[var(--ink-secondary)]">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="font-semibold text-[var(--accent-press)] hover:underline"
                >
                  Sign in
                </button>
              </p>
            </>
          )}

          {view === "reset" && (
            <>
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </button>

              <header className="mb-5">
                <h2 className="font-editorial text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                  Reset password
                </h2>
                <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                  Enter your registered email to request a password reset.
                </p>
              </header>

              <form onSubmit={handleReset} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="reset-email"
                    className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
                    <input
                      id="reset-email"
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="h-11 w-full rounded-lg border border-[var(--ink-border)] bg-[var(--paper-bg)] pl-9 pr-3 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-press)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-press)]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={resetting}
                  className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[#14202e] text-sm font-semibold text-[#f6f3ed] hover:bg-[#1e3a5f] disabled:opacity-70 dark:bg-[#5b93d6] dark:text-[#0f141b]"
                >
                  {resetting ? "Submitting…" : "Request reset"}
                </button>
              </form>
            </>
          )}
        </div>

        <p className="mt-6 text-xs text-[var(--ink-secondary)]">
          © 2026 PressDesk ePaper Automation
        </p>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-secondary)]">
          Loading sign in…
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
