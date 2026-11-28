import { redirect } from "next/navigation";
import { SignupForm } from "@/app/signup/SignupForm";
import { StatusLink } from "@/components/ui/StatusLink";
import { AuthShell } from "@/components/ui/AuthShell";
import { isSelfSignupEnabled } from "@/lib/config";
import { hasSuperAdmin } from "@/lib/auth-identity";
import { getTranslator } from "@/lib/language";

// Evaluated per request: both the "first user becomes administrator" rule and
// the deployment's ALLOW_SELF_SIGNUP value are only known at run time.
export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const firstUser = !(await hasSuperAdmin());
  if (!firstUser && !isSelfSignupEnabled()) redirect("/login");
  const t = await getTranslator();

  return (
    <AuthShell
      title={firstUser ? t("Create the administrator account") : t("Create your workspace")}
      subtitle={
        firstUser
          ? t("This is a new installation. The first account becomes the system administrator.")
          : t("Your account will be reviewed by the administrator before you can start using it.")
      }
      footer={
        <p className="mt-6 text-center text-sm text-slate-500">
          {t("Already have an account?")}{" "}
          <StatusLink
            href="/login"
            className="inline-flex items-center gap-1.5 font-medium text-slate-900 hover:underline"
            spinnerClassName="h-3.5 w-3.5"
          >
            Sign in
          </StatusLink>
        </p>
      }
    >
      <SignupForm firstUser={firstUser} />
    </AuthShell>
  );
}
