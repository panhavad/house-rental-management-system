import { prisma } from "@/lib/prisma";
import { extendExpiry, generateLicenseKey, hashLicenseKey, licenseKeyHint } from "@/lib/license-keys";

export const MAX_KEYS_PER_BATCH = 50;

/** Creates `count` single-use keys; the plain keys are returned once and never stored. */
export async function createLicenseKeys(params: {
  count: number;
  durationDays: number;
  note?: string | null;
  createdById: string;
}): Promise<string[]> {
  const keys = Array.from({ length: Math.min(Math.max(params.count, 1), MAX_KEYS_PER_BATCH) }, () =>
    generateLicenseKey()
  );
  await prisma.licenseKey.createMany({
    data: keys.map((key) => ({
      keyHash: hashLicenseKey(key),
      keyHint: licenseKeyHint(key),
      durationDays: params.durationDays,
      note: params.note?.trim() || null,
      createdById: params.createdById,
    })),
  });
  return keys;
}

export type RedeemResult = { ok: true; expiresAt: Date; durationDays: number } | { ok: false; error: string };

export async function redeemLicenseKey(userId: string, rawKey: string, now: Date = new Date()): Promise<RedeemResult> {
  const keyHash = hashLicenseKey(rawKey);

  return prisma.$transaction(async (tx) => {
    const license = await tx.licenseKey.findUnique({ where: { keyHash } });
    if (!license || license.revokedAt) return { ok: false, error: "This license key is not valid." };
    if (license.redeemedAt) return { ok: false, error: "This license key has already been used." };

    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) return { ok: false, error: "Account not found." };
    if (user.role === "SUPER_ADMIN") return { ok: false, error: "The administrator account never expires." };

    // Conditional update: only one redemption can ever win, even under concurrency.
    const claimed = await tx.licenseKey.updateMany({
      where: { id: license.id, redeemedAt: null, revokedAt: null },
      data: { redeemedAt: now, redeemedById: user.id, redeemedByEmail: user.email },
    });
    if (claimed.count !== 1) return { ok: false, error: "This license key has already been used." };

    const expiresAt = extendExpiry(user.expiresAt, license.durationDays, now);
    await tx.user.update({ where: { id: user.id }, data: { expiresAt } });
    return { ok: true, expiresAt, durationDays: license.durationDays };
  });
}
