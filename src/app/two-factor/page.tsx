import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { auth } from "@/auth";
import { AuthShell } from "@/components/ui/AuthShell";
import { SubmitStatusButton } from "@/components/ui/SubmitStatusButton";
import { TwoFactorForm } from "@/app/two-factor/TwoFactorForm";
import { logoutAction } from "@/lib/actions/logout";
import { getTranslator } from "@/lib/language";

export const dynamic = "force-dynamic";

export default async function TwoFactorPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!session.user.twoFactorPending) redirect("/");
  const t = await getTranslator();

  return (
    <AuthShell
      title={t("Two-factor authentication")}
      subtitle={t("Enter the code from your authenticator app to finish signing in.")}
      footer={
        <form action={logoutAction} className="mt-6 text-center">
          <SubmitStatusButton
            type="submit"
            icon={<LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700"
          >
            Cancel and sign out
          </SubmitStatusButton>
        </form>
      }
    >
      <TwoFactorForm />
    </AuthShell>
  );
}
