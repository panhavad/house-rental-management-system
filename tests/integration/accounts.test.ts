import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createLicenseKeys, redeemLicenseKey } from "@/lib/licenses";
import { hashLicenseKey } from "@/lib/license-keys";
import { ensureGoogleAccount, hasSuperAdmin, identityForVerifiedEmail } from "@/lib/auth-identity";
import { beginTotpEnrollment, confirmTotpEnrollment, verifyUserTotp } from "@/lib/two-factor";
import { generateTotp } from "@/lib/totp";
import { getGoogleSsoConfig, getPlatformSettings, updateGoogleSsoSettings } from "@/lib/platform-settings";
import { createWorkspaceWithAdmin } from "@/lib/workspace";
import { exportWorkspaceBackup, restoreWorkspaceBackup, sanitizeWorkspaceBackup } from "@/lib/backup";

const DAY = 24 * 60 * 60 * 1000;

async function resetDb() {
  await prisma.licenseKey.deleteMany();
  await prisma.loginPreference.deleteMany();
  await prisma.platformSetting.deleteMany();
  await prisma.user.deleteMany();
  await prisma.workspace.deleteMany();
}

async function makeUser(overrides: Partial<{ expiresAt: Date | null; role: "STAFF" | "SUPER_ADMIN" }> = {}) {
  const { workspace } = await createWorkspaceWithAdmin({
    workspaceName: `WS ${Math.random()}`,
    adminName: "Owner",
    adminEmail: `owner-${Math.random()}@example.com`,
    adminPasswordHash: "x",
  });
  return prisma.user.create({
    data: {
      name: "Member",
      email: `member-${Math.random()}@example.com`,
      passwordHash: "x",
      role: overrides.role ?? "STAFF",
      workspaceId: overrides.role === "SUPER_ADMIN" ? null : workspace.id,
      expiresAt: overrides.expiresAt ?? null,
    },
  });
}

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

describe("license keys (database)", () => {
  it("stores only a hash of each generated key", async () => {
    const [key] = await createLicenseKeys({ count: 1, durationDays: 30, createdById: "admin" });
    const row = await prisma.licenseKey.findFirstOrThrow();
    expect(row.keyHash).toBe(hashLicenseKey(key));
    expect(JSON.stringify(row)).not.toContain(key);
  });

  it("reactivates an expired user and can only be redeemed once", async () => {
    const user = await makeUser({ expiresAt: new Date(Date.now() - DAY) });
    const [key] = await createLicenseKeys({ count: 1, durationDays: 30, createdById: "admin" });

    const first = await redeemLicenseKey(user.id, key);
    expect(first.ok).toBe(true);
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 29 * DAY);

    const second = await redeemLicenseKey(user.id, key);
    expect(second).toEqual({ ok: false, error: "This license key has already been used." });
  });

  it("rejects revoked and unknown keys, and the Super Admin", async () => {
    const user = await makeUser();
    const [key] = await createLicenseKeys({ count: 1, durationDays: 30, createdById: "admin" });
    await prisma.licenseKey.updateMany({ data: { revokedAt: new Date() } });
    expect((await redeemLicenseKey(user.id, key)).ok).toBe(false);
    expect((await redeemLicenseKey(user.id, "HRM-AAAAA-BBBBB-CCCCC-DDDDD")).ok).toBe(false);

    const admin = await makeUser({ role: "SUPER_ADMIN" });
    const [adminKey] = await createLicenseKeys({ count: 1, durationDays: 30, createdById: "admin" });
    expect((await redeemLicenseKey(admin.id, adminKey)).ok).toBe(false);
  });
});

describe("first user becomes administrator / Google sign-up rules", () => {
  it("makes the very first Google user the Super Admin", async () => {
    expect(await hasSuperAdmin()).toBe(false);
    expect(await ensureGoogleAccount("first@example.com", "First Person")).toEqual({ ok: true });
    const admin = await prisma.user.findFirstOrThrow({ where: { email: "first@example.com" } });
    expect(admin.role).toBe("SUPER_ADMIN");
    expect(admin.workspaceId).toBeNull();
    expect((await identityForVerifiedEmail("first@example.com"))?.role).toBe("SUPER_ADMIN");
  });

  it("creates later self-registrations as pending workspace admins", async () => {
    process.env.ALLOW_SELF_SIGNUP = "true";
    await ensureGoogleAccount("first@example.com", "First");
    expect(await ensureGoogleAccount("second@example.com", "Second")).toEqual({ ok: true });
    const user = await prisma.user.findFirstOrThrow({ where: { email: "second@example.com" } });
    expect(user.role).toBe("ADMIN");
    expect(user.approvalStatus).toBe("PENDING");
  });

  it("refuses unknown Google emails when self sign-up is disabled", async () => {
    process.env.ALLOW_SELF_SIGNUP = "false";
    await ensureGoogleAccount("first@example.com", "First");
    expect(await ensureGoogleAccount("stranger@example.com", "Stranger")).toEqual({
      ok: false,
      error: "GoogleNoAccount",
    });
    delete process.env.ALLOW_SELF_SIGNUP;
  });
});

describe("two-factor enrollment", () => {
  it("refuses to restart enrollment (and silently disable 2FA) while 2FA is on", async () => {
    const user = await makeUser();
    const { secret } = await beginTotpEnrollment(user.id, user.email);
    await confirmTotpEnrollment(user.id, generateTotp(secret));
    await expect(beginTotpEnrollment(user.id, user.email)).rejects.toThrow(/already on/);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).totpEnabled).toBe(true);
  });
  it("only enables 2FA after a valid code, and stores the seed encrypted", async () => {
    const user = await makeUser();
    const { secret } = await beginTotpEnrollment(user.id, user.email);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.totpEnabled).toBe(false);
    expect(stored.totpSecret).not.toContain(secret);

    expect(await confirmTotpEnrollment(user.id, "000000")).toBe(false);
    expect(await confirmTotpEnrollment(user.id, generateTotp(secret))).toBe(true);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).totpEnabled).toBe(true);
    expect(await verifyUserTotp(user.id, generateTotp(secret))).toBe(true);
  });
});

describe("platform settings", () => {
  it("defaults to landing page on and Google SSO off", async () => {
    expect(await getPlatformSettings()).toMatchObject({ landingPageEnabled: true, googleSsoEnabled: false });
  });

  it("encrypts the Google client secret and keeps it when the form leaves it empty", async () => {
    await updateGoogleSsoSettings({ enabled: true, clientId: "id.apps.googleusercontent.com", clientSecret: "GOCSPX-1" });
    const row = await prisma.platformSetting.findFirstOrThrow();
    expect(row.googleClientSecret).not.toContain("GOCSPX");
    expect(await getGoogleSsoConfig()).toEqual({ clientId: "id.apps.googleusercontent.com", clientSecret: "GOCSPX-1" });

    await updateGoogleSsoSettings({ enabled: true, clientId: "id.apps.googleusercontent.com", clientSecret: "" });
    expect((await getGoogleSsoConfig())?.clientSecret).toBe("GOCSPX-1");
  });
});

describe("backup restore cannot be used to escalate (security review fix)", () => {
  async function backupOfNewWorkspace() {
    const member = await makeUser({ expiresAt: new Date(Date.now() - DAY) });
    return { member, backup: await exportWorkspaceBackup(member.workspaceId!) };
  }

  it("still restores an unmodified backup of the same workspace (existing feature)", async () => {
    const { member, backup } = await backupOfNewWorkspace();
    await prisma.apartment.create({ data: { name: "Added later", workspaceId: member.workspaceId! } });
    await restoreWorkspaceBackup(JSON.parse(JSON.stringify(backup), (_k, v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v) : v)));
    expect(await prisma.apartment.count({ where: { workspaceId: member.workspaceId! } })).toBe(0);
    expect(await prisma.user.count({ where: { workspaceId: member.workspaceId! } })).toBe(backup.users.length);
  });

  it("rejects users with the SUPER_ADMIN role", async () => {
    const { backup } = await backupOfNewWorkspace();
    backup.users[0] = { ...backup.users[0], role: "SUPER_ADMIN", workspaceId: null } as typeof backup.users[0];
    await expect(sanitizeWorkspaceBackup(backup)).rejects.toThrow(/unsupported user role/);
  });

  it("pins every row to the restored workspace", async () => {
    const { backup } = await backupOfNewWorkspace();
    backup.users = backup.users.map((u) => ({ ...u, workspaceId: "someone-elses-workspace" }));
    const clean = await sanitizeWorkspaceBackup(backup);
    expect(clean.users.every((u) => u.workspaceId === backup.workspace.id)).toBe(true);
  });

  it("rejects rows that reference another workspace's data", async () => {
    const other = await createWorkspaceWithAdmin({ workspaceName: "Other", adminName: "O", adminEmail: "o@x.com", adminPasswordHash: "x" });
    const foreignApartment = await prisma.apartment.create({ data: { name: "Theirs", workspaceId: other.workspace.id } });
    const { backup } = await backupOfNewWorkspace();
    backup.rooms = [
      { id: "planted", apartmentId: foreignApartment.id, name: "x", size: null, type: "x", floor: null, floorPlanUrl: null, rentalFee: 1, status: "VACANT", notes: null, createdAt: new Date(), updatedAt: new Date() },
    ];
    await expect(sanitizeWorkspaceBackup(backup)).rejects.toThrow(/room outside this workspace/);
  });

  it("keeps live expiry/approval/2FA state for self-service restores", async () => {
    const { member, backup } = await backupOfNewWorkspace();
    backup.users = backup.users.map((u) => ({ ...u, expiresAt: null, approvalStatus: "APPROVED", totpEnabled: false }));
    backup.users.push({ ...backup.users[0], id: "brand-new", email: "new@example.com" });
    const clean = await sanitizeWorkspaceBackup(backup, {
      accountState: "preserve",
      restoredBy: { approvalStatus: "APPROVED", approvedAt: null, expiresAt: member.expiresAt },
    });
    expect(clean.users.find((u) => u.id === member.id)?.expiresAt?.getTime()).toBe(member.expiresAt!.getTime());
    expect(clean.users.find((u) => u.id === "brand-new")?.expiresAt?.getTime()).toBe(member.expiresAt!.getTime());
  });
});
