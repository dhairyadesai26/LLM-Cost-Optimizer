"use client";

import { useEffect, useState } from "react";

type Availability = "checking" | "enabled" | "disabled" | "unknown";

// Check only when the user opens the feature. No report or form fields are sent.
export function useService(service: "intake" | "leads", active: boolean): Availability {
  const [state, setState] = useState<Availability>("checking");
  useEffect(() => {
    setState("checking");
    if (!active) return;
    const controller = new AbortController();
    let closed = false;
    const timeout = window.setTimeout(() => controller.abort(), 3000);

    async function check() {
      try {
        const response = await fetch(`/api/${service}`, {
          signal: controller.signal,
          cache: "no-store",
          redirect: "error",
          referrerPolicy: "no-referrer",
        });
        const enabled = response.ok ? (await response.json())?.enabled : null;
        if (!closed)
          setState(enabled === true ? "enabled" : enabled === false ? "disabled" : "unknown");
      } catch {
        if (!closed) setState("unknown");
      } finally {
        window.clearTimeout(timeout);
      }
    }
    void check();
    return () => {
      closed = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [service, active]);
  return state;
}
