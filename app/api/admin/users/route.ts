import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyAdmin } from "@/app/lib/auth/verify-admin";
import { createServerSupabase } from "@/app/lib/supabase";
import type { UserProfile, UserRole, UserStatus } from "@/app/lib/types";

const ALLOWED_ROLES: UserRole[] = ["admin", "broker", "agent", "viewer"];
const ALLOWED_STATUSES: UserStatus[] = ["active", "inactive", "suspended"];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface CreateUserPayload {
  full_name?: unknown;
  email?: unknown;
  password?: unknown;
  role?: unknown;
  status?: unknown;
}

/**
 * POST /api/admin/users
 * Crea un usuario de forma atómica mediante la función SQL public.admin_create_user
 * (auth.users + auth.identities + user_roles en una sola transacción, correo ya
 * confirmado, sin service role y sin enviar correos). Solo admins activos.
 */
export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("luxe-auth-token")?.value;
    const adminCheck = await verifyAdmin(token);

    if (!adminCheck.ok) {
      if (adminCheck.reason === "no-token" || adminCheck.reason === "invalid-token") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body: CreateUserPayload = await request.json();

    const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role: UserRole =
      typeof body.role === "string" && ALLOWED_ROLES.includes(body.role as UserRole)
        ? (body.role as UserRole)
        : "viewer";
    const status: UserStatus =
      typeof body.status === "string" && ALLOWED_STATUSES.includes(body.status as UserStatus)
        ? (body.status as UserStatus)
        : "active";

    if (!fullName || !email || !EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Valid full name and email are required." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const adminClient = createServerSupabase(token);

    const { data: newUserId, error: rpcError } = await adminClient.rpc(
      "admin_create_user",
      {
        p_email: email,
        p_password: password,
        p_full_name: fullName,
        p_role: role,
        p_status: status,
      }
    );

    if (rpcError) {
      const msg = rpcError.message || "Could not create user.";
      console.error("[POST /api/admin/users] admin_create_user failed:", {
        message: rpcError.message,
        details: rpcError.details,
        hint: rpcError.hint,
        code: rpcError.code,
      });

      if (msg.includes("email_exists")) {
        return NextResponse.json({ error: msg, code: "email_exists" }, { status: 409 });
      }
      if (msg.includes("forbidden")) {
        return NextResponse.json({ error: msg, code: "forbidden" }, { status: 403 });
      }
      if (msg.includes("password too short")) {
        return NextResponse.json({ error: msg, code: "password_too_short" }, { status: 400 });
      }
      if (rpcError.code === "PGRST202" || msg.toLowerCase().includes("schema cache")) {
        return NextResponse.json(
          {
            error:
              "Function admin_create_user not found. Run scripts/setup-admin-create-user.sql in Supabase.",
            code: "rpc_missing",
          },
          { status: 500 }
        );
      }
      return NextResponse.json(
        { error: msg, details: rpcError.details ?? null, code: "create_failed" },
        { status: 400 }
      );
    }

    const { data: profile, error: profileError } = await adminClient
      .from("user_roles")
      .select("*")
      .eq("id", newUserId as string)
      .single();

    if (profileError || !profile) {
      console.error(
        "[POST /api/admin/users] User created but profile read failed:",
        profileError?.message
      );
      return NextResponse.json(
        { error: profileError?.message || "User created, but profile could not be read." },
        { status: 500 }
      );
    }

    return NextResponse.json({ user: profile as UserProfile }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/admin/users] Unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
