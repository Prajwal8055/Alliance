"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { markSessionActivity } from "@/hooks/use-idle-logout";

const MAX_ATTEMPTS = 5;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idleLogout = searchParams.get("reason") === "idle";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [entering, setEntering] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password: password.trim(),
        }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        ok?: boolean;
        remaining?: number;
        maxAttempts?: number;
        lockedUntil?: string;
        retryAfterSec?: number;
      };

      if (!res.ok || !body.ok) {
        setBusy(false);
        setEntering(false);

        if (res.status === 429 || body.lockedUntil) {
          setLocked(true);
          setRemaining(0);
          setError(
            body.error ||
              "Too many failed sign-in attempts. Try again in 1 hour.",
          );
          return;
        }

        setLocked(false);
        if (typeof body.remaining === "number") {
          setRemaining(body.remaining);
        }
        setError(body.error || "Invalid email or password");
        return;
      }

      // Only leave the login form after a confirmed success.
      // Reset idle clock so a previous session's stamp cannot immediately log them out.
      markSessionActivity();
      setEntering(true);
      setRemaining(null);
      setLocked(false);
      router.replace("/");
      router.refresh();
    } catch {
      setBusy(false);
      setEntering(false);
      setError("Sign-in failed. Check your connection and try again.");
    }
  }

  return (
    <>
      {entering ? (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 px-4"
          style={{
            background:
              "radial-gradient(circle at 12% -10%, #fff8e8 0%, transparent 42%), radial-gradient(circle at 90% 0%, #dceee4 0%, transparent 36%), linear-gradient(180deg, var(--bg) 0%, var(--bg-deep) 100%)",
          }}
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div
            className="h-11 w-11 animate-spin rounded-full border-2 border-t-transparent"
            style={{ borderColor: "var(--accent)", borderTopColor: "transparent" }}
            aria-hidden="true"
          />
          <div className="text-center">
            <p
              className="text-xl font-semibold"
              style={{ fontFamily: "var(--font-display)", color: "var(--ink)" }}
            >
              Signing in…
            </p>
            <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)", fontFamily: "var(--font-body)" }}>
              Loading your cash book
            </p>
          </div>
        </div>
      ) : null}

      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {idleLogout && !error ? (
          <p className="text-sm" style={{ color: "var(--warn)", fontFamily: "var(--font-body)" }}>
            Signed out after 30 minutes of inactivity. Sign in again to continue.
          </p>
        ) : null}
        <label className="flex flex-col gap-1.5 text-sm" style={{ fontFamily: "var(--font-body)" }}>
          <span style={{ color: "var(--ink-muted)" }}>Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value.toLowerCase())}
            autoCapitalize="none"
            spellCheck={false}
            disabled={busy || entering || locked}
            className="rounded-md border px-3 py-2.5 lowercase outline-none focus:ring-2 disabled:opacity-60"
            style={{
              borderColor: "var(--line)",
              background: "var(--panel)",
              color: "var(--ink)",
            }}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm" style={{ fontFamily: "var(--font-body)" }}>
          <span style={{ color: "var(--ink-muted)" }}>Password</span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy || entering || locked}
            className="rounded-md border px-3 py-2.5 outline-none focus:ring-2 disabled:opacity-60"
            style={{
              borderColor: "var(--line)",
              background: "var(--panel)",
              color: "var(--ink)",
            }}
          />
        </label>
        {error ? (
          <div className="flex flex-col gap-1" style={{ fontFamily: "var(--font-body)" }}>
            <p className="text-sm" style={{ color: "var(--danger)" }}>
              {error}
            </p>
            {!locked && remaining !== null ? (
              <p className="text-sm" style={{ color: "var(--danger)" }}>
                {remaining === 0
                  ? "No attempts left. Account locked for 1 hour."
                  : `${remaining} attempt${remaining === 1 ? "" : "s"} left before a 1 hour lock.`}
              </p>
            ) : null}
            {!locked ? (
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                {MAX_ATTEMPTS} wrong passwords locks sign-in for 1 hour.
              </p>
            ) : null}
          </div>
        ) : null}
        <button
          type="submit"
          disabled={busy || entering || locked}
          className="mt-2 rounded-md px-4 py-3 font-semibold text-white transition disabled:opacity-60"
          style={{ background: "var(--accent)", fontFamily: "var(--font-body)" }}
        >
          {locked ? "Locked for 1 hour" : busy ? "Checking…" : "Sign in"}
        </button>
      </form>
    </>
  );
}
