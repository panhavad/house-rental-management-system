import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import type { User as AuthUser } from "next-auth";
import { prisma } from "@/lib/prisma";
import { createWorkspaceWithAdmin } from "@/lib/workspace";
import { isSelfSignupEnabled } from "@/lib/config";
import { APPROVAL_STATUS } from "@/lib/account-status";

/** True once the platform has its administrator (the Super Admin). */
export async function hasSuperAdmin(): Promise<boolean> {
  return (await prisma.user.count({ where: { role: "SUPER_ADMIN", workspaceId: null } })) > 0;
}

/** A password hash nobody knows, for accounts that only ever sign in through Google. */
export async function unusablePasswordHash(): Promise<string> {
  return hash(randomBytes(32).toString("base64url"), 10);
}

export type GoogleResolution = { ok: true } | { ok: false; error: "GoogleNoAccount" | "GoogleEmailUnverified" };

/**
 * Makes sure a verified Google email maps to at least one local account,
 * creating one when the platform rules allow it:
 * - no administrator yet  -> this person becomes the Super Admin (first sign-up rule);
 * - self sign-up enabled  -> a new workspace + administrator, pending approval;
 * - otherwise             -> refused (an administrator has to add them first).
 */
export async function ensureGoogleAccount(email: string, name: string): Promise<GoogleResolution> {
  const normalized = email.trim().toLowerCase();
  const existing = await prisma.user.count({
    where: {
      email: normalized,
      isActive: true,
      OR: [{ workspaceId: null, role: "SUPER_ADMIN" }, { workspaceId: { not: null }, workspace: { isActive: true } }],
    },
  });
  if (existing > 0) return { ok: true };

  const displayName = name.trim() || normalized.split("@")[0];

  if (!(await hasSuperAdmin())) {
    await prisma.user.create({
      data: {
        name: displayName,
        email: normalized,
        passwordHash: await unusablePasswordHash(),
        role: "SUPER_ADMIN",
        workspaceId: null,
        approvedAt: new Date(),
      },
    });
    return { ok: true };
  }

  if (!isSelfSignupEnabled()) return { ok: false, error: "GoogleNoAccount" };

  const { admin } = await createWorkspaceWithAdmin({
    workspaceName: `${displayName}'s workspace`,
    adminName: displayName,
    adminEmail: normalized,
    adminPasswordHash: await unusablePasswordHash(),
  });
  await prisma.user.update({
    where: { id: admin.id },
    data: { approvalStatus: APPROVAL_STATUS.PENDING, approvedAt: null },
  });
  return { ok: true };
}

/**
 * Builds the session identity for an email whose ownership was proven by Google.
 * Prefers the saved default workspace, then the Super Admin account, then the
 * oldest workspace membership; every other membership becomes switchable.
 */
export async function identityForVerifiedEmail(email: string): Promise<AuthUser | null> {
  const normalized = email.trim().toLowerCase();
  const [superAdmin, memberships, preference] = await Promise.all([
    prisma.user.findFirst({ where: { email: normalized, workspaceId: null, role: "SUPER_ADMIN", isActive: true } }),
    prisma.user.findMany({
      where: { email: normalized, workspaceId: { not: null }, isActive: true, workspace: { isActive: true } },
      include: { workspace: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.loginPreference.findUnique({ where: { email: normalized } }),
  ]);

  const availableWorkspaces = memberships
    .filter((m) => m.workspace)
    .map((m) => ({
      userId: m.id,
      role: m.role,
      workspaceId: m.workspace!.id,
      workspaceName: m.workspace!.name,
      workspaceSlug: m.workspace!.slug,
    }));

  const preferred = memberships.find((m) => m.workspaceId === preference?.defaultWorkspaceId);
  const chosen = preferred ?? (superAdmin ? null : memberships[0]);

  if (chosen && chosen.workspace) {
    return {
      id: chosen.id,
      name: chosen.name,
      email: chosen.email,
      role: chosen.role,
      workspaceId: chosen.workspace.id,
      workspaceName: chosen.workspace.name,
      availableWorkspaces,
    };
  }
  if (superAdmin) {
    return {
      id: superAdmin.id,
      name: superAdmin.name,
      email: superAdmin.email,
      role: superAdmin.role,
      workspaceId: null,
      workspaceName: null,
      availableWorkspaces: [],
    };
  }
  return null;
}
