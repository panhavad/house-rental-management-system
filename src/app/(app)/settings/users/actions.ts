"use server";

import { revalidatePath } from "next/cache";
import { hash } from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission, requireActiveWorkspaceUser } from "@/lib/auth-guard";
import { PERMISSIONS } from "@/lib/rbac";
import { logActivity } from "@/lib/activity-log";
import type { ActionResult } from "@/components/ui/ActionForm";

const WORKSPACE_ROLES: Role[] = ["ADMIN", "MANAGER", "STAFF", "VIEWER"];

export async function createUser(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.USERS_WRITE);

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "") as Role;

  if (!name || !email || password.length < 8) {
    throw new Error("Name, email and an 8+ character password are required.");
  }
  if (!WORKSPACE_ROLES.includes(role)) {
    throw new Error("Invalid role.");
  }

  const passwordHash = await hash(password, 10);
  // A licensed admin can't mint accounts that outlive their own licence.
  const creator = actor.impersonating ? null : await prisma.user.findUnique({ where: { id: actor.id } });
  const user = await prisma.user.create({
    data: { name, email, passwordHash, role, workspaceId: actor.workspaceId, expiresAt: creator?.expiresAt ?? null },
  });

  await logActivity({
    workspaceId: actor.workspaceId,
    entityType: "USER",
    entityId: user.id,
    action: "USER_CREATED",
    description: `User "${user.name}" (${user.role}) was created.`,
    performedById: actor.id,
  });

  revalidatePath("/settings/users");
}

export async function updateUserRole(userId: string, formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.USERS_WRITE);
  const role = String(formData.get("role") ?? "") as Role;
  if (!WORKSPACE_ROLES.includes(role)) {
    throw new Error("Invalid role.");
  }

  const existing = await prisma.user.findFirst({ where: { id: userId, workspaceId: actor.workspaceId } });
  if (!existing) throw new Error("User not found.");

  const user = await prisma.user.update({ where: { id: userId }, data: { role } });

  await logActivity({
    workspaceId: actor.workspaceId,
    entityType: "USER",
    entityId: user.id,
    action: "USER_ROLE_UPDATED",
    description: `User "${user.name}"'s role was changed to ${user.role}.`,
    performedById: actor.id,
  });

  revalidatePath("/settings/users");
}

export async function toggleUserActive(userId: string) {
  const actor = await requireActiveWorkspaceUser();
  if (actor.role !== "ADMIN") throw new Error("Only administrators can manage users.");

  const existing = await prisma.user.findFirst({ where: { id: userId, workspaceId: actor.workspaceId } });
  if (!existing) throw new Error("User not found.");
  if (existing.id === actor.id) throw new Error("You cannot deactivate your own account.");

  const user = await prisma.user.update({
    where: { id: userId },
    data: { isActive: !existing.isActive },
  });

  await logActivity({
    workspaceId: actor.workspaceId,
    entityType: "USER",
    entityId: user.id,
    action: user.isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    description: `User "${user.name}" was ${user.isActive ? "activated" : "deactivated"}.`,
    performedById: actor.id,
  });

  revalidatePath("/settings/users");
}

/** Workspace administrators can reset the password of anyone else in their workspace. */
export async function resetUserPassword(userId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const actor = await requirePermission(PERMISSIONS.USERS_WRITE);
  const existing = await prisma.user.findFirst({ where: { id: userId, workspaceId: actor.workspaceId } });
  if (!existing) return { error: "User not found." };

  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "The new password must be at least 8 characters." };

  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hash(password, 10) } });
  await logActivity({
    workspaceId: actor.workspaceId,
    entityType: "USER",
    entityId: existing.id,
    action: "USER_PASSWORD_RESET",
    description: `User "${existing.name}"'s password was reset.`,
    performedById: actor.id,
  });
  return { success: "Password reset." };
}

/** Permanently removes another user from this workspace (their activity history is kept, unattributed). */
export async function removeUser(userId: string): Promise<ActionResult> {
  const actor = await requirePermission(PERMISSIONS.USERS_WRITE);
  const existing = await prisma.user.findFirst({ where: { id: userId, workspaceId: actor.workspaceId } });
  if (!existing) return { error: "User not found." };
  if (existing.id === actor.id) return { error: "You cannot remove your own account." };

  await prisma.user.delete({ where: { id: userId } });
  await logActivity({
    workspaceId: actor.workspaceId,
    entityType: "USER",
    entityId: existing.id,
    action: "USER_DELETED",
    description: `User "${existing.name}" (${existing.email}) was removed.`,
    performedById: actor.id,
  });
  revalidatePath("/settings/users");
  return { success: "User removed." };
}
