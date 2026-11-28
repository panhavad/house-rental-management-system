"use server";

import { AuthError } from "next-auth";
import { hash } from "bcryptjs";
import { signIn } from "@/auth";
import { prisma } from "@/lib/prisma";
import { createWorkspaceWithAdmin } from "@/lib/workspace";
import { isSelfSignupEnabled } from "@/lib/config";
import { hasSuperAdmin } from "@/lib/auth-identity";
import { APPROVAL_STATUS } from "@/lib/account-status";

export type SignupState = { error?: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Two modes, decided on the server at submit time:
 * - Initial deployment (no administrator exists yet): the very first person to
 *   sign up becomes the platform administrator (Super Admin).
 * - Afterwards, only when self sign-up is enabled: creates the person's own
 *   workspace, but the account stays PENDING until the administrator approves it.
 *   They can sign in right away; every feature is disabled until approval.
 */
export async function signupAction(_prevState: SignupState, formData: FormData): Promise<SignupState> {
  const firstUser = !(await hasSuperAdmin());
  if (!firstUser && !isSelfSignupEnabled()) {
    return { error: "Self-service signup is disabled on this deployment. Ask your platform administrator for access." };
  }

  const workspaceName = String(formData.get("workspaceName") ?? "").trim();
  const adminName = String(formData.get("adminName") ?? "").trim();
  const adminEmail = String(formData.get("adminEmail") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if ((!firstUser && !workspaceName) || !adminName || !EMAIL_PATTERN.test(adminEmail) || password.length < 8) {
    return {
      error: firstUser
        ? "Your name, a valid email and an 8+ character password are required."
        : "Workspace name, your name, a valid email and an 8+ character password are required.",
    };
  }
  if (password !== confirmPassword) {
    return { error: "Passwords do not match." };
  }

  const passwordHash = await hash(password, 10);

  if (firstUser) {
    try {
      await prisma.$transaction(async (tx) => {
        // Re-checked inside the write transaction so two simultaneous first
        // sign-ups can't both become the administrator.
        const existing = await tx.user.count({ where: { role: "SUPER_ADMIN", workspaceId: null } });
        if (existing > 0) throw new Error("ADMIN_EXISTS");
        await tx.user.create({
          data: {
            name: adminName,
            email: adminEmail,
            passwordHash,
            role: "SUPER_ADMIN",
            workspaceId: null,
            approvedAt: new Date(),
          },
        });
      });
    } catch {
      return { error: "An administrator was just created. Please sign in or ask them for access." };
    }
    return finishSignIn("", adminEmail, password, "/super-admin");
  }

  const { workspace, admin } = await createWorkspaceWithAdmin({
    workspaceName,
    adminName,
    adminEmail,
    adminPasswordHash: passwordHash,
  });
  await prisma.user.update({
    where: { id: admin.id },
    data: { approvalStatus: APPROVAL_STATUS.PENDING, approvedAt: null },
  });

  return finishSignIn(workspace.slug, adminEmail, password, "/account");
}

async function finishSignIn(workspace: string, email: string, password: string, redirectTo: string): Promise<SignupState> {
  try {
    await signIn("credentials", { workspace, email, password, redirectTo });
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      // The account was created; only the automatic sign-in failed.
      return { error: "Account created! Please sign in with your email and password." };
    }
    // NextAuth throws a redirect internally on success; let it propagate.
    throw error;
  }
}
