import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { openSecret, sealSecret } from "@/lib/secret-box";
import { generateTotpSecret, totpUri, verifyTotp } from "@/lib/totp";

export type TotpEnrollment = { secret: string; uri: string; qrDataUrl: string };

/**
 * Starts (or restarts) authenticator-app setup. The secret is stored right away
 * but 2FA is only enforced after the user proves their app produces valid codes.
 */
export async function beginTotpEnrollment(userId: string, accountLabel: string): Promise<TotpEnrollment> {
  const existing = await prisma.user.findUnique({ where: { id: userId }, select: { totpEnabled: true } });
  // Re-enrolling would silently replace (and thereby disable) working 2FA; turning
  // it off first requires a valid code from the current authenticator.
  if (existing?.totpEnabled) throw new Error("Two-factor authentication is already on.");
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { id: userId }, data: { totpSecret: sealSecret(secret), totpEnabled: false } });
  const uri = totpUri(secret, accountLabel);
  const qrDataUrl = await QRCode.toDataURL(uri, { margin: 1, width: 220 });
  return { secret, uri, qrDataUrl };
}

export async function verifyUserTotp(userId: string, code: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { totpSecret: true } });
  const secret = openSecret(user?.totpSecret);
  return !!secret && verifyTotp(secret, code);
}

export async function confirmTotpEnrollment(userId: string, code: string): Promise<boolean> {
  if (!(await verifyUserTotp(userId, code))) return false;
  await prisma.user.update({ where: { id: userId }, data: { totpEnabled: true } });
  return true;
}

export async function disableTotp(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { totpEnabled: false, totpSecret: null } });
}
