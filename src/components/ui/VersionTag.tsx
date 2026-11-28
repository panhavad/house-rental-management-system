import { Tag } from "lucide-react";
import { twMerge } from "tailwind-merge";
import { APP_VERSION, APP_RELEASE_DATE } from "@/lib/app-info";

/** "RentalHRM v1.2.3 · 2026-09-01" — shown on the sign-in page and inside the app. */
export function VersionTag({ className }: { className?: string }) {
  return (
    <p
      className={twMerge("inline-flex items-center gap-1.5 text-xs text-slate-400", className)}
      data-testid="app-version"
    >
      <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>
        RentalHRM v{APP_VERSION} · {APP_RELEASE_DATE}
      </span>
    </p>
  );
}
