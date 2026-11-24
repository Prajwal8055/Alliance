"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Auto sign-out after this much idle time. */
export const IDLE_LOGOUT_MS = 30 * 60 * 1000;

const LAST_ACTIVITY_KEY = "cashbook-last-activity";
const ACTIVITY_EVENTS = [
  "mousedown",
  "mousemove",
  "keydown",
  "scroll",
  "touchstart",
  "click",
] as const;

function readLastActivity(): number {
  try {
    return Number(localStorage.getItem(LAST_ACTIVITY_KEY) || "0") || 0;
  } catch {
    return 0;
  }
}

function writeLastActivity(ts: number) {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
  } catch {
    // ignore quota / private mode
  }
}

/**
 * Signs the user out after {@link IDLE_LOGOUT_MS} of no activity.
 * Applies to every authenticated session that mounts this hook.
 */
export function useIdleLogout(enabled = true) {
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastResetRef = useRef(0);
  const loggingOutRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    const supabase = createClient();

    async function logout() {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      try {
        await supabase.auth.signOut();
      } finally {
        router.replace("/login?reason=idle");
        router.refresh();
      }
    }

    function schedule(fromTs = Date.now()) {
      if (timerRef.current) clearTimeout(timerRef.current);
      const remaining = IDLE_LOGOUT_MS - (Date.now() - fromTs);
      if (remaining <= 0) {
        void logout();
        return;
      }
      timerRef.current = setTimeout(() => void logout(), remaining);
    }

    function noteActivity() {
      const now = Date.now();
      // Throttle timer resets — mousemove fires very often.
      if (now - lastResetRef.current < 1000) return;
      lastResetRef.current = now;
      writeLastActivity(now);
      schedule(now);
    }

    function onVisibility() {
      if (document.visibilityState !== "visible") return;
      const last = readLastActivity();
      if (last && Date.now() - last >= IDLE_LOGOUT_MS) {
        void logout();
        return;
      }
      noteActivity();
    }

    const last = readLastActivity();
    if (last && Date.now() - last >= IDLE_LOGOUT_MS) {
      void logout();
      return;
    }

    const seed = last || Date.now();
    writeLastActivity(seed);
    lastResetRef.current = Date.now();
    schedule(seed);

    for (const ev of ACTIVITY_EVENTS) {
      window.addEventListener(ev, noteActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, noteActivity);
      }
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, router]);
}
