"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { LogIn, Loader2, Mail, Lock, Building2, ShieldCheck, ArrowLeft } from "lucide-react";
import { Role } from "@prisma/client";
import { loginAction, googleSignInAction } from "@/app/login/actions";
import { LoginState, SUPER_ADMIN_SELECTION } from "@/app/login/login-types";
import { Field, Input } from "@/components/ui/Field";
import { StatusLink } from "@/components/ui/StatusLink";
import { ROLE_LABELS } from "@/lib/rbac";
import { useLanguage } from "@/components/LanguageProvider";

const initialState: LoginState = {};

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      {pending ? pendingLabel : label}
    </button>
  );
}

export function LoginForm({
  callbackUrl,
  googleEnabled = false,
  initialError,
}: {
  callbackUrl?: string;
  googleEnabled?: boolean;
  initialError?: string;
}) {
  const [state, formAction] = useActionState(loginAction, initialState);
  const [selection, setSelection] = useState<string | null>(null);
  const { t } = useLanguage();
  const errorMessage = state?.error ?? initialError;

  if (state.candidates && state.candidates.length > 0) {
    const selectedWorkspace =
      selection && selection !== SUPER_ADMIN_SELECTION
        ? state.candidates.find((c) => c.kind === "workspace" && c.workspaceSlug === selection)
        : undefined;

    return (
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={state.email ?? ""} />
        <input type="hidden" name="password" value={state.password ?? ""} />
        <input type="hidden" name="callbackUrl" value={state.callbackUrl ?? callbackUrl ?? ""} />
        {selectedWorkspace && selectedWorkspace.kind === "workspace" ? (
          <input type="hidden" name="selectionWorkspaceId" value={selectedWorkspace.workspaceId} />
        ) : null}

        <p className="text-sm text-slate-600">{t("This email is used in more than one place. Continue as:")}</p>

        <div className="flex flex-col gap-2">
          {state.candidates.map((candidate) => {
            const value = candidate.kind === "super-admin" ? SUPER_ADMIN_SELECTION : candidate.workspaceSlug;
            const isSelected = selection === value;
            return (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm transition-colors ${
                  isSelected ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <input
                  type="radio"
                  name="selection"
                  value={value}
                  checked={isSelected}
                  onChange={() => setSelection(value)}
                  required
                  className="h-4 w-4 shrink-0 border-slate-300"
                />
                {candidate.kind === "super-admin" ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                ) : (
                  <Building2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <span className="flex-1">
                  <span className="block font-medium text-slate-900">
                    {candidate.kind === "super-admin" ? t("Platform Super Admin") : candidate.label}
                  </span>
                  {candidate.kind === "workspace" ? (
                    <span className="block text-xs text-slate-400">{ROLE_LABELS[candidate.role as Role]}</span>
                  ) : null}
                </span>
              </label>
            );
          })}
        </div>

        {selectedWorkspace ? (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" name="setDefault" className="rounded border-slate-300" />
            {t("Remember this as my default workspace")}
          </label>
        ) : null}

        {state.error ? (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        ) : null}

        <SubmitButton label={t("Continue")} pendingLabel={t("Signing in…")} />

        <StatusLink
          href="/login"
          className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700"
          icon={<ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          spinnerClassName="h-3.5 w-3.5"
        >
          Use a different account
        </StatusLink>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form action={formAction} className="flex flex-col gap-4">
        <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />
        <Field label="Email" htmlFor="email" required icon={Mail}>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password" htmlFor="password" required icon={Lock}>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        {errorMessage ? (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {errorMessage}
          </p>
        ) : null}
        <SubmitButton label={t("Sign in")} pendingLabel={t("Signing in…")} />
      </form>
      {googleEnabled ? (
        <>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            {t("or")}
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <form action={googleSignInAction}>
            <input type="hidden" name="callbackUrl" value={callbackUrl ?? ""} />
            <GoogleButton label={t("Continue with Google")} />
          </form>
        </>
      ) : null}
    </div>
  );
}

function GoogleButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <GoogleMark className="h-4 w-4 shrink-0" />
      )}
      {label}
    </button>
  );
}

/** Google's "G" mark, per Google's sign-in branding guidelines. */
function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.81z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4-3.1z" />
      <path fill="#EA4335" d="M12 4.77c1.77 0 3.35.61 4.6 1.8l3.44-3.44A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.27 6.61l4 3.1C6.22 6.88 8.87 4.77 12 4.77z" />
    </svg>
  );
}
