import { describe, expect, it } from "vitest";
import {
  extendExpiry,
  generateLicenseKey,
  hashLicenseKey,
  licenseKeyHint,
  normalizeLicenseKey,
  parseDurationDays,
} from "@/lib/license-keys";
import { getAccountRestriction } from "@/lib/account-status";

const DAY = 24 * 60 * 60 * 1000;

describe("license keys", () => {
  it("generates unique, unambiguous keys", () => {
    const keys = new Set(Array.from({ length: 200 }, generateLicenseKey));
    expect(keys.size).toBe(200);
    for (const key of keys) expect(key).toMatch(/^HRM(-[A-HJKMNP-Z2-9]{5}){4}$/);
  });

  it("matches keys typed by hand regardless of case, spaces or dashes", () => {
    const key = generateLicenseKey();
    const typed = key.toLowerCase().replace(/-/g, " ");
    expect(normalizeLicenseKey(typed)).toBe(key);
    expect(hashLicenseKey(typed)).toBe(hashLicenseKey(key));
    expect(licenseKeyHint(key)).toBe(key.slice(-5));
  });

  it("adds time on top of the remaining time, or from now when already expired", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const future = new Date(now.getTime() + 10 * DAY);
    expect(extendExpiry(future, 30, now).getTime()).toBe(future.getTime() + 30 * DAY);
    expect(extendExpiry(new Date(now.getTime() - 5 * DAY), 30, now).getTime()).toBe(now.getTime() + 30 * DAY);
    expect(extendExpiry(null, 7, now).getTime()).toBe(now.getTime() + 7 * DAY);
  });

  it("only accepts whole durations from 1 to 3650 days", () => {
    expect(parseDurationDays("30")).toBe(30);
    for (const bad of ["0", "-1", "1.5", "3651", "abc", ""]) expect(parseDurationDays(bad)).toBeNull();
  });
});

describe("account restrictions", () => {
  const now = new Date("2026-06-01T00:00:00Z");

  it("never restricts the Super Admin", () => {
    expect(getAccountRestriction({ role: "SUPER_ADMIN", approvalStatus: "PENDING", expiresAt: new Date(0) }, now)).toBeNull();
  });

  it("flags pending approval before expiry", () => {
    expect(getAccountRestriction({ role: "ADMIN", approvalStatus: "PENDING", expiresAt: new Date(0) }, now)).toBe("PENDING");
  });

  it("flags expired accounts at and after the expiry instant", () => {
    expect(getAccountRestriction({ role: "STAFF", approvalStatus: "APPROVED", expiresAt: now }, now)).toBe("EXPIRED");
    expect(
      getAccountRestriction({ role: "STAFF", approvalStatus: "APPROVED", expiresAt: new Date(now.getTime() + 1) }, now)
    ).toBeNull();
  });

  it("treats accounts without an expiry date as active (backward compatible)", () => {
    expect(getAccountRestriction({ role: "VIEWER", approvalStatus: "APPROVED", expiresAt: null }, now)).toBeNull();
  });
});
