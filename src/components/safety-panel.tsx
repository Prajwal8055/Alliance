"use client";

import { useCallback, useEffect, useState } from "react";
import {
  IconCheck,
  IconCopy,
  IconLock,
  IconPlus,
  IconShield,
  IconTrash,
  IconWifi,
} from "@/components/uk-square-icons";

type AllowEntry = {
  id: string;
  ip_address: string;
  label: string;
  created_at: string;
};

async function readError(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string };
    if (json.error) return json.error;
  } catch {
    // ignore
  }
  return `Request failed (${res.status})`;
}

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function SafetyPanel() {
  const [ip, setIp] = useState("");
  const [entries, setEntries] = useState<AllowEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [manualIp, setManualIp] = useState("");
  const [label, setLabel] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const active = entries.length > 0;
  const currentApproved = entries.some((e) => e.ip_address === ip);

  const load = useCallback(async () => {
    const res = await fetch("/api/auth/network", { cache: "no-store" });
    if (!res.ok) {
      return { ok: false as const, error: await readError(res) };
    }
    const data = (await res.json()) as {
      ip?: string;
      entries?: AllowEntry[];
    };
    return {
      ok: true as const,
      ip: data.ip ?? "",
      entries: data.entries ?? [],
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void load().then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error);
        setLoading(false);
        return;
      }
      setError(null);
      setIp(result.ip);
      setEntries(result.entries);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function refreshList() {
    const result = await load();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setIp(result.ip);
    setEntries(result.entries);
  }

  async function approveIp(target: string, entryLabel: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/network", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: target, label: entryLabel }),
      });
      if (!res.ok) throw new Error(await readError(res));
      setManualIp("");
      setLabel("");
      setMessage("Office network approved.");
      await refreshList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve network");
    } finally {
      setBusy(false);
    }
  }

  async function removeEntry(id: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/auth/network?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(await readError(res));
      setConfirmId(null);
      setMessage("Network removed from allowlist.");
      await refreshList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove network");
    } finally {
      setBusy(false);
    }
  }

  async function copyIp() {
    if (!ip) return;
    try {
      await navigator.clipboard.writeText(ip);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Could not copy IP");
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading safety settings">
        <div className="h-16 animate-pulse rounded-xl bg-[var(--bg-deep)]" />
        <div className="h-28 animate-pulse rounded-xl bg-[var(--bg-deep)]" />
        <div className="h-40 animate-pulse rounded-xl bg-[var(--bg-deep)]" />
      </div>
    );
  }

  return (
    <div className="space-y-5" style={{ fontFamily: "var(--font-body)" }}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
              style={{
                background: "color-mix(in srgb, var(--accent) 14%, white)",
                color: "var(--accent)",
              }}
            >
              <IconShield size={18} />
            </span>
            <div>
              <h1
                className="text-xl font-semibold tracking-tight"
                style={{ fontFamily: "var(--font-display)", color: "var(--ink)" }}
              >
                Network safety
              </h1>
              <p className="mt-0.5 text-sm" style={{ color: "var(--ink-muted)" }}>
                Lock Accounts and HR sign-in to approved office networks. Boss can sign in anywhere.
              </p>
            </div>
          </div>
        </div>

        <div
          className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium"
          style={{
            borderColor: active
              ? "color-mix(in srgb, var(--income) 35%, var(--line))"
              : "var(--line)",
            background: active
              ? "color-mix(in srgb, var(--income) 10%, white)"
              : "var(--panel)",
            color: active ? "var(--income)" : "var(--ink-muted)",
          }}
          role="status"
        >
          {active ? <IconLock size={14} /> : <IconWifi size={14} />}
          {active ? `Firewall on · ${entries.length} network${entries.length === 1 ? "" : "s"}` : "Firewall off"}
        </div>
      </header>

      {error ? (
        <p className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--danger)", color: "var(--danger)" }} role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--line)", color: "var(--income)" }} role="status">
          {message}
        </p>
      ) : null}

      <section
        className="grid gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_auto] sm:items-center"
        style={{ borderColor: "var(--line)", background: "var(--panel)" }}
      >
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
            Your public IP
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <code
              className="truncate text-lg font-semibold tabular-nums"
              style={{ color: "var(--ink)", fontFamily: "var(--font-body)" }}
            >
              {ip || "Unavailable"}
            </code>
            {ip ? (
              <button
                type="button"
                onClick={() => void copyIp()}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition hover:bg-[var(--bg-deep)]"
                style={{ borderColor: "var(--line)", color: "var(--ink-muted)" }}
                aria-label="Copy public IP"
              >
                {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                {copied ? "Copied" : "Copy"}
              </button>
            ) : null}
            {currentApproved ? (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium"
                style={{
                  background: "color-mix(in srgb, var(--income) 12%, white)",
                  color: "var(--income)",
                }}
              >
                <IconCheck size={12} />
                Approved
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 text-xs" style={{ color: "var(--ink-muted)" }}>
            Approve this IP while connected to office Wi‑Fi so Accounts and HR can sign in from here.
          </p>
        </div>

        <button
          type="button"
          disabled={busy || !ip || currentApproved}
          onClick={() => void approveIp(ip, label.trim() || "Office")}
          className="app-btn app-btn-primary inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap px-4 disabled:opacity-50"
        >
          <IconPlus size={16} />
          {currentApproved ? "Already approved" : "Approve this network"}
        </button>
      </section>

      <section
        className="rounded-xl border"
        style={{ borderColor: "var(--line)", background: "var(--panel)" }}
      >
        <div
          className="flex flex-wrap items-end gap-2 border-b px-4 py-3"
          style={{ borderColor: "var(--line)" }}
        >
          <label className="min-w-[10rem] flex-1 text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
            Label
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Main office"
              className="app-input mt-1 w-full"
              disabled={busy}
            />
          </label>
          <label className="min-w-[10rem] flex-1 text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
            Or add IP manually
            <input
              value={manualIp}
              onChange={(e) => setManualIp(e.target.value)}
              placeholder="203.0.113.10"
              className="app-input mt-1 w-full font-mono text-sm"
              disabled={busy}
              inputMode="decimal"
              autoComplete="off"
            />
          </label>
          <button
            type="button"
            disabled={busy || !manualIp.trim()}
            onClick={() => void approveIp(manualIp.trim(), label.trim() || "Office")}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition hover:bg-[var(--bg-deep)] disabled:opacity-50"
            style={{ borderColor: "var(--line)", color: "var(--ink)" }}
          >
            <IconPlus size={14} />
            Add IP
          </button>
        </div>

        {!active ? (
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <span
              className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full"
              style={{ background: "var(--bg-deep)", color: "var(--ink-muted)" }}
            >
              <IconWifi size={20} />
            </span>
            <p className="text-sm font-medium" style={{ color: "var(--ink)" }}>
              No approved networks yet
            </p>
            <p className="mt-1 max-w-sm text-sm" style={{ color: "var(--ink-muted)" }}>
              Firewall is off. Accounts and HR can sign in from any network until you approve at least one office IP.
            </p>
          </div>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--line)" }} role="list">
            {entries.map((entry) => {
              const isCurrent = entry.ip_address === ip;
              const confirming = confirmId === entry.id;
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center gap-3 px-4 py-3"
                  style={{ borderColor: "var(--line)" }}
                >
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{
                      background: isCurrent
                        ? "color-mix(in srgb, var(--accent) 12%, white)"
                        : "var(--bg-deep)",
                      color: isCurrent ? "var(--accent)" : "var(--ink-muted)",
                    }}
                  >
                    <IconShield size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="text-sm font-semibold tabular-nums" style={{ color: "var(--ink)" }}>
                        {entry.ip_address}
                      </code>
                      {isCurrent ? (
                        <span className="text-xs font-medium" style={{ color: "var(--accent)" }}>
                          This device
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-xs" style={{ color: "var(--ink-muted)" }}>
                      {entry.label || "Office network"} · added {formatWhen(entry.created_at)}
                    </p>
                  </div>
                  {confirming ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void removeEntry(entry.id)}
                        className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-white"
                        style={{ background: "var(--danger)" }}
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmId(null)}
                        className="rounded-md border px-2.5 py-1.5 text-xs font-medium"
                        style={{ borderColor: "var(--line)", color: "var(--ink-muted)" }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmId(entry.id)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition hover:bg-[var(--bg-deep)]"
                      style={{ borderColor: "var(--line)", color: "var(--danger)" }}
                      aria-label={`Remove ${entry.ip_address}`}
                    >
                      <IconTrash size={15} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="text-xs leading-relaxed" style={{ color: "var(--ink-muted)" }}>
        Removing the last network turns the firewall off. Changing office broadband may change the public IP — approve the new one while on-site.
      </p>
    </div>
  );
}
