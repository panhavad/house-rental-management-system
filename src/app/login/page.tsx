import { LoginForm } from "@/app/login/LoginForm";
import { StatusLink } from "@/components/ui/StatusLink";
import { AuthShell } from "@/components/ui/AuthShell";
import { isSelfSignupEnabled } from "@/lib/config";
import { getTranslator } from "@/lib/language";
import { hasSuperAdmin } from "@/lib/auth-identity";
import { isGoogleSsoAvailable } from "@/lib/platform-settings";

const ERROR_MESSAGES: Record<string, string> = {
  GoogleNoAccount: "No account uses this Google email yet. Ask the administrator to add you.",
  GoogleEmailUnverified: "Your Google email address is not verified.",
  AccountUnavailable: "Your account was removed or deactivated. Contact the administrator.",
};
const GENERIC_SSO_ERROR = "Google sign-in could not be completed. Try again or use your password.";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const { callbackUrl, error } = await searchParams;
  const t = await getTranslator();
  const [adminExists, googleAvailable] = await Promise.all([hasSuperAdmin(), isGoogleSsoAvailable()]);
  const errorMessage = error ? t(ERROR_MESSAGES[error] ?? GENERIC_SSO_ERROR) : undefined;

  return (
    <AuthShell
      title="RentalHRM"
      subtitle={t("Sign in to manage your rental properties")}
      footer={
        !adminExists ? (
          <p className="mt-6 rounded-md bg-amber-50 px-3 py-2 text-center text-sm text-amber-800">
            {t("This system has no administrator yet.")}{" "}
            <StatusLink
              href="/signup"
              className="inline-flex items-center gap-1.5 font-medium underline"
              spinnerClassName="h-3.5 w-3.5"
            >
              Create the administrator account
            </StatusLink>
          </p>
        ) : isSelfSignupEnabled() ? (
          <p className="mt-6 text-center text-sm text-slate-500">
            {t("New here?")}{" "}
            <StatusLink
              href="/signup"
              className="inline-flex items-center gap-1.5 font-medium text-slate-900 hover:underline"
              spinnerClassName="h-3.5 w-3.5"
            >
              Create your workspace
            </StatusLink>
          </p>
        ) : null
      }
    >
      <LoginForm callbackUrl={callbackUrl} googleEnabled={googleAvailable} initialError={errorMessage} />
    </AuthShell>
  );
}
