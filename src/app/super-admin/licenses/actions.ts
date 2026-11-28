"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth-guard";
import { createLicenseKeys, MAX_KEYS_PER_BATCH } from "@/lib/licenses";
import { parseDurationDays } from "@/lib/license-keys";
import type { ActionResult } from "@/components/ui/ActionForm";

export type GenerateState = ActionResult & { keys?: string[]; durationDays?: number };

export async function generateLicenseKeysAction(_prev: GenerateState, formData: FormData): Promise<GenerateState> {
  const admin = await requireSuperAdmin();

  const preset = String(formData.get("preset") ?? "");
  const durationDays = parseDurationDays(preset === "custom" ? formData.get("customDays") : preset);
  if (!durationDays) return { error: "Choose a duration between 1 and 3650 days." };

  const count = Number(formData.get("count") ?? 1);
  if (!Number.isInteger(count) || count < 1 || count > MAX_KEYS_PER_BATCH) {
    return { error: `Generate between 1 and ${MAX_KEYS_PER_BATCH} keys at a time.` };
  }

  const keys = await createLicenseKeys({
    count,
    durationDays,
    note: String(formData.get("note") ?? ""),
    createdById: admin.id,
  });
  revalidatePath("/super-admin/licenses");
  return { keys, durationDays, success: `${keys.length} key(s) generated.` };
}

export async function revokeLicenseKeyAction(id: string): Promise<ActionResult> {
  await requireSuperAdmin();
  const result = await prisma.licenseKey.updateMany({
    where: { id, redeemedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  revalidatePath("/super-admin/licenses");
  return result.count ? { success: "Revoked." } : { error: "Only unused keys can be revoked." };
}
