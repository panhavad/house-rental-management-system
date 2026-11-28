import { prisma } from "@/lib/prisma";
import { openSecret, sealSecret } from "@/lib/secret-box";

/** The single `PlatformSetting` row's fixed primary key (shared with maintenance.ts). */
export const PLATFORM_SETTING_ID = "platform";

export type PublicPlatformSettings = {
  landingPageEnabled: boolean;
  googleSsoEnabled: boolean;
  googleClientId: string;
  hasGoogleClientSecret: boolean;
};

export type GoogleSsoConfig = { clientId: string; clientSecret: string };

async function readRow() {
  try {
    return await prisma.platformSetting.findUnique({ where: { id: PLATFORM_SETTING_ID } });
  } catch {
    // Table missing (migrations not applied yet): behave like a fresh install.
    return null;
  }
}

export async function getPlatformSettings(): Promise<PublicPlatformSettings> {
  const row = await readRow();
  return {
    landingPageEnabled: row?.landingPageEnabled ?? true,
    googleSsoEnabled: row?.googleSsoEnabled ?? false,
    googleClientId: row?.googleClientId ?? "",
    hasGoogleClientSecret: !!row?.googleClientSecret,
  };
}

export async function isLandingPageEnabled(): Promise<boolean> {
  return (await getPlatformSettings()).landingPageEnabled;
}

// The Auth.js config is built per request (to pick up Google credentials edited in
// the UI without a restart), so the lookup is cached briefly in memory.
let googleCache: { value: GoogleSsoConfig | null; expiresAt: number } | null = null;
const GOOGLE_CACHE_MS = 15_000;

export async function getGoogleSsoConfig(): Promise<GoogleSsoConfig | null> {
  const now = Date.now();
  if (googleCache && googleCache.expiresAt > now) return googleCache.value;

  const row = await readRow();
  const clientSecret = openSecret(row?.googleClientSecret);
  const value =
    row?.googleSsoEnabled && row.googleClientId && clientSecret
      ? { clientId: row.googleClientId, clientSecret }
      : null;
  googleCache = { value, expiresAt: now + GOOGLE_CACHE_MS };
  return value;
}

export async function updateLandingPageSetting(enabled: boolean) {
  await prisma.platformSetting.upsert({
    where: { id: PLATFORM_SETTING_ID },
    create: { id: PLATFORM_SETTING_ID, landingPageEnabled: enabled },
    update: { landingPageEnabled: enabled },
  });
}

/** An empty `clientSecret` keeps the stored one, so the form never has to echo the secret back. */
export async function updateGoogleSsoSettings(params: { enabled: boolean; clientId: string; clientSecret?: string }) {
  const data: { googleSsoEnabled: boolean; googleClientId: string | null; googleClientSecret?: string } = {
    googleSsoEnabled: params.enabled,
    googleClientId: params.clientId.trim() || null,
  };
  if (params.clientSecret && params.clientSecret.trim()) {
    data.googleClientSecret = sealSecret(params.clientSecret.trim());
  }
  await prisma.platformSetting.upsert({
    where: { id: PLATFORM_SETTING_ID },
    create: { id: PLATFORM_SETTING_ID, ...data },
    update: data,
  });
  googleCache = null;
}

export async function isGoogleSsoAvailable(): Promise<boolean> {
  return (await getGoogleSsoConfig()) !== null;
}
