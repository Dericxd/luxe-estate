"use client";

import { useState, useEffect } from "react";
import { UserProfile, UserRole, UserStatus } from "../../lib/types";
import { useLanguage } from "../../i18n/LanguageContext";

interface AddUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: (user: UserProfile) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AddUserModal = ({
  isOpen,
  onClose,
  onUserCreated,
}: AddUserModalProps) => {
  const { dict } = useLanguage();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>("viewer");
  const [status, setStatus] = useState<UserStatus>("active");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const t = dict.admin.users.addModal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName || !EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMessage(t.validationError);
      return;
    }

    if (password.length < 6) {
      setErrorMessage(t.passwordTooShort);
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: trimmedName,
          email: trimmedEmail,
          password,
          role,
          status,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data?.code === "email_exists") {
          setErrorMessage(t.emailExists);
        } else {
          setErrorMessage(data?.error || t.errorCreate);
        }
        return;
      }

      if (data?.user) {
        onUserCreated(data.user as UserProfile);
        onClose();
      }
    } catch {
      setErrorMessage(t.errorCreate);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-nordic/50 dark:bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-user-modal-title"
        className="relative z-10 w-full max-w-lg rounded-2xl bg-white dark:bg-[#152e2a] border border-nordic/10 dark:border-white/10 shadow-2xl overflow-hidden animate-fade-in-up"
      >
        <div className="flex items-start justify-between px-6 py-5 border-b border-nordic/10 dark:border-white/10">
          <div>
            <h3
              id="add-user-modal-title"
              className="text-lg font-bold text-nordic dark:text-white"
            >
              {t.title}
            </h3>
            <p className="text-xs text-nordic/60 dark:text-gray-400 mt-1">
              {t.subtitle}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label={t.cancel}
            className="p-1.5 rounded-lg text-nordic/50 dark:text-gray-400 hover:bg-nordic/5 dark:hover:bg-white/10 hover:text-nordic dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <span className="material-icons text-xl">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-600 dark:text-red-300 text-xs flex items-center gap-2">
              <span className="material-icons text-base flex-shrink-0">error_outline</span>
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
              {t.fullNameLabel} *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={t.fullNamePlaceholder}
              disabled={submitting}
              className="w-full px-3.5 py-2.5 rounded-lg border border-nordic/15 dark:border-white/10 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
              {t.emailLabel} *
            </label>
            <input
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.emailPlaceholder}
              disabled={submitting}
              className="w-full px-3.5 py-2.5 rounded-lg border border-nordic/15 dark:border-white/10 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
              {t.passwordLabel} *
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                disabled={submitting}
                className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-nordic/15 dark:border-white/10 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? t.hidePassword : t.showPassword}
                className="absolute inset-y-0 right-2.5 flex items-center text-nordic/50 dark:text-gray-400 hover:text-mosque cursor-pointer"
              >
                <span className="material-icons text-lg">
                  {showPassword ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
            <p className="text-[11px] text-nordic/50 dark:text-gray-400 mt-1">
              {t.passwordHint}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
                {t.roleLabel}
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                disabled={submitting}
                className="w-full px-3.5 py-2.5 rounded-lg border border-nordic/15 dark:border-white/10 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all disabled:opacity-60"
              >
                <option value="viewer">{dict.admin.users.roles.viewer}</option>
                <option value="agent">{dict.admin.users.roles.agent}</option>
                <option value="broker">{dict.admin.users.roles.broker}</option>
                <option value="admin">{dict.admin.users.roles.admin}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
                {t.statusLabel}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as UserStatus)}
                disabled={submitting}
                className="w-full px-3.5 py-2.5 rounded-lg border border-nordic/15 dark:border-white/10 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all disabled:opacity-60"
              >
                <option value="active">{dict.admin.users.statuses.active}</option>
                <option value="inactive">{dict.admin.users.statuses.inactive}</option>
                <option value="suspended">{dict.admin.users.statuses.suspended}</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-nordic/10 dark:border-white/10">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-nordic/15 dark:border-white/10 text-xs font-semibold text-nordic/70 dark:text-gray-300 hover:bg-nordic/5 dark:hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-mosque hover:bg-mosque/90 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-60"
            >
              {submitting && (
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              )}
              <span>{submitting ? t.submitting : t.submit}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
