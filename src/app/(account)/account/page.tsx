import { BadgeCheck, CalendarClock, Clock, Compass, KeyRound, Palette, ShieldCheck, ShieldAlert, User } from "lucide-react";
import { requireUser, getAccountState } from "@/lib/auth-guard";
import { ROLE_LABELS } from "@/lib/rbac";
import { RESTRICTION_MESSAGES } from "@/lib/account-status";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LicenseForm, TwoFactorPanel } from "@/app/(account)/account/AccountForms";
import { restartTourAction } from "@/app/(account)/account/actions";
import { getTranslator } from "@/lib/language";

export const dynamic = "force-dynamic";

function Section({
  icon: Icon,
  title,
  children,
  testId,
}: {
  icon: typeof User;
  title: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <Card className="mb-5">
      <CardBody>
        <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900" data-testid={testId}>
          <Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />
          {title}
        </h2>
        {children}
      </CardBody>
    </Card>
  );
}

export default async function AccountPage() {
  const user = await requireUser();
  const state = await getAccountState(user.id);
  const t = await getTranslator();
  const isAdmin = user.role === "SUPER_ADMIN";
  const restriction = state?.restriction ?? null;

  return (
    <div>
      <PageHeader title="My account" description="Your account status, security and preferences" />

      {restriction ? (
        <div
          role="alert"
          data-testid="account-restriction"
          className="mb-5 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
        >
          {restriction === "PENDING" ? (
            <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          <p>{t(RESTRICTION_MESSAGES[restriction])}</p>
        </div>
      ) : null}

      <Section icon={User} title={t("Account")}>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">{t("Name")}</dt>
            <dd className="font-medium text-slate-900">{user.name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{t("Email")}</dt>
            <dd className="font-medium text-slate-900">{user.email}</dd>
          </div>
          <div>
            <dt className="text-slate-500">{t("Role")}</dt>
            <dd className="font-medium text-slate-900">
              {ROLE_LABELS[user.role]}
              {user.workspaceName ? <span className="text-slate-500"> · {user.workspaceName}</span> : null}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-slate-500">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Approval")}
            </dt>
            <dd className="font-medium text-slate-900">
              {state?.approvalStatus === "PENDING" ? t("Pending approval") : t("Approved")}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-slate-500">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Expires")}
            </dt>
            <dd className="font-medium text-slate-900" data-testid="account-expiry">
              {isAdmin || !state?.expiresAt ? t("Never") : state.expiresAt.toISOString().slice(0, 10)}
            </dd>
          </div>
        </dl>
      </Section>

      {!isAdmin ? (
        <Section icon={KeyRound} title={t("License key")}>
          <p className="mb-4 text-sm text-slate-600">
            {t("Enter a license key from the administrator to activate or extend your account.")}
          </p>
          <LicenseForm />
        </Section>
      ) : null}

      <Section icon={ShieldCheck} title={t("Two-factor authentication")} testId="two-factor-section">
        <TwoFactorPanel enabled={!!state?.totpEnabled} />
      </Section>

      <Section icon={Palette} title={t("Appearance")}>
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <ThemeToggle />
          <span>{t("Light, dark, or follow your device setting")}</span>
        </div>
      </Section>

      <Section icon={Compass} title={t("Onboarding tour")}>
        <p className="mb-3 text-sm text-slate-600">{t("Take the guided tour of the main features again at any time.")}</p>
        <form action={restartTourAction}>
          <Button type="submit" variant="secondary" icon={Compass}>
            Take the tour
          </Button>
        </form>
      </Section>
    </div>
  );
}
