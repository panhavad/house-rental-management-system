"use server";

import { redirect } from "next/navigation";
import { auth, unstable_update } from "@/auth";
import { verifyUserTotp } from "@/lib/two-factor";
import { signSessionUpdate } from "@/lib/session-update";
import { consumeRateLimit, rateLimitMessage, resetRateLimit } from "@/lib/rate-limit";

export type TwoFactorState = { error?: string };

const ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000;

export async function verifyTwoFactorAction(_prev: TwoFactorState, formData: FormData): Promise<TwoFactorState> {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!session.user.twoFactorPending) redirect("/");

  const key = `2fa:${session.user.id}`;
  const limit = consumeRateLimit(key, ATTEMPTS, WINDOW_MS);
  if (!limit.allowed) return { error: rateLimitMessage(limit.retryAfterMs) };

  const code = String(formData.get("code") ?? "");
  if (!(await verifyUserTotp(session.user.id, code))) {
    return { error: "That code is not valid. Check your authenticator app and try again." };
  }
  resetRateLimit(key);

  await unstable_update({
    signed: signSessionUpdate({ kind: "two-factor-verified", userId: session.user.id }),
  } as Parameters<typeof unstable_update>[0]);

  redirect(session.user.role === "SUPER_ADMIN" ? "/super-admin" : "/");
}
