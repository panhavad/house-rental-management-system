import { Role } from "@prisma/client";

export const APPROVAL_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
} as const;

/**
 * Why a signed-in account may not perform any action right now:
 * - PENDING: self-registered, waiting for the Super Admin's approval.
 * - EXPIRED: past its expiry date; renewable with a license key or by the Super Admin.
 * Both can still sign in and look around their account page — every feature is disabled.
 */
export type AccountRestriction = "PENDING" | "EXPIRED";

export type AccountStateInput = {
  role: Role | string;
  approvalStatus: string;
  expiresAt: Date | null;
};

/** The Super Admin is the platform owner and can never be locked out by these rules. */
export function getAccountRestriction(user: AccountStateInput, now: Date = new Date()): AccountRestriction | null {
  if (user.role === "SUPER_ADMIN") return null;
  if (user.approvalStatus !== APPROVAL_STATUS.APPROVED) return "PENDING";
  if (user.expiresAt && user.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return null;
}

export const RESTRICTION_MESSAGES: Record<AccountRestriction, string> = {
  PENDING: "Your account is waiting for administrator approval. You can sign in, but features stay disabled until it is approved.",
  EXPIRED: "Your account has expired. Enter a license key or ask the administrator to renew it to continue.",
};

export class AccountRestrictedError extends Error {
  constructor(public readonly restriction: AccountRestriction) {
    super(RESTRICTION_MESSAGES[restriction]);
    this.name = "AccountRestrictedError";
  }
}
