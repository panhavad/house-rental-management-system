"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { THEME_STORAGE_KEY } from "@/components/theme/theme-script";

export type ThemePreference = "light" | "dark" | "system";
function applyTheme(preference: ThemePreference) {
  const dark =
    preference === "dark" ||
    (preference === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "dark" || stored === "system" ? stored : "light";
  } catch {
    return "light";
  }
}

const THEME_EVENT = "rentalhrm:theme";

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light mode", icon: Sun },
  { value: "dark", label: "Dark mode", icon: Moon },
  { value: "system", label: "Match system", icon: Monitor },
];

export function ThemeToggle({ dark: onDarkSurface = false }: { dark?: boolean }) {
  const { t } = useLanguage();
  const preference = useSyncExternalStore(subscribe, readPreference, () => "light" as ThemePreference);

  useEffect(() => {
    if (preference !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [preference]);

  function choose(value: ThemePreference) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, value);
    } catch {
      // Private mode etc.: still applies for this page view.
    }
    applyTheme(value);
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <div
      role="radiogroup"
      aria-label={t("Theme")}
      data-tour="theme"
      className={`inline-flex items-center rounded-md border p-0.5 ${
        onDarkSurface ? "border-white/20" : "border-slate-200 bg-white"
      }`}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = preference === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={t(label)}
            title={t(label)}
            onClick={() => choose(value)}
            className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors ${
              active
                ? onDarkSurface
                  ? "bg-white/20 text-white"
                  : "bg-slate-900 text-white"
                : onDarkSurface
                  ? "text-slate-300 hover:bg-white/10"
                  : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
