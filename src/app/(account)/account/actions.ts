"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, getAccountState } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { redeemLicenseKey } from "@/lib/licenses";
import { beginTotpEnrollment, confirmTotpEnrollment, disableTotp, verifyUserTotp } from "@/lib/two-factor";
import { consumeRateLimit, rateLimitMessage } from "@/lib/rate-limit";

export type FormResult = { error?: string; success?: string };
export type EnrollmentState = FormResult & { qrDataUrl?: string; secret?: string };

const WINDOW_MS = 15 * 60 * 1000;

export async function redeemLicenseAction(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await requireUser();
  const limit = consumeRateLimit(`license:${user.id}`, 10, WINDOW_MS);
  if (!limit.allowed) return { error: rateLimitMessage(limit.retryAfterMs) };

  const key = String(formData.get("licenseKey") ?? "").trim();
  if (!key) return { error: "Enter a license key." };

  const result = await redeemLicenseKey(user.id, key);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return {
    success: `License applied: ${result.durationDays} days added. Your account is active until ${result.expiresAt.toISOString().slice(0, 10)}.`,
  };
}

export async function startTwoFactorSetupAction(): Promise<EnrollmentState> {
  const user = await requireUser();
  const state = await getAccountState(user.id);
  if (state?.totpEnabled) {
    return { error: "Two-factor authentication is already on. Turn it off with a current code first." };
  }
  const enrollment = await beginTotpEnrollment(user.id, user.email ?? user.name ?? "account");
  return { qrDataUrl: enrollment.qrDataUrl, secret: enrollment.secret };
}

export async function confirmTwoFactorAction(prev: EnrollmentState, formData: FormData): Promise<EnrollmentState> {
  const user = await requireUser();
  const limit = consumeRateLimit(`2fa-setup:${user.id}`, 10, WINDOW_MS);
  if (!limit.allowed) return { ...prev, error: rateLimitMessage(limit.retryAfterMs) };

  const ok = await confirmTotpEnrollment(user.id, String(formData.get("code") ?? ""));
  if (!ok) return { ...prev, error: "That code is not valid. Make sure your phone's clock is correct and try again." };
  revalidatePath("/account");
  return { success: "Two-factor authentication is now enabled." };
}

export async function disableTwoFactorAction(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await requireUser();
  const limit = consumeRateLimit(`2fa-setup:${user.id}`, 10, WINDOW_MS);
  if (!limit.allowed) return { error: rateLimitMessage(limit.retryAfterMs) };

  if (!(await verifyUserTotp(user.id, String(formData.get("code") ?? "")))) {
    return { error: "That code is not valid." };
  }
  await disableTotp(user.id);
  revalidatePath("/account");
  return { success: "Two-factor authentication has been turned off." };
}

export async function completeTourAction() {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { tourCompletedAt: new Date() } });
}

export async function restartTourAction() {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { tourCompletedAt: null } });
  redirect(user.role === "SUPER_ADMIN" ? "/super-admin?tour=1" : "/?tour=1");
}
