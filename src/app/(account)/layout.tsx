import { ArrowLeft, LogOut, UserCog } from "lucide-react";
import { requireUser } from "@/lib/auth-guard";
import { logoutAction } from "@/lib/actions/logout";
import { StatusLink } from "@/components/ui/StatusLink";
import { SubmitStatusButton } from "@/components/ui/SubmitStatusButton";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { VersionTag } from "@/components/ui/VersionTag";
import { getTranslator } from "@/lib/language";

/**
 * Personal account area, reachable by every signed-in account — including ones
 * that are pending approval or expired, since this is where they redeem a
 * license key — so it deliberately sits outside the workspace app layout.
 */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const t = await getTranslator();
  const home = user.role === "SUPER_ADMIN" ? "/super-admin" : "/";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <StatusLink
            href={home}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
            icon={<ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />}
          >
            Back to app
          </StatusLink>
          <span className="hidden items-center gap-1.5 font-semibold text-slate-900 sm:inline-flex">
            <UserCog className="h-4 w-4" aria-hidden="true" />
            {t("My account")}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <LanguageSelector />
          <form action={logoutAction}>
            <SubmitStatusButton
              type="submit"
              icon={<LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              <span className="hidden sm:inline">{t("Sign out")}</span>
            </SubmitStatusButton>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6">{children}</main>
      <footer className="flex justify-center pb-4">
        <VersionTag />
      </footer>
    </div>
  );
}
