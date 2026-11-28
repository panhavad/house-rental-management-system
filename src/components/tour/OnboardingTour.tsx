"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Compass, X } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { completeTourAction } from "@/app/(account)/account/actions";

export type TourStep = {
  title: string;
  body: string;
  /** `data-tour` value of the element to spotlight; omitted for centered steps. */
  target?: string;
};

const START_EVENT = "rentalhrm:start-tour";

/** Lets any button (header "Tour" button) restart the tour without a page load. */
export function startTour() {
  window.dispatchEvent(new Event(START_EVENT));
}

type Rect = { top: number; left: number; width: number; height: number };

function findVisibleTarget(target?: string): HTMLElement | null {
  if (!target) return null;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`));
  return candidates.find((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0) ?? null;
}

export function OnboardingTour({ steps, autoStart }: { steps: TourStep[]; autoStart: boolean }) {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get("tour") === "1";
  const [open, setOpen] = useState(autoStart || requested);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    const onStart = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(START_EVENT, onStart);
    return () => window.removeEventListener(START_EVENT, onStart);
  }, []);

  const step = steps[index];

  const measure = useCallback(() => {
    const el = findVisibleTarget(step?.target);
    if (!el) {
      setRect(null);
      return;
    }
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step?.target]);

  useLayoutEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, measure]);

  const close = useCallback(() => {
    setOpen(false);
    void completeTourAction();
    if (requested) router.replace(pathname);
  }, [requested, router, pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open || !step) return null;

  const isLast = index === steps.length - 1;
  const pad = 6;
  const cardWidth = 320;
  let cardStyle: React.CSSProperties;
  if (rect && typeof window !== "undefined") {
    const below = rect.top + rect.height + pad + 12;
    const fitsBelow = below + 200 < window.innerHeight;
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - cardWidth - 12);
    cardStyle = fitsBelow
      ? { top: below, left, width: cardWidth }
      : { top: Math.max(12, rect.top - pad - 12 - 200), left, width: cardWidth };
  } else {
    cardStyle = { top: "50%", left: "50%", width: cardWidth, transform: "translate(-50%, -50%)" };
  }

  return (
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-labelledby="tour-title" data-testid="onboarding-tour">
      {rect ? (
        <div
          className="pointer-events-none absolute rounded-lg ring-2 ring-amber-400 transition-all duration-200"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.6)",
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-slate-950/60" style={{ backgroundColor: "rgba(2, 6, 23, 0.6)" }} />
      )}
      <div className="absolute rounded-lg border border-slate-200 bg-white p-4 shadow-xl" style={cardStyle}>
        <div className="mb-2 flex items-start justify-between gap-2">
          <h2 id="tour-title" className="flex items-center gap-2 font-semibold text-slate-900">
            <Compass className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            {t(step.title)}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label={t("Skip tour")}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="text-sm text-slate-600">{t(step.body)}</p>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-slate-400">
            {index + 1} / {steps.length}
          </span>
          <div className="flex gap-2">
            {index > 0 ? (
              <button
                type="button"
                onClick={() => setIndex(index - 1)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Back")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => (isLast ? close() : setIndex(index + 1))}
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
            >
              {isLast ? t("Finish") : t("Next")}
              {isLast ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TourButton({ dark = false }: { dark?: boolean }) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      onClick={startTour}
      data-tour="tour"
      title={t("Take the tour")}
      aria-label={t("Take the tour")}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md ${
        dark ? "text-slate-200 hover:bg-white/10" : "text-slate-600 hover:bg-slate-100"
      }`}
    >
      <Compass className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
