"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { amountInWordsInr } from "@/lib/amount-in-words";
import { formatEntryDate } from "@/lib/uk-square-payments";

export type UkSquareAdvanceKind = "advance" | "refund";

export type UkSquareAdvanceRow = {
  id: string;
  destination: "d_kantha" | "d_kantha_cash";
  entryDate: string;
  amount: number;
  note: string;
  entryKind?: UkSquareAdvanceKind;
};

type Props = {
  /** Sum of BSP Excess Cash across all sites (before advances). */
  bspTotal: number;
  /** Advances already posted (lessened from BSP). */
  advances: UkSquareAdvanceRow[];
  /** Sum of site D KANTHA Cash entries — nets against the advance pool. */
  siteKanthaCashTotal?: number;
  busy?: boolean;
  /** Accounts may view only; Boss can add/edit/delete. */
  readOnly?: boolean;
  onClose: () => void;
  onSave?: (input: {
    destination: "d_kantha" | "d_kantha_cash";
    entryDate: string;
    amount: number;
    remarks: string;
    entryKind: UkSquareAdvanceKind;
  }) => Promise<void>;
  onUpdate?: (input: {
    id: string;
    destination: "d_kantha" | "d_kantha_cash";
    entryDate: string;
    amount: number;
    remarks: string;
    entryKind: UkSquareAdvanceKind;
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
};

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseMoney(raw: string): number | null {
  const t = raw.trim().replace(/,/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatInr(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

function destLabel(d: "d_kantha" | "d_kantha_cash") {
  return d === "d_kantha" ? "Mr. D Kantha (W)" : "D KANTHA Cash";
}

function signedAmount(row: UkSquareAdvanceRow) {
  return row.entryKind === "refund" ? -row.amount : row.amount;
}

export function UkSquareAdvanceModal({
  bspTotal,
  advances,
  siteKanthaCashTotal = 0,
  busy,
  readOnly = false,
  onClose,
  onSave,
  onUpdate,
  onDelete,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [entryKind, setEntryKind] = useState<UkSquareAdvanceKind>("advance");
  const [destination, setDestination] = useState<"d_kantha" | "d_kantha_cash">(
    "d_kantha_cash",
  );
  const [entryDate, setEntryDate] = useState(todayIso);
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (menuId == null) return;
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuId(null);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuId(null);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuId]);

  const editingRow = useMemo(
    () => (editingId ? advances.find((a) => a.id === editingId) ?? null : null),
    [advances, editingId],
  );

  const advancesTotal = useMemo(
    () => advances.reduce((s, a) => s + signedAmount(a), 0),
    [advances],
  );
  /** Net advance to D KANTHA Cash still outstanding (refundable). */
  const kanthaCashAdvanceOutstanding = useMemo(() => {
    return advances.reduce((s, a) => {
      if (a.destination !== "d_kantha_cash") return s;
      return s + signedAmount(a);
    }, 0);
  }, [advances]);
  /** Advance pool after site D KANTHA Cash has drawn it down. */
  const advancesNetOfKanthaCash = advancesTotal - (siteKanthaCashTotal || 0);
  /** Exclude the row being edited so BSP preview uses the new amount. */
  const advancesTotalForPreview = useMemo(() => {
    if (!editingRow) return advancesTotal;
    return advancesTotal - signedAmount(editingRow);
  }, [advancesTotal, editingRow]);
  const kanthaCashOutstandingForPreview = useMemo(() => {
    if (!editingRow || editingRow.destination !== "d_kantha_cash") {
      return kanthaCashAdvanceOutstanding;
    }
    return kanthaCashAdvanceOutstanding - signedAmount(editingRow);
  }, [editingRow, kanthaCashAdvanceOutstanding]);

  /** Can go negative when advances exceed sheet BSP. */
  const bspAvailable = (bspTotal || 0) - advancesTotalForPreview;
  const amountN = parseMoney(amount);
  const signedPost =
    amountN == null ? 0 : entryKind === "refund" ? -amountN : amountN;
  const bspAfterPost =
    amountN == null ? bspAvailable : bspAvailable - signedPost;
  const amountWords = useMemo(() => {
    if (amountN == null) return null;
    return amountInWordsInr(amountN);
  }, [amountN]);
  const isRefund = entryKind === "refund";
  const effectiveDestination: "d_kantha" | "d_kantha_cash" = isRefund
    ? "d_kantha_cash"
    : destination;

  function resetForm() {
    setEditingId(null);
    setEntryKind("advance");
    setDestination("d_kantha_cash");
    setEntryDate(todayIso());
    setAmount("");
    setRemarks("");
    setError(null);
  }

  function startEdit(row: UkSquareAdvanceRow) {
    setMenuId(null);
    setEditingId(row.id);
    setEntryKind(row.entryKind === "refund" ? "refund" : "advance");
    setDestination(
      row.entryKind === "refund" ? "d_kantha_cash" : row.destination,
    );
    setEntryDate(row.entryDate);
    setAmount(String(row.amount));
    setRemarks(row.note ?? "");
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (readOnly || saving || busy) return;
    if (!entryDate) {
      setError("Date is required.");
      return;
    }
    if (amountN == null) {
      setError("Enter a valid amount greater than zero.");
      return;
    }
    if (isRefund && amountN > kanthaCashOutstandingForPreview + 0.5) {
      setError(
        `Refund cannot exceed outstanding D KANTHA Cash advances (${formatInr(kanthaCashOutstandingForPreview)}).`,
      );
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (editingId && onUpdate) {
        await onUpdate({
          id: editingId,
          destination: effectiveDestination,
          entryDate,
          amount: amountN,
          remarks: remarks.trim(),
          entryKind,
        });
      } else if (onSave) {
        await onSave({
          destination: effectiveDestination,
          entryDate,
          amount: amountN,
          remarks: remarks.trim(),
          entryKind,
        });
      }
      resetForm();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : editingId
            ? "Could not update entry."
            : isRefund
              ? "Could not post refund."
              : "Could not post advance.",
      );
    } finally {
      setSaving(false);
    }
  }

  const canEdit = !readOnly && Boolean(onUpdate);
  const canMutate = !readOnly;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uk-square-advance-title"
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
          {readOnly ? "View only" : "Boss only"}
        </p>
        <h2
          id="uk-square-advance-title"
          className="mt-1 text-2xl font-semibold"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {editingId
            ? isRefund
              ? "Edit refund"
              : "Edit advance"
            : isRefund
              ? "Refund advance"
              : "Advance"}
        </h2>
        <p
          className="mt-1 text-sm"
          style={{ color: "var(--ink-muted)", fontFamily: "var(--font-body)" }}
        >
          {readOnly
            ? "BSP after advances and the advance log. Only Boss can add or edit entries."
            : isRefund
              ? "Return advance from D KANTHA Cash back to BSP Excess Cash. Not linked to any site."
              : "Not linked to any site. Choose where the advance goes — the amount is taken from total BSP Excess Cash."}
        </p>

        {readOnly ? (
          <div
            className="mt-5 rounded-xl border px-4 py-3"
            style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
          >
            <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Total BSP after advances
            </p>
            <p
              className="mt-1 text-2xl font-semibold tabular-nums"
              style={{
                fontFamily: "var(--font-display)",
                color: bspAvailable < 0 ? "var(--danger)" : undefined,
              }}
            >
              {formatInr(bspAvailable)}
            </p>
            <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
              Sheet BSP {formatInr(bspTotal)}
              {advancesTotal !== 0
                ? ` − net advances ${formatInr(advancesTotal)}`
                : ""}
            </p>
            {bspAvailable < 0 ? (
              <p className="mt-1 text-xs font-medium" style={{ color: "var(--danger)" }}>
                BSP is negative — advances exceed Excess Cash.
              </p>
            ) : null}
          </div>
        ) : (
        <form
          onSubmit={(ev) => void submit(ev)}
          className="mt-5 grid gap-4"
          style={{ fontFamily: "var(--font-body)" }}
        >
          <div>
            <p className="mb-2 text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
              Type
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["advance", "Advance"],
                  ["refund", "Refund"],
                ] as const
              ).map(([key, label]) => {
                const active = entryKind === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setEntryKind(key);
                      if (key === "refund") setDestination("d_kantha_cash");
                    }}
                    className="rounded-xl border px-3 py-3 text-left text-sm font-semibold transition"
                    style={{
                      borderColor: active ? "var(--accent)" : "var(--line)",
                      background: active ? "var(--accent-soft)" : "#fff",
                      color: "var(--ink)",
                      boxShadow: active ? "var(--shadow)" : undefined,
                    }}
                    aria-pressed={active}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {!isRefund ? (
            <div>
              <p className="mb-2 text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
                Goes to
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["d_kantha", "Mr. D Kantha (W)"],
                    ["d_kantha_cash", "D KANTHA Cash"],
                  ] as const
                ).map(([key, label]) => {
                  const active = destination === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDestination(key)}
                      className="rounded-xl border px-3 py-3 text-left text-sm font-semibold transition"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--line)",
                        background: active ? "var(--accent-soft)" : "#fff",
                        color: "var(--ink)",
                        boxShadow: active ? "var(--shadow)" : undefined,
                      }}
                      aria-pressed={active}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              className="rounded-xl border px-4 py-3"
              style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
            >
              <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
                Refund from
              </p>
              <p className="mt-1 text-sm font-semibold">D KANTHA Cash</p>
              <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Outstanding advances{" "}
                <span className="font-semibold tabular-nums">
                  {formatInr(kanthaCashOutstandingForPreview)}
                </span>
              </p>
            </div>
          )}

          <div
            className="rounded-xl border px-4 py-3"
            style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
          >
            <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Total BSP after advances
            </p>
            <p
              className="mt-1 text-2xl font-semibold tabular-nums"
              style={{
                fontFamily: "var(--font-display)",
                color: bspAvailable < 0 ? "var(--danger)" : undefined,
              }}
            >
              {formatInr(bspAvailable)}
            </p>
            <p className="mt-1 text-xs" style={{ color: "var(--ink-muted)" }}>
              Sheet BSP {formatInr(bspTotal)}
              {advancesTotalForPreview !== 0
                ? ` − net advances ${formatInr(advancesTotalForPreview)}`
                : ""}
              {amountN != null
                ? ` · after this ${formatInr(bspAfterPost)}`
                : ""}
            </p>
            {bspAfterPost < 0 ? (
              <p className="mt-1 text-xs font-medium" style={{ color: "var(--danger)" }}>
                BSP will show negative — advances can exceed Excess Cash.
              </p>
            ) : null}
          </div>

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
              rows={2}
              className="w-full rounded-md border px-3 py-2 text-sm resize-y min-h-[3.5rem]"
              style={{ borderColor: "var(--line)", background: "#fff", color: "var(--ink)" }}
            />
          </label>

          {error ? (
            <p className="text-sm font-medium" style={{ color: "var(--danger)" }} role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            {editingId ? (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-md border px-4 py-2.5 font-semibold"
                style={{ borderColor: "var(--line)", background: "#fff" }}
              >
                Cancel edit
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border px-4 py-2.5 font-semibold"
                style={{ borderColor: "var(--line)", background: "#fff" }}
              >
                Close
              </button>
            )}
            <button
              type="submit"
              disabled={busy || saving}
              className="rounded-md px-4 py-2.5 font-semibold text-white disabled:opacity-60"
              style={{ background: "var(--accent)" }}
            >
              {saving
                ? editingId
                  ? "Saving…"
                  : "Posting…"
                : editingId
                  ? "Save changes"
                  : isRefund
                    ? "Post refund"
                    : "Post advance"}
            </button>
          </div>
        </form>
        )}

        {readOnly ? (
          <div className="mt-4" style={{ fontFamily: "var(--font-body)" }}>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border px-4 py-2.5 font-semibold"
              style={{ borderColor: "var(--line)", background: "#fff" }}
            >
              Close
            </button>
          </div>
        ) : null}

        <div className="mt-6" style={{ fontFamily: "var(--font-body)" }}>
          <p className="text-sm font-semibold">Advance log</p>
          <div
            className="mt-2 overflow-hidden rounded-xl border"
            style={{ borderColor: "var(--line)" }}
          >
            <table className="min-w-full text-left text-sm">
              <thead style={{ background: "var(--bg-deep)", color: "var(--ink-muted)" }}>
                <tr>
                  <th className="px-3 py-2 font-semibold">Date</th>
                  <th className="px-3 py-2 font-semibold">Type / To</th>
                  <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  {canMutate && (canEdit || onDelete) ? (
                    <th className="px-3 py-2" />
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {advances.length === 0 ? (
                  <tr className="border-t" style={{ borderColor: "var(--line)" }}>
                    <td
                      colSpan={canMutate && (canEdit || onDelete) ? 4 : 3}
                      className="px-3 py-4 text-center text-sm"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      No advances yet.
                    </td>
                  </tr>
                ) : (
                  <>
                    {advances.map((row) => (
                      <tr
                        key={row.id}
                        className="border-t"
                        style={{
                          borderColor: "var(--line)",
                          background:
                            editingId === row.id ? "var(--accent-soft)" : undefined,
                        }}
                      >
                        <td className="px-3 py-2 whitespace-nowrap">
                          {formatEntryDate(row.entryDate)}
                        </td>
                        <td
                          className="px-3 py-2"
                          title={row.note.trim() || undefined}
                        >
                          <span className="font-medium">
                            {row.entryKind === "refund" ? "Refund" : "Advance"}
                          </span>
                          <span
                            className="mt-0.5 block text-[11px]"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            {row.entryKind === "refund"
                              ? `from ${destLabel(row.destination)}`
                              : `to ${destLabel(row.destination)}`}
                          </span>
                        </td>
                        <td
                          className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap"
                          style={
                            row.entryKind === "refund"
                              ? { color: "var(--danger)" }
                              : undefined
                          }
                        >
                          {formatInr(signedAmount(row))}
                        </td>
                        {canMutate && (canEdit || onDelete) ? (
                          <td className="relative px-3 py-2 text-right whitespace-nowrap">
                            <div
                              className="relative inline-block"
                              ref={menuId === row.id ? menuRef : undefined}
                            >
                              <button
                                type="button"
                                disabled={busy || saving}
                                aria-label="Advance actions"
                                aria-haspopup="menu"
                                aria-expanded={menuId === row.id}
                                onClick={() =>
                                  setMenuId((prev) =>
                                    prev === row.id ? null : row.id,
                                  )
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border disabled:opacity-50"
                                style={{
                                  borderColor: "var(--line)",
                                  background: "#fff",
                                  color: "var(--ink)",
                                }}
                              >
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  aria-hidden="true"
                                >
                                  <circle cx="12" cy="5" r="1.75" />
                                  <circle cx="12" cy="12" r="1.75" />
                                  <circle cx="12" cy="19" r="1.75" />
                                </svg>
                              </button>
                              {menuId === row.id ? (
                                <div
                                  role="menu"
                                  className="absolute right-0 z-40 mt-1 min-w-[8rem] overflow-hidden rounded-lg border shadow-[var(--shadow)]"
                                  style={{
                                    borderColor: "var(--line)",
                                    background: "var(--panel)",
                                  }}
                                >
                                  {canEdit ? (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={busy || saving}
                                      onClick={() => startEdit(row)}
                                      className="block w-full px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--accent-soft)] disabled:opacity-50"
                                      style={{ color: "var(--accent)" }}
                                    >
                                      Edit
                                    </button>
                                  ) : null}
                                  {onDelete ? (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={busy || saving}
                                      onClick={() => {
                                        setMenuId(null);
                                        void onDelete(row.id);
                                      }}
                                      className="block w-full px-3 py-2 text-left text-sm font-semibold disabled:opacity-50"
                                      style={{ color: "var(--danger)" }}
                                    >
                                      Delete
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                    <tr
                      className="border-t"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <td className="px-3 py-2 font-medium" colSpan={2}>
                        Net advances (log)
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatInr(advancesTotal)}
                      </td>
                      {canMutate && (canEdit || onDelete) ? (
                        <td className="px-3 py-2" />
                      ) : null}
                    </tr>
                    <tr
                      className="border-t"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <td className="px-3 py-2 font-medium" colSpan={2}>
                        − Site D KANTHA Cash
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                        {formatInr(siteKanthaCashTotal || null)}
                      </td>
                      {canMutate && (canEdit || onDelete) ? (
                        <td className="px-3 py-2" />
                      ) : null}
                    </tr>
                    <tr
                      className="border-t-2"
                      style={{
                        borderColor: "var(--line)",
                        background: "var(--bg-deep)",
                      }}
                    >
                      <td className="px-3 py-2.5 font-semibold" colSpan={2}>
                        Net advance
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap"
                        style={
                          advancesNetOfKanthaCash < 0
                            ? { color: "var(--danger)" }
                            : undefined
                        }
                      >
                        {formatInr(advancesNetOfKanthaCash)}
                      </td>
                      {canMutate && (canEdit || onDelete) ? (
                        <td className="px-3 py-2.5" />
                      ) : null}
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
