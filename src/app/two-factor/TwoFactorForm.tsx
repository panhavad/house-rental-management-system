"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { verifyTwoFactorAction, TwoFactorState } from "@/app/two-factor/actions";
import { Field, Input } from "@/components/ui/Field";
import { useLanguage } from "@/components/LanguageProvider";

function Submit() {
  const { pending } = useFormStatus();
  const { t } = useLanguage();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      {t("Verify")}
    </button>
  );
}

export function TwoFactorForm() {
  const [state, action] = useActionState<TwoFactorState, FormData>(verifyTwoFactorAction, {});
  const { t } = useLanguage();
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Authentication code" htmlFor="code" required icon={KeyRound} hint="6-digit code from your authenticator app">
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
          autoFocus
          className="text-center font-mono text-lg tracking-[0.4em]"
        />
      </Field>
      {state.error ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {t(state.error)}
        </p>
      ) : null}
      <Submit />
    </form>
  );
}
