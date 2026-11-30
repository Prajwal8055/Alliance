"use client";

import { useMemo, useState } from "react";
import { amountInWordsInr } from "@/lib/amount-in-words";
import type { UkSquareBooking } from "@/lib/uk-square-data";
import {
  categoryMeta,
  dobToIsoDate,
  formatEntryDate,
  isSeedPaymentEntry,
  paymentApprovalChange,
  type UkSquarePaymentCategory,
  type UkSquarePaymentEntry,
} from "@/lib/uk-square-payments";

type Props = {
  booking: UkSquareBooking;
  category: UkSquarePaymentCategory;
  entries: UkSquarePaymentEntry[];
  /** Booking amount shown as Sl 1 · DOB until dated lines exist. */
  seedAmount?: number | null;
  canAdd: boolean;
  canDelete: boolean;
  isBoss?: boolean;
  busy?: boolean;
  onClose: () => void;
  onAdd: (input: {
    entryDate: string;
    amount: number;
    remarks: string;
  }) => Promise<void>;
  onDelete: (entry: UkSquarePaymentEntry) => Promise<void>;
  onApprove?: (entry: UkSquarePaymentEntry) => Promise<void>;
};

function formatInr(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

function parseMoney(raw: string): number | null {
  const t = raw.trim().replace(/,/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function UkSquarePaymentModal({
  booking,
  category,
  entries,
  seedAmount = null,
  canAdd,
  canDelete,
  isBoss = false,
  busy,
  onClose,
  onAdd,
  onDelete,
  onApprove,
}: Props) {
  const meta = categoryMeta(category);
  const [entryDate, setEntryDate] = useState(todayIso);
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const seedRow = useMemo(() => {
    if (entries.length > 0) return null;
    if (seedAmount == null || seedAmount <= 0) return null;
    const iso =
      dobToIsoDate(booking.dob) || new Date().toISOString().slice(0, 10);
    return { entrySlNo: 1, entryDate: iso, amount: seedAmount };
  }, [entries.length, seedAmount, booking.dob]);

  const change = useMemo(
    () => paymentApprovalChange(entries, seedAmount),
    [entries, seedAmount],
  );

  const total = useMemo(() => {
    if (entries.length > 0) {
      return entries
        .filter((e) => e.status !== "pending")
        .reduce((s, e) => s + e.amount, 0);
    }
    return seedRow?.amount ?? 0;
  }, [entries, seedRow]);
  const showRowActions = canDelete || (isBoss && Boolean(onApprove));
  const nextSl = useMemo(
    () =>
      entries.length > 0
        ? entries.reduce((m, e) => Math.max(m, e.entrySlNo), 0) + 1
        : seedRow
          ? 2
          : 1,
    [entries, seedRow],
  );
  const amountWords = useMemo(() => {
    const n = parseMoney(amount);
    if (n == null || n <= 0) return null;
    return amountInWordsInr(n);
  }, [amount]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canAdd || saving || busy) return;
    if (!entryDate) {
      setError("Date is required.");
      return;
    }
    const n = parseMoney(amount);
    if (n == null || n <= 0) {
      setError("Enter a valid amount greater than zero.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onAdd({ entryDate, amount: n, remarks: remarks.trim() });
      setAmount("");
      setRemarks("");
      setEntryDate(todayIso());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add entry.");
    } finally {
      setSaving(false);
    }
  }

  async function approveWithContext(row: UkSquarePaymentEntry) {
    if (!onApprove) return;
    const msg = change
      ? `Approve Sl ${row.entrySlNo} · ${formatInr(row.amount)}?\n\nBefore: ${formatInr(change.before)}\nAfter approval: ${formatInr(change.after)}\n\nSheet seed lines with no remarks will be removed so only the updated dated entry remains.`
      : `Approve payment Sl ${row.entrySlNo} · ${formatInr(row.amount)}?`;
    if (!window.confirm(msg)) return;
    await onApprove(row);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uk-square-pay-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-6 shadow-[var(--shadow)]"
        style={{ background: "var(--panel)", borderColor: "var(--line)" }}
        onClick={(ev) => ev.stopPropagation()}
      >
        <p
          className="text-xs uppercase tracking-[0.16em]"
          style={{ color: "var(--accent)", fontFamily: "var(--font-body)" }}
        >
          Site {booking.siteNo || "—"} · {booking.clientName}
        </p>
        <h2
          id="uk-square-pay-title"
          className="mt-1 text-2xl font-semibold"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {meta.label}
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)", fontFamily: "var(--font-body)" }}>
          {meta.note}.
          {canAdd
            ? " Add one dated amount at a time."
            : " View only — Accounts or Boss can add entries."}
        </p>

        {change ? (
          <div
            className="mt-4 rounded-xl border px-3.5 py-3"
            style={{
              borderColor: "color-mix(in srgb, var(--warn) 45%, var(--line))",
              background: "var(--warn-soft)",
            }}
            role="status"
          >
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--warn)" }}>
              Awaiting Boss approval
            </p>
            <p className="mt-1.5 text-sm tabular-nums" style={{ color: "var(--ink)" }}>
              Before{" "}
              <span className="font-semibold line-through opacity-80">
                {formatInr(change.before)}
              </span>
              <span className="mx-2" style={{ color: "var(--ink-muted)" }}>
                →
              </span>
              After{" "}
              <span className="font-semibold" style={{ color: "var(--accent)" }}>
                {formatInr(change.after)}
              </span>
            </p>
            <p className="mt-1 text-[11px]" style={{ color: "var(--ink-muted)" }}>
              Pending {formatInr(change.pending)}. On approve, empty seed lines are removed;
              only the updated dated entry is kept.
            </p>
          </div>
        ) : null}

        <div
          className="mt-4 overflow-hidden rounded-xl border"
          style={{ borderColor: "var(--line)" }}
        >
          <table className="min-w-full text-left text-sm" style={{ fontFamily: "var(--font-body)" }}>
            <thead style={{ background: "var(--bg-deep)", color: "var(--ink-muted)" }}>
              <tr>
                <th className="px-3 py-2 font-semibold">Sl</th>
                <th className="px-3 py-2 font-semibold">Date</th>
                <th className="px-3 py-2 font-semibold">Remarks</th>
                <th className="px-3 py-2 text-right font-semibold">Amount</th>
                {showRowActions ? <th className="px-3 py-2 font-semibold"> </th> : null}
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 && !seedRow ? (
                <tr className="border-t" style={{ borderColor: "var(--line)" }}>
                  <td
                    colSpan={showRowActions ? 5 : 4}
                    className="px-3 py-6 text-center text-sm"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    No entries yet. Add the first payment below.
                  </td>
                </tr>
              ) : null}
              {seedRow ? (
                <tr className="border-t" style={{ borderColor: "var(--line)" }}>
                  <td className="px-3 py-2.5 tabular-nums">{seedRow.entrySlNo}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {formatEntryDate(seedRow.entryDate)}
                  </td>
                  <td className="px-3 py-2.5" style={{ color: "var(--ink-muted)" }}>
                    Sheet seed
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                    {formatInr(seedRow.amount)}
                  </td>
                  {showRowActions ? <td className="px-3 py-2.5" /> : null}
                </tr>
              ) : null}
              {entries.map((row) => {
                const pending = row.status === "pending";
                const seedLike = isSeedPaymentEntry(row, booking.dob);
                return (
                  <tr
                    key={row.id}
                    className="border-t"
                    style={{
                      borderColor: "var(--line)",
                      background: pending ? "var(--warn-soft)" : undefined,
                    }}
                  >
                    <td className="px-3 py-2.5 tabular-nums">{row.entrySlNo}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {formatEntryDate(row.entryDate)}
                    </td>
                    <td className="px-3 py-2.5 max-w-[10rem] whitespace-pre-wrap">
                      <span className="inline-flex flex-col gap-1">
                        <span>
                          {row.note?.trim() || (seedLike ? "Sheet seed" : "—")}
                        </span>
                        {pending ? (
                          <span
                            className="w-fit rounded px-2 py-0.5 text-[11px] font-semibold"
                            style={{ color: "var(--warn)", background: "var(--panel)" }}
                          >
                            Pending approval
                          </span>
                        ) : null}
                        {seedLike && change ? (
                          <span
                            className="w-fit text-[11px] font-medium"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            Removed after approval
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td
                      className="px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap"
                      style={
                        pending
                          ? { color: "var(--warn)" }
                          : seedLike && change
                            ? { textDecoration: "line-through", color: "var(--ink-muted)" }
                            : undefined
                      }
                    >
                      {formatInr(row.amount)}
                    </td>
                    {showRowActions ? (
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {pending && isBoss && onApprove ? (
                            <button
                              type="button"
                              disabled={busy || saving}
                              onClick={() => void approveWithContext(row)}
                              className="text-xs font-semibold disabled:opacity-50"
                              style={{ color: "var(--accent)" }}
                            >
                              Approve
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              disabled={busy || saving}
                              onClick={() => void onDelete(row)}
                              className="text-xs font-semibold disabled:opacity-50"
                              style={{ color: "var(--danger)" }}
                            >
                              Delete
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
              <tr
                className="border-t-2"
                style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
              >
                <td className="px-3 py-2.5 font-semibold" colSpan={3}>
                  {change ? "Total after approval" : "Total (approved)"}
                </td>
                <td
                  className="px-3 py-2.5 text-right font-semibold tabular-nums"
                  style={change ? { color: "var(--accent)" } : undefined}
                >
                  {formatInr(change ? change.after : total || null)}
                </td>
                {showRowActions ? <td /> : null}
              </tr>
            </tbody>
          </table>
        </div>

        {canAdd ? (
          <form
            onSubmit={(ev) => void submit(ev)}
            className="mt-5 grid gap-3"
            style={{ fontFamily: "var(--font-body)" }}
          >
            <p className="text-sm font-semibold">
              Add entry · Sl {nextSl}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Date
                <input
                  type="date"
                  required
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="rounded-md border px-3 py-2 text-sm"
                  style={{ borderColor: "var(--line)", background: "#fff", color: "var(--ink)" }}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Amount
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={amount}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^\d.]/g, "");
                    const parts = raw.split(".");
                    const next =
                      parts.length <= 1
                        ? raw
                        : `${parts[0]}.${parts.slice(1).join("")}`;
                    setAmount(next);
                  }}
                  onKeyDown={(e) => {
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    if (
                      e.key.length === 1 &&
                      !/[0-9.]/.test(e.key)
                    ) {
                      e.preventDefault();
                    }
                  }}
                  placeholder="50000"
                  className="rounded-md border px-3 py-2 text-sm"
                  style={{ borderColor: "var(--line)", background: "#fff", color: "var(--ink)" }}
                />
                {amountWords ? (
                  <span className="text-[11px] leading-snug" style={{ color: "var(--ink-muted)" }}>
                    {amountWords}
                  </span>
                ) : null}
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
              Remarks
              <textarea
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional notes"
                rows={3}
                className="w-full rounded-md border px-3 py-2 text-sm resize-y min-h-[4.5rem]"
                style={{ borderColor: "var(--line)", background: "#fff", color: "var(--ink)" }}
              />
            </label>
            {error ? (
              <p className="text-sm font-medium" style={{ color: "var(--danger)" }} role="alert">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border px-4 py-2.5 font-semibold"
                style={{ borderColor: "var(--line)", background: "#fff" }}
              >
                Close
              </button>
              <button
                type="submit"
                disabled={busy || saving}
                className="rounded-md px-4 py-2.5 font-semibold text-white disabled:opacity-60"
                style={{ background: "var(--accent)" }}
              >
                {saving ? "Saving…" : "Add entry"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5" style={{ fontFamily: "var(--font-body)" }}>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-4 py-2.5 font-semibold text-white"
              style={{ background: "var(--accent)" }}
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
