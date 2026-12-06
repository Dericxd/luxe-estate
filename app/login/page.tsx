"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n/LanguageContext";

export default function LoginPage() {
  const { user, signInWithGoogle, signInWithGithub, signInWithPassword } = useAuth();
  const { dict } = useLanguage();
  const router = useRouter();
  const [loadingProvider, setLoadingProvider] = useState<"google" | "github" | "email" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      const params = new URLSearchParams(window.location.search);
      const redirectTo = params.get("redirectTo");
      const target =
        redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")
          ? redirectTo
          : "/";
      router.replace(target);
    }
  }, [user, router]);

  const handleGoogleLogin = async () => {
    try {
      setErrorMessage(null);
      setLoadingProvider("google");
      await signInWithGoogle();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Authentication error");
      setLoadingProvider(null);
    }
  };

  const handleGithubLogin = async () => {
    try {
      setErrorMessage(null);
      setLoadingProvider("github");
      await signInWithGithub();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Authentication error");
      setLoadingProvider(null);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    try {
      setErrorMessage(null);
      setLoadingProvider("email");
      await signInWithPassword(email, password);
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : "";
      const lower = rawMessage.toLowerCase();
      if (lower.includes("not confirmed")) {
        setErrorMessage(dict.login.emailNotConfirmed);
      } else if (!rawMessage || lower.includes("invalid login")) {
        setErrorMessage(dict.login.invalidCredentials);
      } else {
        setErrorMessage(rawMessage);
      }
      setLoadingProvider(null);
    }
  };

  return (
    <div className="font-display bg-background-light dark:bg-background-dark min-h-screen flex items-center justify-center p-4 antialiased text-nordic dark:text-gray-100 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none opacity-40">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-accent/30 rounded-full blur-3xl dark:bg-mosque/10"></div>
        <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-mosque/10 rounded-full blur-3xl"></div>
      </div>

      <main className="w-full max-w-md z-10">
        <div className="text-center mb-10">
          <Link
            href="/"
            className="inline-flex items-center justify-center w-14 h-14 bg-mosque rounded-xl mb-6 shadow-soft text-white hover:opacity-95 transition-opacity"
          >
            <span className="material-symbols-rounded text-3xl">real_estate_agent</span>
          </Link>
          <h1 className="text-3xl font-bold tracking-tight text-nordic dark:text-white mb-2">
            {dict.login.title}
          </h1>
          <p className="text-nordic/60 dark:text-gray-400">
            {dict.login.subtitle}
          </p>
        </div>

        <div className="bg-surface dark:bg-[#152e2a] rounded-2xl shadow-soft p-8 sm:p-10 border border-white/50 dark:border-mosque/20 backdrop-blur-sm">
          {errorMessage && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-600 dark:text-red-300 text-xs text-center">
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-4 mb-6">
            <div>
              <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
                {dict.login.emailLabel}
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={dict.login.emailPlaceholder}
                disabled={loadingProvider !== null}
                className="w-full px-3.5 py-2.5 rounded-lg border border-nordic/15 dark:border-mosque/30 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
                {dict.login.passwordLabel}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={dict.login.passwordPlaceholder}
                  disabled={loadingProvider !== null}
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-nordic/15 dark:border-mosque/30 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? dict.login.hidePassword : dict.login.showPassword}
                  className="absolute inset-y-0 right-2.5 flex items-center text-nordic/50 dark:text-gray-400 hover:text-mosque cursor-pointer"
                >
                  <span className="material-icons text-lg">
                    {showPassword ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loadingProvider !== null}
              className="w-full py-3 rounded-lg bg-mosque hover:bg-mosque/90 text-white font-semibold text-sm transition-all shadow-sm cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
            >
              {loadingProvider === "email" ? dict.login.signingIn : dict.login.signInWithEmail}
            </button>
          </form>

          <div className="relative flex items-center justify-center mb-6">
            <div className="border-t border-nordic/10 dark:border-white/10 w-full"></div>
            <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-nordic/45 dark:text-gray-400 bg-surface dark:bg-[#152e2a] whitespace-nowrap">
              {dict.login.orContinueWith}
            </span>
            <div className="border-t border-nordic/10 dark:border-white/10 w-full"></div>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loadingProvider !== null}
              className="group w-full flex items-center justify-center gap-3 bg-white dark:bg-[#1a3833] border border-gray-100 dark:border-mosque/30 rounded-lg p-3.5 text-nordic dark:text-white font-medium transition-all duration-300 hover:shadow-soft-hover hover:-translate-y-0.5 relative overflow-hidden cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
            >
              <div className="absolute inset-0 bg-accent/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out"></div>
              <svg
                className="w-5 h-5 relative z-10"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                ></path>
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                ></path>
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                ></path>
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                ></path>
              </svg>
              <span className="relative z-10">{dict.login.continueWithGoogle}</span>
            </button>

            <button
              type="button"
              onClick={handleGithubLogin}
              disabled={loadingProvider !== null}
              className="group w-full flex items-center justify-center gap-3 bg-white dark:bg-[#1a3833] border border-gray-100 dark:border-mosque/30 rounded-lg p-3.5 text-nordic dark:text-white font-medium transition-all duration-300 hover:shadow-soft-hover hover:-translate-y-0.5 relative overflow-hidden cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
            >
              <div className="absolute inset-0 bg-accent/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out"></div>
              <svg
                className="w-5 h-5 relative z-10 fill-current text-nordic dark:text-white"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.419-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"></path>
              </svg>
              <span className="relative z-10">{dict.login.continueWithGithub}</span>
            </button>
          </div>

          <p className="mt-8 text-center text-sm text-nordic/70 dark:text-gray-400">
            {dict.login.noAccount}{" "}
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="font-semibold text-mosque hover:text-primary-dark transition-colors cursor-pointer"
            >
              {dict.login.signUp}
            </button>
          </p>
        </div>

        <div className="mt-8 text-center">
          <nav className="flex justify-center gap-6 text-xs text-nordic/50 dark:text-gray-500">
            <a className="hover:text-nordic dark:hover:text-gray-300 transition-colors" href="#">
              {dict.login.privacyPolicy}
            </a>
            <a className="hover:text-nordic dark:hover:text-gray-300 transition-colors" href="#">
              {dict.login.termsOfService}
            </a>
            <a className="hover:text-nordic dark:hover:text-gray-300 transition-colors" href="#">
              {dict.login.helpCenter}
            </a>
          </nav>
        </div>
      </main>
    </div>
  );
}

