"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { CalendarRange, Copy, Hash, KeyRound, Loader2, StickyNote, Timer, AlertCircle, Check } from "lucide-react";
import { Field, Input, Select } from "@/components/ui/Field";
import { useLanguage } from "@/components/LanguageProvider";
import { generateLicenseKeysAction, GenerateState } from "@/app/super-admin/licenses/actions";

const PRESETS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "180", label: "180 days" },
  { value: "365", label: "1 year" },
  { value: "730", label: "2 years" },
  { value: "custom", label: "Custom..." },
];

function Submit() {
  const { pending } = useFormStatus();
  const { t } = useLanguage();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}
      {t("Generate keys")}
    </button>
  );
}

export function LicenseGenerator() {
  const { t } = useLanguage();
  const [state, action] = useActionState<GenerateState, FormData>(generateLicenseKeysAction, {});
  const [preset, setPreset] = useState("30");
  const [copied, setCopied] = useState(false);

  return (
    <div>
      <form action={action} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Duration" htmlFor="preset" icon={CalendarRange} required>
          <Select id="preset" name="preset" value={preset} onChange={(e) => setPreset(e.target.value)}>
            {PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {t(p.label)}
              </option>
            ))}
          </Select>
        </Field>
        {preset === "custom" ? (
          <Field label="Custom days" htmlFor="customDays" icon={Timer} required>
            <Input id="customDays" name="customDays" type="number" min={1} max={3650} required defaultValue={45} />
          </Field>
        ) : null}
        <Field label="Number of keys" htmlFor="count" icon={Hash} required>
          <Input id="count" name="count" type="number" min={1} max={50} defaultValue={1} required />
        </Field>
        <Field label="Note (optional)" htmlFor="note" icon={StickyNote}>
          <Input id="note" name="note" maxLength={120} placeholder="e.g. Invoice 2026-114" />
        </Field>
        <div className="sm:col-span-2 lg:col-span-4">
          <Submit />
        </div>
      </form>

      {state.error ? (
        <p role="alert" className="mt-3 flex items-center gap-1.5 text-sm text-red-600">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          {t(state.error)}
        </p>
      ) : null}

      {state.keys && state.keys.length > 0 ? (
        <div className="mt-5 rounded-md border border-amber-200 bg-amber-50 p-4" data-testid="generated-keys">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-amber-800">
              {t("Copy these keys now. For security they are stored hashed and will not be shown again.")}
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(state.keys!.join("\n"));
                setCopied(true);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? t("Copied") : t("Copy all")}
            </button>
          </div>
          <ul className="space-y-1 font-mono text-sm text-slate-900">
            {state.keys.map((key) => (
              <li key={key} data-testid="license-key">
                {key}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-amber-800">
            {t("Each key adds")} {state.durationDays} {t("days to the account that redeems it.")}
          </p>
        </div>
      ) : null}
    </div>
  );
}
