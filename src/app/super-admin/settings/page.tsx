import { headers } from "next/headers";
import { Globe, KeyRound, Link2, LayoutTemplate, Save, Fingerprint, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { ActionForm } from "@/components/ui/ActionForm";
import { getPlatformSettings } from "@/lib/platform-settings";
import { isSelfSignupEnabled } from "@/lib/config";
import { saveGoogleSsoAction, saveLandingPageAction } from "@/app/super-admin/settings/actions";

export const dynamic = "force-dynamic";

async function publicOrigin(): Promise<string> {
  if (process.env.NEXTAUTH_URL) return process.env.NEXTAUTH_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

function Toggle({ name, defaultChecked, label, testId }: { name: string; defaultChecked: boolean; label: string; testId?: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        data-testid={testId}
        className="h-4 w-4 rounded border-slate-300"
      />
      {label}
    </label>
  );
}

export default async function PlatformSettingsPage() {
  const [settings, origin] = await Promise.all([getPlatformSettings(), publicOrigin()]);
  const redirectUri = `${origin}/api/auth/callback/google`;

  return (
    <div>
      <PageHeader title="Settings" description="Platform-wide settings that apply to every workspace and user." />

      <Card className="mb-6">
        <CardBody>
          <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-900">
            <Fingerprint className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Google Single Sign-On
          </h2>
          <p className="mb-4 text-sm text-slate-500">
            Create an OAuth client (type &quot;Web application&quot;) in Google Cloud Console, add the redirect URI below,
            then paste its credentials here. Changes apply within seconds, no restart needed.
          </p>
          <ActionForm action={saveGoogleSsoAction} className="grid grid-cols-1 gap-4">
            <input type="hidden" name="hasSecret" value={settings.hasGoogleClientSecret ? "1" : "0"} />
            <Toggle name="googleSsoEnabled" defaultChecked={settings.googleSsoEnabled} label="Enable Google sign-in" testId="google-enabled" />
            <Field label="Authorized redirect URI" htmlFor="redirectUri" icon={Link2} hint="Copy this into the Google OAuth client">
              <Input id="redirectUri" readOnly value={redirectUri} className="font-mono text-xs" />
            </Field>
            <Field label="Client ID" htmlFor="googleClientId" icon={Globe}>
              <Input
                id="googleClientId"
                name="googleClientId"
                defaultValue={settings.googleClientId}
                placeholder="1234567890-abc.apps.googleusercontent.com"
                autoComplete="off"
              />
            </Field>
            <Field
              label="Client secret"
              htmlFor="googleClientSecret"
              icon={KeyRound}
              hint={
                settings.hasGoogleClientSecret
                  ? "A secret is stored (encrypted). Leave empty to keep it."
                  : "Stored encrypted; never shown again."
              }
            >
              <Input
                id="googleClientSecret"
                name="googleClientSecret"
                type="password"
                autoComplete="new-password"
                placeholder={settings.hasGoogleClientSecret ? "Stored - leave empty to keep" : "GOCSPX-..."}
              />
            </Field>
            <div>
              <Button type="submit" icon={Save}>
                Save Google settings
              </Button>
            </div>
          </ActionForm>
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardBody>
          <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-900">
            <LayoutTemplate className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Landing page
          </h2>
          <p className="mb-4 text-sm text-slate-500">
            A public welcome page shown to signed-out visitors at the site address. When disabled, they go straight to
            sign-in.
          </p>
          <ActionForm action={saveLandingPageAction} className="flex flex-col gap-4">
            <Toggle
              name="landingPageEnabled"
              defaultChecked={settings.landingPageEnabled}
              label="Show the landing page"
              testId="landing-enabled"
            />
            <div>
              <Button type="submit" icon={Save}>
                Save
              </Button>
            </div>
          </ActionForm>
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <h2 className="mb-1 flex items-center gap-2 font-semibold text-slate-900">
            <UserPlus className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Self sign-up
          </h2>
          <p className="text-sm text-slate-500">
            {isSelfSignupEnabled()
              ? "Enabled (ALLOW_SELF_SIGNUP). New registrations create their own workspace and wait for your approval under Users."
              : "Disabled (ALLOW_SELF_SIGNUP=false). Only you can add users."}
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
