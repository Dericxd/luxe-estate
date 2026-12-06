"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { RoleRequest, UserProfile, UserRole, UserStatus } from "../../lib/types";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../i18n/LanguageContext";
import { AddUserModal } from "./AddUserModal";
import { EditUserModal } from "./EditUserModal";

const ROLE_OPTIONS: { value: UserRole; icon: string }[] = [
  { value: "admin", icon: "shield" },
  { value: "broker", icon: "business_center" },
  { value: "agent", icon: "support_agent" },
  { value: "viewer", icon: "visibility" },
];

const ROLE_ICON_MAP: Record<UserRole, string> = {
  admin: "shield",
  broker: "business_center",
  agent: "support_agent",
  viewer: "visibility",
};

export const AdminUsersView = () => {
  const { dict } = useLanguage();
  const { user: currentUser, updateUserRole } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [pendingRequests, setPendingRequests] = useState<RoleRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedTab, setSelectedTab] = useState<"all" | UserRole>("all");
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [processingRequestId, setProcessingRequestId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  const fetchPendingRequests = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("role_requests")
        .select("*, user_roles(email, full_name, avatar_url, role)")
        .eq("status", "pending")
        .order("created_at", { ascending: false });

      if (!error && data) {
        setPendingRequests(data as RoleRequest[]);
      }
    } catch {
      // Tabla opcional hasta ejecutar setup-role-requests.sql
    }
  }, []);

  const fetchUsers = useCallback(async (withSpinner = true) => {
    try {
      if (withSpinner) setLoading(true);
      const { data, error } = await supabase
        .from("user_roles")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[AdminUsersView] Error fetching users:", error.message);
        if (currentUser) {
          setUsers([
            {
              id: currentUser.id,
              email: currentUser.email || "user@luxeestate.com",
              full_name:
                currentUser.user_metadata?.full_name ||
                currentUser.user_metadata?.name ||
                "Admin User",
              avatar_url:
                currentUser.user_metadata?.avatar_url ||
                currentUser.user_metadata?.picture ||
                null,
              role: "admin",
              status: "active",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          ]);
        }
      } else if (data) {
        setUsers(data as UserProfile[]);
      }
    } catch (err) {
      console.error("[AdminUsersView] Unexpected error:", err);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await Promise.all([fetchUsers(false), fetchPendingRequests()]);
    })();
    return () => {
      active = false;
    };
  }, [fetchUsers, fetchPendingRequests]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest("[data-role-dropdown]")) {
        setOpenDropdownId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDropdownId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleRoleChange = async (userId: string, newRole: UserRole, newStatus?: UserStatus) => {
    try {
      setUpdatingId(userId);
      setOpenDropdownId(null);
      await updateUserRole(userId, newRole, newStatus);

      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? { ...u, role: newRole, ...(newStatus ? { status: newStatus } : {}) }
            : u
        )
      );

      showToast(dict.admin.users.successUpdate);
    } catch (err) {
      const supaErr = err as { code?: string; message?: string; details?: string } | null;
      console.error("[AdminUsersView] Error changing role:", {
        code: supaErr?.code,
        message: supaErr?.message,
        details: supaErr?.details,
      });
      const detail =
        supaErr?.code === "42501" && supaErr?.message
          ? supaErr.message
          : dict.admin.users.errorUpdate;
      showToast(detail);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleApproveRequest = async (req: RoleRequest) => {
    try {
      setProcessingRequestId(req.id);
      await updateUserRole(req.user_id, req.requested_role);

      const { error } = await supabase
        .from("role_requests")
        .update({
          status: "approved",
          reviewed_by: currentUser?.id ?? null,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", req.id);

      if (error) throw error;

      setUsers((prev) =>
        prev.map((u) =>
          u.id === req.user_id ? { ...u, role: req.requested_role } : u
        )
      );
      setPendingRequests((prev) => prev.filter((item) => item.id !== req.id));
      showToast(dict.admin.users.requests.successApprove);
    } catch (err) {
      const supaErr = err as { code?: string; message?: string; details?: string } | null;
      console.error("[AdminUsersView] Error approving request:", {
        code: supaErr?.code,
        message: supaErr?.message,
        details: supaErr?.details,
      });
      const detail =
        supaErr?.code === "42501" && supaErr?.message
          ? supaErr.message
          : dict.admin.users.requests.errorAction;
      showToast(detail);
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleRejectRequest = async (req: RoleRequest) => {
    try {
      setProcessingRequestId(req.id);
      const { error } = await supabase
        .from("role_requests")
        .update({
          status: "rejected",
          reviewed_by: currentUser?.id ?? null,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", req.id);

      if (error) throw error;

      setPendingRequests((prev) => prev.filter((item) => item.id !== req.id));
      showToast(dict.admin.users.requests.successReject);
    } catch (err) {
      console.error("[AdminUsersView] Error rejecting request:", err);
      showToast(dict.admin.users.requests.errorAction);
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleUserCreated = (newUser: UserProfile) => {
    setUsers((prev) => [newUser, ...prev.filter((u) => u.id !== newUser.id)]);
    showToast(dict.admin.users.addModal.successCreate);
  };

  const handleUserUpdated = (updatedUser: UserProfile) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    showToast(dict.admin.users.editModal.successUpdate);
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchSearch =
        search === "" ||
        (u.full_name && u.full_name.toLowerCase().includes(search.toLowerCase())) ||
        u.email.toLowerCase().includes(search.toLowerCase()) ||
        u.id.toLowerCase().includes(search.toLowerCase());

      const matchTab = selectedTab === "all" || u.role === selectedTab;
      return matchSearch && matchTab;
    });
  }, [users, search, selectedTab]);

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case "admin":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-nordic text-white">
            {dict.admin.users.roles.admin}
          </span>
        );
      case "broker":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-mosque/15 text-mosque dark:text-[#06f9d0]">
            {dict.admin.users.roles.broker}
          </span>
        );
      case "agent":
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
            {dict.admin.users.roles.agent}
          </span>
        );
      case "viewer":
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400">
            {dict.admin.users.roles.viewer}
          </span>
        );
    }
  };

  const getStatusBadge = (status: UserStatus) => {
    if (status === "active") {
      return (
        <div className="flex items-center text-xs text-nordic/70 dark:text-gray-300">
          <span className="material-icons text-[14px] mr-1 text-mosque">check_circle</span>
          {dict.admin.users.statuses.active}
        </div>
      );
    }
    if (status === "suspended") {
      return (
        <div className="flex items-center text-xs text-red-600 dark:text-red-400 font-medium">
          <span className="material-icons text-[14px] mr-1">block</span>
          {dict.admin.users.statuses.suspended}
        </div>
      );
    }
    return (
      <div className="flex items-center text-xs text-nordic/40 dark:text-gray-500">
        <span className="material-icons text-[14px] mr-1">schedule</span>
        {dict.admin.users.statuses.inactive}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {isAddModalOpen && (
        <AddUserModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onUserCreated={handleUserCreated}
        />
      )}

      {editingUser && (
        <EditUserModal
          user={editingUser}
          isSelf={currentUser?.id === editingUser.id}
          onClose={() => setEditingUser(null)}
          onUserUpdated={handleUserUpdated}
        />
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-nordic text-white px-5 py-3 rounded-xl shadow-dropdown flex items-center gap-3 text-sm animate-fade-in-up">
          <span className="material-icons text-mosque text-lg">info</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header and Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-nordic dark:text-white">
            {dict.admin.users.title}
          </h2>
          <p className="text-nordic/60 dark:text-gray-400 mt-1 text-sm">
            {dict.admin.users.subtitle}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
          <div className="relative group w-full md:w-80">
            <span className="material-icons absolute inset-y-0 left-3 flex items-center text-nordic/40 text-xl pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.admin.users.searchPlaceholder}
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-nordic/10 dark:border-white/10 bg-white dark:bg-[#152e2a] text-nordic dark:text-white text-sm shadow-soft focus:ring-2 focus:ring-mosque focus:outline-none transition-all"
            />
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                fetchUsers();
                fetchPendingRequests();
              }}
              title="Recargar usuarios"
              className="p-2.5 border border-nordic/10 dark:border-white/10 rounded-lg bg-white dark:bg-[#152e2a] text-nordic/70 dark:text-gray-300 hover:text-mosque hover:bg-hint-green/20 transition-colors shadow-soft cursor-pointer"
            >
              <span className="material-icons text-lg">refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center justify-center px-4 py-2.5 border border-mosque text-sm font-medium rounded-lg text-mosque dark:text-[#06f9d0] dark:border-[#06f9d0]/60 bg-transparent hover:bg-mosque hover:text-white dark:hover:bg-mosque dark:hover:text-white focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-mosque transition-colors whitespace-nowrap cursor-pointer shadow-sm"
            >
              <span className="material-icons text-lg mr-2">add</span>
              <span>{dict.admin.users.addUser}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pending Role Requests */}
      {pendingRequests.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-700/40 bg-amber-50/70 dark:bg-amber-950/20 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="material-icons text-amber-600 dark:text-amber-400">
                pending_actions
              </span>
              <div>
                <h3 className="text-sm font-bold text-nordic dark:text-white flex items-center gap-2">
                  <span>{dict.admin.users.requests.title}</span>
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-500 text-white">
                    {pendingRequests.length}
                  </span>
                </h3>
                <p className="text-xs text-nordic/60 dark:text-gray-400">
                  {dict.admin.users.requests.subtitle}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {pendingRequests.map((req) => {
              const isProcessing = processingRequestId === req.id;
              const reqUser = req.user_roles;
              return (
                <div
                  key={req.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg bg-white dark:bg-[#152e2a] border border-nordic/10 dark:border-white/10 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-nordic dark:text-white truncate">
                        {reqUser?.full_name || reqUser?.email || req.user_id.slice(0, 8)}
                      </span>
                      {reqUser?.email && (
                        <span className="text-xs text-nordic/60 dark:text-gray-400 truncate">
                          ({reqUser.email})
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                      <span className="text-nordic/60 dark:text-gray-400">
                        {dict.admin.users.roles[req.previous_role]}
                      </span>
                      <span className="material-icons text-[14px] text-mosque">
                        arrow_forward
                      </span>
                      <span className="font-semibold text-mosque dark:text-[#06f9d0]">
                        {dict.admin.users.requests.requestedRole}:{" "}
                        {dict.admin.users.roles[req.requested_role]}
                      </span>
                    </div>
                    <p className="text-xs text-nordic/60 dark:text-gray-400 mt-1">
                      <span className="font-medium">{dict.admin.users.requests.reason}:</span>{" "}
                      {req.reason || dict.admin.users.requests.noReason}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleRejectRequest(req)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-800/50 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isProcessing
                        ? dict.admin.users.requests.rejecting
                        : dict.admin.users.requests.reject}
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleApproveRequest(req)}
                      className="px-3 py-1.5 rounded-lg bg-mosque hover:bg-mosque/90 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isProcessing
                        ? dict.admin.users.requests.approving
                        : dict.admin.users.requests.approve}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 sm:gap-6 border-b border-nordic/10 dark:border-white/10 overflow-x-auto pb-px">
        <button
          onClick={() => setSelectedTab("all")}
          className={`pb-3 text-sm font-semibold whitespace-nowrap transition-colors ${
            selectedTab === "all"
              ? "text-mosque border-b-2 border-mosque font-bold"
              : "text-nordic/60 dark:text-gray-400 hover:text-nordic dark:hover:text-white"
          }`}
        >
          {dict.admin.users.tabs.all}
        </button>
        <button
          onClick={() => setSelectedTab("admin")}
          className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors ${
            selectedTab === "admin"
              ? "text-mosque border-b-2 border-mosque font-bold"
              : "text-nordic/60 dark:text-gray-400 hover:text-nordic dark:hover:text-white"
          }`}
        >
          {dict.admin.users.tabs.admins}
        </button>
        <button
          onClick={() => setSelectedTab("broker")}
          className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors ${
            selectedTab === "broker"
              ? "text-mosque border-b-2 border-mosque font-bold"
              : "text-nordic/60 dark:text-gray-400 hover:text-nordic dark:hover:text-white"
          }`}
        >
          {dict.admin.users.tabs.brokers}
        </button>
        <button
          onClick={() => setSelectedTab("agent")}
          className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors ${
            selectedTab === "agent"
              ? "text-mosque border-b-2 border-mosque font-bold"
              : "text-nordic/60 dark:text-gray-400 hover:text-nordic dark:hover:text-white"
          }`}
        >
          {dict.admin.users.tabs.agents}
        </button>
        <button
          onClick={() => setSelectedTab("viewer")}
          className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors ${
            selectedTab === "viewer"
              ? "text-mosque border-b-2 border-mosque font-bold"
              : "text-nordic/60 dark:text-gray-400 hover:text-nordic dark:hover:text-white"
          }`}
        >
          {dict.admin.users.tabs.viewers}
        </button>
      </div>

      {/* Table Column Labels for Desktop */}
      <div className="hidden md:grid grid-cols-12 gap-4 px-6 text-xs font-semibold uppercase tracking-wider text-nordic/50 dark:text-gray-400 mb-1">
        <div className="col-span-5">{dict.admin.users.tableHeaders.details}</div>
        <div className="col-span-3">{dict.admin.users.tableHeaders.roleStatus}</div>
        <div className="col-span-2">{dict.admin.users.tableHeaders.registered}</div>
        <div className="col-span-2 text-right">{dict.admin.users.tableHeaders.actions}</div>
      </div>

      {/* User Directory Cards */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-nordic/50">
          <div className="w-8 h-8 border-4 border-mosque border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">Cargando usuarios...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="bg-white dark:bg-[#152e2a] rounded-xl p-12 text-center text-nordic/50 dark:text-gray-400 border border-nordic/10 dark:border-white/5">
          <span className="material-icons text-4xl mb-2 text-nordic/30">people_outline</span>
          <p className="text-sm">{dict.admin.users.noUsersFound}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredUsers.map((u) => {
            const shortId = u.id ? u.id.slice(0, 8).toUpperCase() : "USR";
            const isSelf = currentUser?.id === u.id;
            const isDropdownOpen = openDropdownId === u.id;
            const isUpdating = updatingId === u.id;

            return (
              <div
                key={u.id}
                className={`group relative rounded-xl p-4 sm:p-5 shadow-soft border transition-all flex flex-col md:grid md:grid-cols-12 gap-4 items-center ${
                  u.role === "admin"
                    ? "bg-hint-green/40 dark:bg-mosque/20 border-mosque/20"
                    : "bg-white dark:bg-[#152e2a] border-nordic/5 dark:border-white/5 hover:border-mosque/20 hover:bg-hint-green/10"
                }`}
              >
                {/* Details */}
                <div className="col-span-12 md:col-span-5 flex items-center w-full">
                  <div className="relative flex-shrink-0">
                    {u.avatar_url ? (
                      <img
                        alt={u.full_name || u.email}
                        src={u.avatar_url}
                        className="h-12 w-12 rounded-full object-cover border-2 border-white dark:border-mosque"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-mosque/15 text-mosque font-bold flex items-center justify-center border-2 border-white dark:border-mosque text-lg">
                        {(u.full_name || u.email || "U")[0].toUpperCase()}
                      </div>
                    )}
                    <span
                      className={`absolute bottom-0 right-0 block h-3 w-3 rounded-full ring-2 ring-white dark:ring-[#152e2a] ${
                        u.status === "active"
                          ? "bg-emerald-500"
                          : u.status === "suspended"
                          ? "bg-red-500"
                          : "bg-gray-400"
                      }`}
                    />
                  </div>

                  <div className="ml-4 overflow-hidden flex-1">
                    <div className="flex items-center gap-2">
                      <div className="text-sm font-bold text-nordic dark:text-white truncate">
                        {u.full_name || "Usuario"}
                      </div>
                      {isSelf && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-mosque/10 text-mosque font-semibold">
                          Tú
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-nordic/70 dark:text-gray-300 truncate">
                      {u.email}
                    </div>
                    <div className="mt-1 text-[10px] px-2 py-0.5 inline-block bg-white/70 dark:bg-white/10 rounded text-nordic/60 dark:text-gray-400">
                      ID: #{shortId}
                    </div>
                  </div>
                </div>

                {/* Role & Status */}
                <div className="col-span-12 md:col-span-3 w-full flex items-center justify-between md:justify-start gap-4">
                  {getRoleBadge(u.role)}
                  {getStatusBadge(u.status)}
                </div>

                {/* Registered Date */}
                <div className="col-span-12 md:col-span-2 w-full">
                  <div className="text-[10px] uppercase tracking-wider text-nordic/40 dark:text-gray-500">
                    {dict.admin.users.tableHeaders.registered}
                  </div>
                  <div className="text-xs font-semibold text-nordic dark:text-white mt-0.5">
                    {new Date(u.created_at).toLocaleDateString()}
                  </div>
                </div>

                {/* Actions / Edit & Change Role Dropdown */}
                <div
                  data-role-dropdown
                  className="col-span-12 md:col-span-2 w-full flex items-center justify-end gap-2 relative"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenDropdownId(null);
                      setEditingUser(u);
                    }}
                    title={dict.admin.users.editUser}
                    aria-label={`${dict.admin.users.editUser}: ${u.full_name || u.email}`}
                    className="inline-flex items-center justify-center p-1.5 border border-nordic/15 dark:border-white/10 rounded-lg bg-white dark:bg-[#1a3833] text-nordic/70 dark:text-gray-300 hover:border-mosque hover:text-mosque transition-all shadow-sm cursor-pointer"
                  >
                    <span className="material-icons text-[16px]">edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={isUpdating}
                    title={dict.admin.users.changeRole}
                    aria-label={`${dict.admin.users.changeRole}: ${dict.admin.users.roles[u.role]}`}
                    aria-expanded={isDropdownOpen}
                    onClick={() =>
                      setOpenDropdownId(isDropdownOpen ? null : u.id)
                    }
                    className={`inline-flex items-center px-3 py-1.5 border text-xs font-semibold rounded-lg shadow-sm transition-all w-full md:w-auto justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                      isDropdownOpen
                        ? "bg-mosque text-white border-mosque shadow-md"
                        : "border-nordic/15 dark:border-white/10 bg-white dark:bg-[#1a3833] text-nordic dark:text-white hover:border-mosque hover:text-mosque"
                    }`}
                  >
                    <span className="material-icons text-[15px]">
                      {ROLE_ICON_MAP[u.role]}
                    </span>
                    <span className="truncate">{dict.admin.users.roles[u.role]}</span>
                    <span className="material-icons text-[16px]">
                      {isDropdownOpen ? "expand_less" : "expand_more"}
                    </span>
                  </button>

                  {/* Dropdown Menu */}
                  {isDropdownOpen && (
                    <div className="absolute top-full right-0 mt-2 w-56 rounded-xl shadow-dropdown bg-white dark:bg-[#152e2a] border border-nordic/10 dark:border-white/10 focus:outline-none overflow-hidden z-50 origin-top-right animate-fade-in-down py-1">
                      <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-nordic/40 dark:text-gray-400 border-b border-nordic/5 dark:border-white/5 flex items-center justify-between">
                        <span>{dict.admin.users.selectRole}</span>
                        <span className="text-mosque dark:text-[#06f9d0]">
                          {dict.admin.users.roles[u.role]}
                        </span>
                      </div>

                      {ROLE_OPTIONS.map((option) => {
                        const isSelected = u.role === option.value;
                        const isProtectedSelf = isSelf && option.value !== "admin";
                        return (
                          <button
                            key={option.value}
                            type="button"
                            disabled={isProtectedSelf}
                            title={
                              isProtectedSelf
                                ? dict.admin.users.selfRoleProtected
                                : undefined
                            }
                            aria-current={isSelected ? "true" : undefined}
                            onClick={() => {
                              if (isSelected) {
                                setOpenDropdownId(null);
                                return;
                              }
                              handleRoleChange(u.id, option.value);
                            }}
                            className={`group w-full flex items-center px-4 py-2.5 text-xs text-left transition-colors ${
                              isProtectedSelf
                                ? "opacity-45 cursor-not-allowed text-nordic/50 dark:text-gray-500"
                                : isSelected
                                ? "bg-mosque/15 dark:bg-mosque/30 text-mosque dark:text-[#06f9d0] font-bold cursor-pointer"
                                : "text-nordic dark:text-gray-200 hover:bg-hint-green/30 dark:hover:bg-white/5 cursor-pointer"
                            }`}
                          >
                            <span
                              className={`material-icons text-sm mr-2.5 ${
                                isSelected
                                  ? "text-mosque dark:text-[#06f9d0]"
                                  : "text-nordic/50 dark:text-gray-400 group-hover:text-mosque"
                              }`}
                            >
                              {option.icon}
                            </span>
                            <span className="flex-1">
                              {dict.admin.users.roles[option.value]}
                            </span>
                            {isSelected && (
                              <span className="material-icons text-sm ml-2 text-mosque dark:text-[#06f9d0]">
                                check
                              </span>
                            )}
                          </button>
                        );
                      })}

                      <div className="border-t border-nordic/10 dark:border-white/10 my-1"></div>

                      {u.status === "suspended" ? (
                        <button
                          onClick={() => handleRoleChange(u.id, u.role, "active")}
                          className="w-full flex items-center px-4 py-2.5 text-xs text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-colors text-left cursor-pointer"
                        >
                          <span className="material-icons text-sm mr-2.5">check_circle</span>
                          <span>{dict.admin.users.activateUser}</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleRoleChange(u.id, u.role, "suspended")}
                          className="w-full flex items-center px-4 py-2.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors text-left cursor-pointer"
                        >
                          <span className="material-icons text-sm mr-2.5">block</span>
                          <span>{dict.admin.users.suspendUser}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
