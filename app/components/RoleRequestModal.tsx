"use client";

import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../i18n/LanguageContext";
import type { RoleRequest, UserRole } from "../lib/types";

interface RoleRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const REQUESTABLE_ROLES: UserRole[] = ["agent", "broker"];

export const RoleRequestModal = ({ isOpen, onClose }: RoleRequestModalProps) => {
  const { user, role } = useAuth();
  const { dict } = useLanguage();
  const currentRole: UserRole = role ?? "viewer";
  const availableRoles = REQUESTABLE_ROLES.filter((r) => {
    if (currentRole === "viewer") return true;
    if (currentRole === "agent") return r === "broker";
    return false;
  });

  const [latestRequest, setLatestRequest] = useState<RoleRequest | null>(null);
  const [loadingRequest, setLoadingRequest] = useState(true);
  const [requestedRole, setRequestedRole] = useState<UserRole>(
    currentRole === "agent" ? "broker" : "agent"
  );
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    let active = true;

    (async () => {
      try {
        const { data, error } = await supabase
          .from("role_requests")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!active) return;
        if (!error && data) {
          setLatestRequest(data as RoleRequest);
        } else {
          setLatestRequest(null);
        }
      } finally {
        if (active) setLoadingRequest(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isOpen, user]);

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

  if (!isOpen || !user) return null;

  const t = dict.roleRequestModal;
  const hasPending = latestRequest?.status === "pending";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasPending || availableRoles.length === 0) return;

    try {
      setSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      const { data, error } = await supabase
        .from("role_requests")
        .insert({
          user_id: user.id,
          previous_role: currentRole,
          requested_role: requestedRole,
          reason: reason.trim() || null,
          status: "pending",
        })
        .select("*")
        .single();

      if (error) {
        console.error("[RoleRequestModal] Error creating role request:", error.message);
        setErrorMessage(t.errorSubmit);
        return;
      }

      setLatestRequest(data as RoleRequest);
      setSuccessMessage(t.successSubmit);
      setReason("");
    } catch {
      setErrorMessage(t.errorSubmit);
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
        aria-labelledby="role-request-modal-title"
        className="relative z-10 w-full max-w-md rounded-2xl bg-white dark:bg-[#152e2a] border border-nordic/10 dark:border-white/10 shadow-2xl overflow-hidden animate-fade-in-up"
      >
        <div className="flex items-start justify-between px-6 py-5 border-b border-nordic/10 dark:border-white/10">
          <div>
            <h3
              id="role-request-modal-title"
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
            className="p-1.5 rounded-lg text-nordic/50 dark:text-gray-400 hover:bg-nordic/5 dark:hover:bg-white/10 hover:text-nordic dark:hover:text-white transition-colors cursor-pointer"
          >
            <span className="material-icons text-xl">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-hint-green/40 dark:bg-mosque/20 border border-mosque/15">
            <span className="text-xs font-medium text-nordic/75 dark:text-gray-300">
              {t.currentRoleLabel}
            </span>
            <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-mosque text-white">
              {dict.admin.users.roles[currentRole]}
            </span>
          </div>

          {loadingRequest ? (
            <div className="flex justify-center py-4">
              <div className="w-5 h-5 border-2 border-mosque border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <>
              {latestRequest?.status === "pending" && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
                  <span className="material-icons text-base flex-shrink-0">schedule</span>
                  <span>
                    {t.pendingBanner.replace(
                      "{role}",
                      dict.admin.users.roles[latestRequest.requested_role]
                    )}
                  </span>
                </div>
              )}

              {latestRequest?.status === "rejected" && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-600 dark:text-red-300 text-xs flex items-start gap-2">
                  <span className="material-icons text-base flex-shrink-0">info</span>
                  <span>
                    {t.rejectedBanner.replace(
                      "{role}",
                      dict.admin.users.roles[latestRequest.requested_role]
                    )}
                  </span>
                </div>
              )}

              {latestRequest?.status === "approved" && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                  <span className="material-icons text-base flex-shrink-0">check_circle</span>
                  <span>
                    {t.approvedBanner.replace(
                      "{role}",
                      dict.admin.users.roles[latestRequest.requested_role]
                    )}
                  </span>
                </div>
              )}
            </>
          )}

          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 text-red-600 dark:text-red-300 text-xs">
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/40 text-emerald-700 dark:text-emerald-300 text-xs">
              {successMessage}
            </div>
          )}

          {availableRoles.length === 0 ? (
            <p className="text-xs text-nordic/70 dark:text-gray-300 py-2">
              {t.alreadyHighestRole}
            </p>
          ) : (
            !hasPending && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
                    {t.requestedRoleLabel}
                  </label>
                  <select
                    value={requestedRole}
                    onChange={(e) => setRequestedRole(e.target.value as UserRole)}
                    disabled={submitting}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-nordic/15 dark:border-white/10 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all"
                  >
                    {availableRoles.map((r) => (
                      <option key={r} value={r}>
                        {dict.admin.users.roles[r]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-nordic/80 dark:text-gray-300 mb-1.5">
                    {t.reasonLabel}
                  </label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t.reasonPlaceholder}
                    disabled={submitting}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-nordic/15 dark:border-white/10 bg-white dark:bg-[#1a3833] text-nordic dark:text-white text-sm focus:ring-2 focus:ring-mosque focus:outline-none transition-all resize-none"
                  />
                </div>
              </>
            )
          )}

          <p className="text-[11px] text-nordic/50 dark:text-gray-400">
            {t.adminNote}
          </p>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-nordic/10 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg border border-nordic/15 dark:border-white/10 text-xs font-semibold text-nordic/70 dark:text-gray-300 hover:bg-nordic/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            {availableRoles.length > 0 && !hasPending && (
              <button
                type="submit"
                disabled={submitting || loadingRequest}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-mosque hover:bg-mosque/90 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting && (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                )}
                <span>{submitting ? t.submitting : t.submit}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
