import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyAdmin } from "@/app/lib/auth/verify-admin";
import { createServerSupabase } from "@/app/lib/supabase";
import type { UserRole, UserStatus } from "@/app/lib/types";

const ALLOWED_ROLES: UserRole[] = ["admin", "broker", "agent", "viewer"];
const ALLOWED_STATUSES: UserStatus[] = ["active", "inactive", "suspended"];

interface UpdateUserPayload {
  full_name?: unknown;
  role?: unknown;
  status?: unknown;
  password?: unknown;
}

/**
 * PATCH /api/admin/users/[id]
 * Permite a un administrador activo actualizar nombre, rol, estado y/o
 * restablecer la contraseña de un usuario mediante la RPC admin_set_user_password.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cookieStore = await cookies();
    const token = cookieStore.get("luxe-auth-token")?.value;
    const adminCheck = await verifyAdmin(token);

    if (!adminCheck.ok) {
      if (adminCheck.reason === "no-token" || adminCheck.reason === "invalid-token") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!id) {
      return NextResponse.json({ error: "User ID is required." }, { status: 400 });
    }

    const body: UpdateUserPayload = await request.json();

    const fullName =
      typeof body.full_name === "string" ? body.full_name.trim() : undefined;
    const role =
      typeof body.role === "string" && ALLOWED_ROLES.includes(body.role as UserRole)
        ? (body.role as UserRole)
        : undefined;
    const status =
      typeof body.status === "string" && ALLOWED_STATUSES.includes(body.status as UserStatus)
        ? (body.status as UserStatus)
        : undefined;
    const password =
      typeof body.password === "string" && body.password.length > 0
        ? body.password
        : undefined;

    if (fullName !== undefined && fullName.length === 0) {
      return NextResponse.json(
        { error: "Full name cannot be empty." },
        { status: 400 }
      );
    }

    if (password !== undefined && password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    if (password !== undefined && id === adminCheck.userId) {
      return NextResponse.json(
        { error: "Cannot change your own password from this modal." },
        { status: 400 }
      );
    }

    const adminClient = createServerSupabase(token);

    const updateFields: {
      full_name?: string;
      role?: UserRole;
      status?: UserStatus;
      updated_at: string;
    } = {
      updated_at: new Date().toISOString(),
    };

    if (fullName !== undefined) updateFields.full_name = fullName;
    if (role !== undefined) updateFields.role = role;
    if (status !== undefined) updateFields.status = status;

    const { data: updatedProfile, error: updateError } = await adminClient
      .from("user_roles")
      .update(updateFields)
      .eq("id", id)
      .select("*")
      .single();

    if (updateError) {
      console.error("[PATCH /api/admin/users/[id]] Error updating user_roles:", updateError.message);
      return NextResponse.json(
        { error: updateError.message || "Could not update user profile." },
        { status: 400 }
      );
    }

    if (password !== undefined) {
      const { error: rpcError } = await adminClient.rpc("admin_set_user_password", {
        target_user: id,
        new_password: password,
      });

      if (rpcError) {
        console.error("[PATCH /api/admin/users/[id]] Error calling admin_set_user_password:", rpcError.message);
        return NextResponse.json(
          {
            error: `Profile updated, but password reset failed: ${rpcError.message}`,
            code: "password_rpc_failed",
          },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ user: updatedProfile }, { status: 200 });
  } catch (err) {
    console.error("[PATCH /api/admin/users/[id]] Unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
