import { redirect } from "next/navigation";
import {
  ArrowRight,
  Building,
  Building2,
  Droplets,
  FileSignature,
  LogIn,
  Receipt,
  ShieldCheck,
  Users,
  LayoutDashboard,
} from "lucide-react";
import { auth } from "@/auth";
import { isLandingPageEnabled } from "@/lib/platform-settings";
import { isSelfSignupEnabled } from "@/lib/config";
import { hasSuperAdmin } from "@/lib/auth-identity";
import { getTranslator } from "@/lib/language";
import { StatusLink } from "@/components/ui/StatusLink";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { VersionTag } from "@/components/ui/VersionTag";

export const dynamic = "force-dynamic";

const FEATURES = [
  { icon: Building2, title: "Apartments & rooms", body: "Every property, room, facility and floor plan in one place." },
  { icon: FileSignature, title: "Tenant contracts", body: "Generate lease agreements, track deposits, renewals and terminations." },
  { icon: Droplets, title: "Utility billing", body: "Record water and electricity meters by QR code and bill usage automatically." },
  { icon: Receipt, title: "Payments & invoices", body: "Monthly invoices as PDF, payment tracking and overdue reminders." },
  { icon: Users, title: "Team roles", body: "Administrators, managers, staff and viewers with fine-grained permissions." },
  { icon: ShieldCheck, title: "Secure by default", body: "Two-factor authentication, Google sign-in and approval for new accounts." },
];

export default async function LandingPage() {
  if (!(await isLandingPageEnabled())) redirect("/login");

  const [session, t, adminExists] = await Promise.all([auth(), getTranslator(), hasSuperAdmin()]);
  const signedIn = !!session?.user;
  const showSignup = !signedIn && (!adminExists || isSelfSignupEnabled());

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-8">
        <span className="flex items-center gap-2 font-semibold text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white">
            <Building className="h-4 w-4" aria-hidden="true" />
          </span>
          RentalHRM
        </span>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <LanguageSelector />
          <StatusLink
            href={signedIn ? "/" : "/login"}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700"
            icon={
              signedIn ? (
                <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              )
            }
          >
            {signedIn ? "Open the app" : "Sign in"}
          </StatusLink>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-5xl px-4 py-16 text-center sm:px-8 sm:py-24">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl" data-testid="landing-title">
            {t("Rental property management, simplified")}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
            {t("Run apartments, tenants, utilities and payments from one secure workspace — on desktop or phone.")}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <StatusLink
              href={signedIn ? "/" : "/login"}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
              icon={<ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />}
            >
              {signedIn ? "Open the app" : "Sign in"}
            </StatusLink>
            {showSignup ? (
              <StatusLink
                href="/signup"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {adminExists ? "Create your workspace" : "Create the administrator account"}
              </StatusLink>
            ) : null}
          </div>
        </section>

        <section className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-4 pb-20 sm:grid-cols-2 sm:px-8 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-md bg-slate-100 text-slate-700">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="font-semibold text-slate-900">{t(title)}</h2>
              <p className="mt-1 text-sm text-slate-600">{t(body)}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-400 sm:px-8">
        <span>RentalHRM</span>
        <VersionTag />
      </footer>
    </div>
  );
}
