"use server";

import { headers } from "next/headers";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { prisma } from "@/lib/prisma";
import { findLoginCandidates, LoginCandidate } from "@/lib/login-candidates";
import { SUPER_ADMIN_SELECTION, LoginCandidateOption, LoginState } from "@/app/login/login-types";
import { consumeRateLimit, rateLimitMessage, resetRateLimit } from "@/lib/rate-limit";
import { isGoogleSsoAvailable } from "@/lib/platform-settings";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_ATTEMPTS_PER_EMAIL = 10;
const LOGIN_ATTEMPTS_PER_IP = 50;

async function clientIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "unknown"
  );
}

/** Only same-site relative paths are accepted as post-login destinations. */
function safeCallbackUrl(value: FormDataEntryValue | null): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export async function googleSignInAction(formData: FormData) {
  if (!(await isGoogleSsoAvailable())) return;
  await signIn("google", { redirectTo: safeCallbackUrl(formData.get("callbackUrl")) });
}

function toOption(candidate: LoginCandidate): LoginCandidateOption {
  return candidate.kind === "super-admin"
    ? { kind: "super-admin", label: candidate.name }
    : {
        kind: "workspace",
        label: candidate.workspaceName,
        role: candidate.role,
        workspaceSlug: candidate.workspaceSlug,
        workspaceId: candidate.workspaceId,
      };
}

/** Sessions for accounts with 2FA land on the code prompt rather than bouncing through `/`. */
async function postLoginDestination(selection: string, email: string, callbackUrl: string): Promise<string> {
  const normalized = email.toLowerCase();
  const user =
    selection === SUPER_ADMIN_SELECTION
      ? await prisma.user.findFirst({ where: { workspaceId: null, email: normalized, role: "SUPER_ADMIN" } })
      : await prisma.user.findFirst({ where: { email: normalized, workspace: { slug: selection } } });
  return user?.totpEnabled ? "/two-factor" : callbackUrl;
}

async function trySignIn(selection: string, email: string, password: string, callbackUrl: string): Promise<LoginState> {
  try {
    await signIn("credentials", {
      workspace: selection === SUPER_ADMIN_SELECTION ? "" : selection,
      email,
      password,
      redirectTo: await postLoginDestination(selection, email, callbackUrl),
    });
    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Invalid email or password." };
    }
    // NextAuth throws a redirect internally on success; let it propagate.
    throw error;
  }
}

/**
 * Everyone signs in with just email + password now. What used to be a
 * "Workspace" field on the form is resolved automatically:
 * - If the email + password is valid for exactly one account (the common
 *   case), sign straight in.
 * - If it's valid for a saved default workspace (see `setDefaultWorkspace`
 *   below / the picker's "remember this" checkbox), sign into that one.
 * - Otherwise, valid for more than one account — return the list so the form
 *   can show a "which one?" step. The confirm step re-submits with
 *   `selection` set, which goes straight to sign-in without re-deriving
 *   anything.
 */
export async function loginAction(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  const emailField = formData.get("email");
  const passwordField = formData.get("password");
  const callbackUrlField = formData.get("callbackUrl");
  const selectionField = formData.get("selection"); // populated only by the "confirm workspace" step
  const selectionWorkspaceIdField = formData.get("selectionWorkspaceId");
  const setDefaultField = formData.get("setDefault");

  const email = typeof emailField === "string" ? emailField.trim() : "";
  const password = typeof passwordField === "string" ? passwordField : "";
  const callbackUrl = safeCallbackUrl(callbackUrlField);

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  // Brute-force protection: per account and per client address.
  const emailKey = `login:${email.toLowerCase()}`;
  const ipLimit = consumeRateLimit(`login-ip:${await clientIp()}`, LOGIN_ATTEMPTS_PER_IP, LOGIN_WINDOW_MS);
  const emailLimit = consumeRateLimit(emailKey, LOGIN_ATTEMPTS_PER_EMAIL, LOGIN_WINDOW_MS);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    return { error: rateLimitMessage(Math.max(ipLimit.retryAfterMs, emailLimit.retryAfterMs)) };
  }

  // Step 2: the user already picked a specific account from the list.
  if (typeof selectionField === "string" && selectionField) {
    // Must happen *before* signing in: on success, signIn() throws internally
    // to perform the redirect, so nothing after a successful call ever runs.
    // Only saved once this password is verified for that very workspace.
    if (
      selectionField !== SUPER_ADMIN_SELECTION &&
      setDefaultField === "on" &&
      typeof selectionWorkspaceIdField === "string" &&
      selectionWorkspaceIdField
    ) {
      const verified = (await findLoginCandidates(email, password)).some(
        (c) => c.kind === "workspace" && c.workspaceId === selectionWorkspaceIdField && c.workspaceSlug === selectionField
      );
      if (verified) {
        await prisma.loginPreference.upsert({
          where: { email: email.toLowerCase() },
          update: { defaultWorkspaceId: selectionWorkspaceIdField },
          create: { email: email.toLowerCase(), defaultWorkspaceId: selectionWorkspaceIdField },
        });
      }
    }

    const result = await trySignIn(selectionField, email, password, callbackUrl);
    if (result.error) {
      // Re-derive the picker so a rare failure here (e.g. the account was
      // deactivated between steps) doesn't lose the user's place.
      const candidates = await findLoginCandidates(email, password);
      return {
        error: result.error,
        candidates: candidates.length > 1 ? candidates.map(toOption) : undefined,
        email,
        password,
        callbackUrl,
      };
    }
    return result;
  }

  // Step 1: figure out how many accounts this email + password resolves to.
  const candidates = await findLoginCandidates(email, password);
  if (candidates.length === 0) {
    return { error: "Invalid email or password." };
  }
  resetRateLimit(emailKey);

  if (candidates.length === 1) {
    const only = candidates[0];
    const selection = only.kind === "super-admin" ? SUPER_ADMIN_SELECTION : only.workspaceSlug;
    return trySignIn(selection, email, password, callbackUrl);
  }

  // Multiple accounts: honor a previously saved default workspace if it's still one of them.
  const preference = await prisma.loginPreference.findUnique({ where: { email: email.toLowerCase() } });
  if (preference?.defaultWorkspaceId) {
    const defaultMatch = candidates.find(
      (c) => c.kind === "workspace" && c.workspaceId === preference.defaultWorkspaceId
    );
    if (defaultMatch && defaultMatch.kind === "workspace") {
      return trySignIn(defaultMatch.workspaceSlug, email, password, callbackUrl);
    }
  }

  return {
    candidates: candidates.map(toOption),
    email,
    password,
    callbackUrl,
  };
}
