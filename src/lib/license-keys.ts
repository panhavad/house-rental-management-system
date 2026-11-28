import { createHash, randomInt } from "node:crypto";

/** Crockford-style alphabet without look-alike characters (0/O, 1/I/L). */
const KEY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const GROUPS = 4;
const GROUP_LENGTH = 5;
export const LICENSE_KEY_PREFIX = "HRM";
export const MAX_LICENSE_DAYS = 3650;
const DAY_MS = 24 * 60 * 60 * 1000;

/** e.g. `HRM-7KQ2M-XW9PA-4TZRN-H3VCE` — about 99 bits of entropy. */
export function generateLicenseKey(): string {
  const groups: string[] = [];
  for (let g = 0; g < GROUPS; g++) {
    let group = "";
    for (let i = 0; i < GROUP_LENGTH; i++) group += KEY_ALPHABET[randomInt(KEY_ALPHABET.length)];
    groups.push(group);
  }
  return [LICENSE_KEY_PREFIX, ...groups].join("-");
}

/** Case/whitespace-insensitive canonical form, so keys typed by hand still match. */
export function normalizeLicenseKey(input: string): string {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = compact.startsWith(LICENSE_KEY_PREFIX) ? compact.slice(LICENSE_KEY_PREFIX.length) : compact;
  return `${LICENSE_KEY_PREFIX}-${body.match(/.{1,5}/g)?.join("-") ?? ""}`;
}

export function hashLicenseKey(key: string): string {
  return createHash("sha256").update(normalizeLicenseKey(key)).digest("hex");
}

export function licenseKeyHint(key: string): string {
  return normalizeLicenseKey(key).slice(-5);
}

/**
 * Renewal always adds time on top of whatever is left, so redeeming early never
 * loses days; an already-expired account restarts from now.
 */
export function extendExpiry(currentExpiry: Date | null, durationDays: number, now: Date = new Date()): Date {
  const base = currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
  return new Date(base.getTime() + durationDays * DAY_MS);
}

export function parseDurationDays(value: unknown): number | null {
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > MAX_LICENSE_DAYS) return null;
  return days;
}
