"use client";

import { useActionState, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { KeyRound, Loader2, ShieldCheck, ShieldOff, QrCode, CheckCircle2, AlertCircle, Copy } from "lucide-react";
import { Field, Input } from "@/components/ui/Field";
import { useLanguage } from "@/components/LanguageProvider";
import {
  redeemLicenseAction,
  startTwoFactorSetupAction,
  confirmTwoFactorAction,
  disableTwoFactorAction,
  FormResult,
  EnrollmentState,
} from "@/app/(account)/account/actions";

export function ResultMessage({ result }: { result: FormResult }) {
  const { t } = useLanguage();
  if (result.error) {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {t(result.error)}
      </p>
    );
  }
  if (result.success) {
    return (
      <p role="status" className="flex items-start gap-2 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {t(result.success)}
      </p>
    );
  }
  return null;
}

function PendingButton({
  icon: Icon,
  children,
  variant = "primary",
}: {
  icon: typeof KeyRound;
  children: string;
  variant?: "primary" | "danger";
}) {
  const { pending } = useFormStatus();
  const { t } = useLanguage();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        variant === "danger" ? "bg-red-600 hover:bg-red-500" : "bg-slate-900 hover:bg-slate-700"
      }`}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Icon className="h-4 w-4" aria-hidden="true" />}
      {t(children)}
    </button>
  );
}

export function LicenseForm() {
  const [state, action] = useActionState<FormResult, FormData>(redeemLicenseAction, {});
  return (
    <form action={action} className="flex flex-col gap-3" data-testid="license-form">
      <Field label="License key" htmlFor="licenseKey" required icon={KeyRound} hint="Format: HRM-XXXXX-XXXXX-XXXXX-XXXXX">
        <Input
          id="licenseKey"
          name="licenseKey"
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="HRM-XXXXX-XXXXX-XXXXX-XXXXX"
          className="font-mono uppercase"
        />
      </Field>
      <ResultMessage result={state} />
      <div>
        <PendingButton icon={KeyRound}>Activate license</PendingButton>
      </div>
    </form>
  );
}

export function TwoFactorPanel({ enabled }: { enabled: boolean }) {
  const { t } = useLanguage();
  const [enrollment, setEnrollment] = useState<EnrollmentState | null>(null);
  const [starting, startTransition] = useTransition();
  const [confirmState, confirmAction] = useActionState<EnrollmentState, FormData>(confirmTwoFactorAction, {});
  const [disableState, disableAction] = useActionState<FormResult, FormData>(disableTwoFactorAction, {});
  const [copied, setCopied] = useState(false);

  if (enabled) {
    return (
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-sm text-green-700">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          {t("Two-factor authentication is on. You will be asked for a code at every sign-in.")}
        </p>
        <form action={disableAction} className="flex flex-col gap-3 sm:max-w-xs">
          <Field label="Current code to turn it off" htmlFor="disable-code" required icon={KeyRound}>
            <Input id="disable-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
          </Field>
          <ResultMessage result={disableState} />
          <div>
            <PendingButton icon={ShieldOff} variant="danger">
              Turn off two-factor
            </PendingButton>
          </div>
        </form>
      </div>
    );
  }

  if (confirmState.success) return <ResultMessage result={confirmState} />;

  if (!enrollment || !enrollment.qrDataUrl) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">
          {t("Protect your account with a code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, ...).")}
        </p>
        {enrollment ? <ResultMessage result={enrollment} /> : null}
        <div>
          <button
            type="button"
            disabled={starting}
            onClick={() => startTransition(async () => setEnrollment(await startTwoFactorSetupAction()))}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
          >
            {starting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <QrCode className="h-4 w-4" aria-hidden="true" />}
            {t("Set up two-factor authentication")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
      {/* eslint-disable-next-line @next/next/no-img-element -- data: URL generated on the server */}
      <img
        src={enrollment.qrDataUrl}
        alt={t("QR code for your authenticator app")}
        className="h-48 w-48 rounded-md border border-slate-200 bg-white p-2"
      />
      <div className="flex flex-col gap-3">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>{t("Scan the QR code with your authenticator app.")}</li>
          <li>{t("Or enter this setup key manually:")}</li>
        </ol>
        <div className="flex items-center gap-2">
          <code className="break-all rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-800" data-testid="totp-secret">
            {enrollment.secret}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(enrollment.secret ?? "");
              setCopied(true);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {copied ? t("Copied") : t("Copy")}
          </button>
        </div>
        <form action={confirmAction} className="flex flex-col gap-3 sm:max-w-xs">
          <Field label="Code from the app" htmlFor="confirm-code" required icon={KeyRound}>
            <Input id="confirm-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
          </Field>
          <ResultMessage result={confirmState} />
          <div>
            <PendingButton icon={ShieldCheck}>Turn on two-factor</PendingButton>
          </div>
        </form>
      </div>
    </div>
  );
}
