"use server";

import { revalidatePath } from "next/cache";
import { hash } from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth-guard";
import { logActivity } from "@/lib/activity-log";
import { APPROVAL_STATUS } from "@/lib/account-status";
import { extendExpiry, parseDurationDays } from "@/lib/license-keys";
import type { ActionResult } from "@/components/ui/ActionForm";

const WORKSPACE_ROLES: Role[] = ["ADMIN", "MANAGER", "STAFF", "VIEWER"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PATH = "/super-admin/users";

/** `YYYY-MM-DD` from a date input -> end of that day (UTC); empty -> null (never expires). */
function parseExpiryDate(value: FormDataEntryValue | null): Date | null | "invalid" {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "invalid";
  const date = new Date(`${text}T23:59:59.999Z`);
  return Number.isNaN(date.getTime()) ? "invalid" : date;
}

async function loadTarget(userId: string) {
  return prisma.user.findUnique({ where: { id: userId }, include: { workspace: true } });
}

async function audit(
  target: { id: string; name: string; workspaceId: string | null },
  actorId: string,
  action: string,
  description: string
) {
  if (!target.workspaceId) return;
  await logActivity({
    workspaceId: target.workspaceId,
    entityType: "USER",
    entityId: target.id,
    action,
    description,
    performedById: actorId,
  }).catch(() => {});
}

export async function createUserAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireSuperAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const role = String(formData.get("role") ?? "") as Role;
  const expiresAt = parseExpiryDate(formData.get("expiresAt"));

  if (!name || !EMAIL_PATTERN.test(email) || password.length < 8) {
    return { error: "Name, a valid email and an 8+ character password are required." };
  }
  if (!WORKSPACE_ROLES.includes(role)) return { error: "Choose a role." };
  if (expiresAt === "invalid") return { error: "The expiry date is not valid." };

  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
  if (!workspace) return { error: "Choose a workspace." };

  const duplicate = await prisma.user.findUnique({ where: { workspaceId_email: { workspaceId, email } } });
  if (duplicate) return { error: "That email already has an account in this workspace." };

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await hash(password, 10),
      role,
      workspaceId,
      approvalStatus: APPROVAL_STATUS.APPROVED,
      approvedAt: new Date(),
      expiresAt,
    },
  });
  await audit(user, admin.id, "USER_CREATED", `User "${user.name}" (${user.role}) was created by the Super Admin.`);

  revalidatePath(PATH);
  return { success: `User ${email} was created.` };
}

export async function approveUserAction(userId: string): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const target = await loadTarget(userId);
  if (!target) return { error: "User not found." };

  await prisma.user.update({
    where: { id: userId },
    data: { approvalStatus: APPROVAL_STATUS.APPROVED, approvedAt: new Date() },
  });
  await audit(target, admin.id, "USER_APPROVED", `User "${target.name}" was approved by the Super Admin.`);
  revalidatePath(PATH);
  revalidatePath("/super-admin", "layout");
  return { success: "Approved." };
}

export async function setExpiryAction(userId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const target = await loadTarget(userId);
  if (!target) return { error: "User not found." };
  if (target.role === "SUPER_ADMIN") return { error: "The administrator account never expires." };

  const expiresAt = parseExpiryDate(formData.get("expiresAt"));
  if (expiresAt === "invalid") return { error: "The expiry date is not valid." };

  await prisma.user.update({ where: { id: userId }, data: { expiresAt } });
  await audit(
    target,
    admin.id,
    "USER_EXPIRY_SET",
    expiresAt
      ? `User "${target.name}"'s account expiry was set to ${expiresAt.toISOString().slice(0, 10)} by the Super Admin.`
      : `User "${target.name}"'s account expiry was removed by the Super Admin.`
  );
  revalidatePath(PATH);
  return { success: expiresAt ? "Expiry date saved." : "Expiry removed (never expires)." };
}

export async function renewUserAction(userId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const target = await loadTarget(userId);
  if (!target) return { error: "User not found." };
  if (target.role === "SUPER_ADMIN") return { error: "The administrator account never expires." };

  const days = parseDurationDays(formData.get("days"));
  if (!days) return { error: "Enter a number of days between 1 and 3650." };

  const expiresAt = extendExpiry(target.expiresAt, days);
  await prisma.user.update({ where: { id: userId }, data: { expiresAt } });
  await audit(target, admin.id, "USER_RENEWED", `User "${target.name}" was renewed for ${days} days by the Super Admin.`);
  revalidatePath(PATH);
  return { success: `Renewed until ${expiresAt.toISOString().slice(0, 10)}.` };
}

export async function resetPasswordAction(userId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const target = await loadTarget(userId);
  if (!target) return { error: "User not found." };

  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "The new password must be at least 8 characters." };

  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hash(password, 10) } });
  await audit(target, admin.id, "USER_PASSWORD_RESET", `User "${target.name}"'s password was reset by the Super Admin.`);
  revalidatePath(PATH);
  return { success: "Password reset. Share the new password with the user securely." };
}

export async function resetTwoFactorAction(userId: string): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const target = await loadTarget(userId);
  if (!target) return { error: "User not found." };

  await prisma.user.update({ where: { id: userId }, data: { totpEnabled: false, totpSecret: null } });
  await audit(target, admin.id, "USER_2FA_RESET", `User "${target.name}"'s two-factor authentication was reset by the Super Admin.`);
  revalidatePath(PATH);
  return { success: "Two-factor authentication was reset." };
}

export async function toggleUserActiveAction(userId: string): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const target = await loadTarget(userId);
  if (!target) return { error: "User not found." };
  if (target.id === admin.id) return { error: "You cannot deactivate your own account." };

  const user = await prisma.user.update({ where: { id: userId }, data: { isActive: !target.isActive } });
  await audit(
    target,
    admin.id,
    user.isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    `User "${target.name}" was ${user.isActive ? "activated" : "deactivated"} by the Super Admin.`
  );
  revalidatePath(PATH);
  return { success: user.isActive ? "Activated." : "Deactivated." };
}

export async function deleteUserAction(userId: string): Promise<ActionResult> {
  const admin = await requireSuperAdmin();
  const target = await loadTarget(userId);
  if (!target) return { error: "User not found." };
  if (target.id === admin.id) return { error: "You cannot delete your own account." };
  if (target.role === "SUPER_ADMIN") {
    const admins = await prisma.user.count({ where: { role: "SUPER_ADMIN", workspaceId: null } });
    if (admins <= 1) return { error: "The last administrator cannot be deleted." };
  }

  await prisma.user.delete({ where: { id: userId } });
  await audit(target, admin.id, "USER_DELETED", `User "${target.name}" (${target.email}) was removed by the Super Admin.`);
  revalidatePath(PATH);
  revalidatePath("/super-admin", "layout");
  return { success: "User removed." };
}
