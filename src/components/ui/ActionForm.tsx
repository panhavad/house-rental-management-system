"use client";

import { ReactNode, useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

export type ActionResult = { error?: string; success?: string };

/**
 * A form bound to a server action that returns `{ error }` / `{ success }`,
 * showing the outcome inline. `confirmMessage` asks before submitting
 * (destructive actions like deleting a user).
 */
export function ActionForm({
  action,
  children,
  className,
  confirmMessage,
}: {
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  confirmMessage?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const { t } = useLanguage();

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(t(confirmMessage))) event.preventDefault();
      }}
    >
      {children}
      {state.error ? (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-red-600">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t(state.error)}
        </p>
      ) : null}
      {state.success ? (
        <p role="status" className="mt-2 flex items-start gap-1.5 text-xs text-green-700">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t(state.success)}
        </p>
      ) : null}
    </form>
  );
}
