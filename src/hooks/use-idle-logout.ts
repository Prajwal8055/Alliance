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
  "pointerdown",
  "keydown",
  "scroll",
  "wheel",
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

/** Call after a successful sign-in so a prior idle stamp cannot kick the new session out. */
export function markSessionActivity(ts = Date.now()) {
  writeLastActivity(ts);
}

/** Call on every sign-out (idle or manual) so the next login starts clean. */
export function clearSessionActivity() {
  try {
    localStorage.removeItem(LAST_ACTIVITY_KEY);
  } catch {
    // ignore
  }
}

/**
 * Signs the user out after {@link IDLE_LOGOUT_MS} of no activity.
 * Activity in any tab resets the timer; active users stay signed in.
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
      clearSessionActivity();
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
      timerRef.current = setTimeout(() => {
        // Re-check storage — another tab may have recorded activity.
        const last = readLastActivity();
        if (last && Date.now() - last < IDLE_LOGOUT_MS) {
          schedule(last);
          return;
        }
        void logout();
      }, remaining);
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

    function onStorage(e: StorageEvent) {
      if (e.key !== LAST_ACTIVITY_KEY || !e.newValue) return;
      const ts = Number(e.newValue) || 0;
      if (!ts) return;
      if (Date.now() - ts >= IDLE_LOGOUT_MS) {
        void logout();
        return;
      }
      lastResetRef.current = Date.now();
      schedule(ts);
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
    window.addEventListener("storage", onStorage);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      for (const ev of ACTIVITY_EVENTS) {
        window.removeEventListener(ev, noteActivity);
      }
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("storage", onStorage);
    };
  }, [enabled, router]);
}
