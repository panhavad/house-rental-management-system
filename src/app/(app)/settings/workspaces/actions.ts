"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveWorkspaceUser } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { createAdditionalWorkspace } from "@/lib/workspace";
import { logActivity } from "@/lib/activity-log";
import { unstable_update } from "@/auth";
import { signSessionUpdate } from "@/lib/session-update";

/**
 * Lets an existing admin spin up an additional, fully separate workspace for
 * themselves — reusing their current email + password so they can switch to
 * it instantly from the workspace switcher (no need to log out and back in).
 */
export async function createOwnWorkspace(formData: FormData) {
  const actor = await requireActiveWorkspaceUser();
  if (actor.role !== "ADMIN") {
    throw new Error("Only administrators can create additional workspaces.");
  }

  const workspaceName = String(formData.get("workspaceName") ?? "").trim();
  if (!workspaceName) throw new Error("Workspace name is required.");

  const currentUser = await prisma.user.findUniqueOrThrow({ where: { id: actor.id } });

  const { workspace, admin } = await createAdditionalWorkspace({
    workspaceName,
    adminName: currentUser.name,
    adminEmail: currentUser.email,
    adminPasswordHash: currentUser.passwordHash,
  });
  // The new account carries the same licence, approval and 2FA as the one creating it.
  await prisma.user.update({
    where: { id: admin.id },
    data: {
      expiresAt: currentUser.expiresAt,
      approvalStatus: currentUser.approvalStatus,
      approvedAt: currentUser.approvedAt,
      totpSecret: currentUser.totpSecret,
      totpEnabled: currentUser.totpEnabled,
    },
  });

  await logActivity({
    workspaceId: workspace.id,
    entityType: "WORKSPACE",
    entityId: workspace.id,
    action: "WORKSPACE_CREATED",
    description: `Workspace "${workspace.name}" was created by ${currentUser.name} from an existing workspace.`,
    performedById: admin.id,
  });

  if (!actor.impersonating) {
    await unstable_update({
      signed: signSessionUpdate({ kind: "add-workspace", userId: admin.id }),
    } as Parameters<typeof unstable_update>[0]);
  }

  revalidatePath("/settings/workspaces");
  redirect("/settings/workspaces");
}

