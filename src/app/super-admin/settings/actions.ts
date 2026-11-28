"use server";

import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "@/lib/auth-guard";
import { updateGoogleSsoSettings, updateLandingPageSetting } from "@/lib/platform-settings";
import type { ActionResult } from "@/components/ui/ActionForm";

export async function saveLandingPageAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireSuperAdmin();
  const enabled = formData.get("landingPageEnabled") === "on";
  await updateLandingPageSetting(enabled);
  revalidatePath("/super-admin/settings");
  revalidatePath("/welcome");
  return { success: enabled ? "Landing page enabled." : "Landing page disabled. Visitors go straight to sign-in." };
}

export async function saveGoogleSsoAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireSuperAdmin();
  const enabled = formData.get("googleSsoEnabled") === "on";
  const clientId = String(formData.get("googleClientId") ?? "").trim();
  const clientSecret = String(formData.get("googleClientSecret") ?? "").trim();
  const hadSecret = formData.get("hasSecret") === "1";

  if (enabled && !clientId) return { error: "Enter the Google client ID to enable Google sign-in." };
  if (enabled && !clientSecret && !hadSecret) return { error: "Enter the Google client secret to enable Google sign-in." };
  if (clientId && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    return { error: "The client ID should end with .apps.googleusercontent.com" };
  }

  await updateGoogleSsoSettings({ enabled, clientId, clientSecret });
  revalidatePath("/super-admin/settings");
  revalidatePath("/login");
  return { success: enabled ? "Google sign-in is enabled." : "Google sign-in settings saved (disabled)." };
}
