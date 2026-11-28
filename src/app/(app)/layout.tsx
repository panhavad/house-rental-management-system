import { Suspense } from "react";
import { requireWorkspaceUser, getAccountState } from "@/lib/auth-guard";
import { ROLE_LABELS } from "@/lib/rbac";
import { Sidebar } from "@/components/ui/Sidebar";
import { MobileIconNav } from "@/components/ui/MobileIconNav";
import { WorkspaceSwitcher } from "@/components/ui/WorkspaceSwitcher";
import { SubmitStatusButton } from "@/components/ui/SubmitStatusButton";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { StatusLink } from "@/components/ui/StatusLink";
import { VersionTag } from "@/components/ui/VersionTag";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { OnboardingTour, TourButton } from "@/components/tour/OnboardingTour";
import { WORKSPACE_TOUR } from "@/components/tour/tour-steps";
import { logoutAction } from "@/lib/actions/logout";
import { exitImpersonationAction } from "@/lib/actions/impersonation";
import { LogOut, ShieldAlert, DoorOpen, UserCog, Clock, KeyRound } from "lucide-react";
import { getAttentionSummary } from "@/lib/attention";
import { RESTRICTION_MESSAGES } from "@/lib/account-status";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { getTranslator } from "@/lib/language";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireWorkspaceUser();
  const [attention, t, accountState] = await Promise.all([
    getAttentionSummary(user.workspaceId),
    getTranslator(),
    getAccountState(user.id),
  ]);
  // Pending-approval and expired accounts can look, but not touch: the whole app
  // is rendered greyed out and `inert` (no clicks, focus or typing), and every
  // server action rejects them independently of this UI.
  const restriction = user.impersonating ? null : (accountState?.restriction ?? null);

  return (
    <div className="flex min-h-screen flex-col">
      {user.impersonating ? (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-500 px-4 py-1.5 text-sm font-medium text-amber-950 sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            Super Admin viewing &amp; managing <strong>{user.workspaceName}</strong> as its administrator
          </span>
          <form action={exitImpersonationAction}>
            <SubmitStatusButton
              type="submit"
              icon={<DoorOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              className="inline-flex items-center gap-1 rounded-md bg-amber-950/10 px-2.5 py-1 text-xs font-semibold hover:bg-amber-950/20"
            >
              Exit to Super Admin
            </SubmitStatusButton>
          </form>
        </div>
      ) : null}
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <span className="font-semibold text-slate-900">
          RentalHRM{user.workspaceName ? <span className="ml-2 font-normal text-slate-400">· {user.workspaceName}</span> : null}
        </span>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          <LanguageSelector />
          {!user.impersonating && !restriction ? (
            <WorkspaceSwitcher
              currentWorkspaceId={user.workspaceId}
              workspaces={user.availableWorkspaces.map((w) => ({
                workspaceId: w.workspaceId,
                workspaceName: w.workspaceName,
              }))}
            />
          ) : null}
          {restriction ? null : (
            <span data-tour="notifications">
              <NotificationBell attention={attention} />
            </span>
          )}
          <TourButton />
          <span data-tour="account">
            <StatusLink
              href="/account"
              title="My account"
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
              icon={<UserCog className="h-4 w-4 shrink-0" aria-hidden="true" />}
            >
              <span className="hidden md:inline">
                <span className="font-medium text-slate-900">{user.name}</span>
                <span className="ml-2 text-slate-400">{ROLE_LABELS[user.role]}</span>
              </span>
            </StatusLink>
          </span>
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
      {restriction ? (
        <div
          role="alert"
          data-testid="restricted-banner"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:px-6"
        >
          <span className="inline-flex items-center gap-2">
            {restriction === "PENDING" ? (
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {t(RESTRICTION_MESSAGES[restriction])}
          </span>
          {restriction === "EXPIRED" ? (
            <StatusLink
              href="/account"
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
              icon={<KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            >
              Enter license key
            </StatusLink>
          ) : null}
        </div>
      ) : null}
      <div
        inert={restriction ? true : undefined}
        aria-disabled={restriction ? true : undefined}
        data-testid={restriction ? "restricted-content" : undefined}
        className={restriction ? "pointer-events-none flex flex-1 select-none flex-col opacity-50 grayscale" : "flex flex-1 flex-col"}
      >
        <div data-tour="nav">
          <Sidebar role={user.role} />
          <MobileIconNav role={user.role} />
        </div>
        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
      <div className="flex justify-start px-4 pb-3 sm:px-6">
        <VersionTag />
      </div>
      <Suspense fallback={null}>
        <OnboardingTour steps={WORKSPACE_TOUR} autoStart={!user.impersonating && !accountState?.tourCompletedAt} />
      </Suspense>
    </div>
  );
}
