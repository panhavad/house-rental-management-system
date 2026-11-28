import { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { LucideIcon } from "lucide-react";
import { twMerge } from "tailwind-merge";
import { TranslatedText } from "@/components/LanguageProvider";

const FIELD_CLASSES =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500";

export function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  icon: Icon,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
        {Icon ? <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" /> : null}
        <TranslatedText>{label}</TranslatedText>
        {required ? <span className="text-red-500"> *</span> : null}
      </label>
      {children}
      {hint && !error ? (
        <p className="text-xs text-slate-400">
          <TranslatedText>{hint}</TranslatedText>
        </p>
      ) : null}
      {error ? (
        <p className="text-xs text-red-600">
          <TranslatedText>{error}</TranslatedText>
        </p>
      ) : null}
    </div>
  );
}

type InFieldIcon = {
  /** Renders the icon inside the control, for inputs that aren't wrapped in a labelled `Field`. */
  icon?: LucideIcon;
  /** Classes for the positioning wrapper (only used with `icon`), e.g. a width. */
  wrapperClassName?: string;
};

function withIcon(Icon: LucideIcon | undefined, wrapperClassName: string | undefined, control: ReactNode, top = false) {
  if (!Icon) return control;
  return (
    <span className={twMerge("relative block", wrapperClassName)}>
      <Icon
        className={`pointer-events-none absolute left-3 h-4 w-4 text-slate-400 ${top ? "top-2.5" : "top-1/2 -translate-y-1/2"}`}
        aria-hidden="true"
      />
      {control}
    </span>
  );
}

export function Input({ icon, wrapperClassName, ...props }: InputHTMLAttributes<HTMLInputElement> & InFieldIcon) {
  return withIcon(
    icon,
    wrapperClassName,
    <input {...props} className={twMerge(FIELD_CLASSES, icon ? "pl-9" : undefined, props.className)} />
  );
}

export function Select({ icon, wrapperClassName, ...props }: SelectHTMLAttributes<HTMLSelectElement> & InFieldIcon) {
  return withIcon(
    icon,
    wrapperClassName,
    <select {...props} className={twMerge(FIELD_CLASSES, icon ? "pl-9" : undefined, props.className)} />
  );
}

export function Textarea({ icon, wrapperClassName, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & InFieldIcon) {
  return withIcon(
    icon,
    wrapperClassName,
    <textarea {...props} className={twMerge(FIELD_CLASSES, icon ? "pl-9" : undefined, props.className)} />,
    true
  );
}
