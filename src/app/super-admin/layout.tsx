import { Suspense } from "react";
import { requireSuperAdmin, getAccountState } from "@/lib/auth-guard";
import { logoutAction } from "@/lib/actions/logout";
import { prisma } from "@/lib/prisma";
import { SubmitStatusButton } from "@/components/ui/SubmitStatusButton";
import { Building2, KeyRound, Languages, LogOut, Settings, ShieldAlert, UserCog, Users } from "lucide-react";
import { StatusLink } from "@/components/ui/StatusLink";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { VersionTag } from "@/components/ui/VersionTag";
import { OnboardingTour, TourButton } from "@/components/tour/OnboardingTour";
import { ADMIN_TOUR } from "@/components/tour/tour-steps";
import { getTranslator } from "@/lib/language";

const NAV_LINK = "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-slate-200 hover:bg-white/10";

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin();
  const [t, state, pendingCount] = await Promise.all([
    getTranslator(),
    getAccountState(user.id),
    prisma.user.count({ where: { approvalStatus: "PENDING" } }),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="theme-fixed flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 sm:px-6">
        <span className="flex items-center gap-2 font-semibold text-white">
          <ShieldAlert className="h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
          RentalHRM · Super Admin
        </span>
        <nav className="flex flex-wrap items-center gap-1 text-sm" data-tour="admin-nav" aria-label="Administration">
          <StatusLink href="/super-admin" className={NAV_LINK}>
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("Workspaces")}</span>
          </StatusLink>
          <StatusLink href="/super-admin/users" className={NAV_LINK}>
            <Users className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("Users")}</span>
            {pendingCount > 0 ? (
              <span
                className="ml-0.5 rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-amber-950"
                title={t("Pending approval")}
                data-testid="pending-count"
              >
                {pendingCount}
              </span>
            ) : null}
          </StatusLink>
          <StatusLink href="/super-admin/licenses" className={NAV_LINK}>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("License keys")}</span>
          </StatusLink>
          <StatusLink href="/super-admin/languages" className={NAV_LINK}>
            <Languages className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("Languages")}</span>
          </StatusLink>
          <StatusLink href="/super-admin/settings" className={NAV_LINK}>
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("Settings")}</span>
          </StatusLink>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle dark />
          <LanguageSelector dark />
          <TourButton dark />
          <span data-tour="account">
            <StatusLink
              href="/account"
              title="My account"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-slate-200 hover:bg-white/10"
              icon={<UserCog className="h-4 w-4 shrink-0" aria-hidden="true" />}
            >
              <span className="hidden md:inline">{user.name}</span>
            </StatusLink>
          </span>
          <form action={logoutAction}>
            <SubmitStatusButton
              type="submit"
              icon={<LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-white/10"
            >
              <span className="hidden sm:inline">{t("Sign out")}</span>
            </SubmitStatusButton>
          </form>
        </div>
      </header>
      <main className="min-w-0 flex-1 bg-slate-50 p-4 sm:p-6">{children}</main>
      <div className="flex justify-start bg-slate-50 px-4 pb-3 sm:px-6">
        <VersionTag />
      </div>
      <Suspense fallback={null}>
        <OnboardingTour steps={ADMIN_TOUR} autoStart={!state?.tourCompletedAt} />
      </Suspense>
    </div>
  );
}
