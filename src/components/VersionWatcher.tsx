"use client";

import { useEffect } from "react";

const CHECK_INTERVAL_MS = 60_000;
const RELOAD_MARKER = "rentalhrm:reloaded-for";

/**
 * Makes a server update reach every open tab right away: periodically (and
 * whenever the tab regains focus) asks the server which release it is running,
 * and when that differs from the release this page was rendered with, drops
 * the service-worker caches and reloads from the network.
 */
export function VersionWatcher({ release }: { release: string }) {
  useEffect(() => {
    let stopped = false;

    async function check() {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok) return;
        const { release: live } = (await response.json()) as { release?: string };
        if (!live || live === release) return;

        // Guard against a reload loop if something between us and the server
        // keeps serving the old page.
        if (sessionStorage.getItem(RELOAD_MARKER) === live) return;
        sessionStorage.setItem(RELOAD_MARKER, live);

        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((key) => caches.delete(key)));
        }
        const registration = await navigator.serviceWorker?.getRegistration();
        await registration?.update().catch(() => {});
        window.location.reload();
      } catch {
        // Offline or server restarting: try again on the next tick.
      }
    }

    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    void check();

    return () => {
      stopped = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [release]);

  return null;
}
