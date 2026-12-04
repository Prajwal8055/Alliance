"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatDisplayDate, formatMoney } from "@/lib/dates";
import type { Advance, AdvanceStatus } from "@/lib/types";

export type AdvanceRepaymentLine = {
  date: string;
  amount: number;
  via: string;
};

type Props = {
  title: string;
  rows: Advance[];
  /** Names already used for an active advance of this kind (cannot repeat here). */
  blockedNames?: string[];
  /** Suggested names (e.g. from the other advance type). */
  knownNames?: string[];
  bookDate: string;
  canCreate: boolean;
  isBoss: boolean;
  busy?: boolean;
  onAdd: (input: { person_name: string; amount: number; entry_date: string }) => Promise<void>;
  onApprove: (id: string) => Promise<void>;
  /** Opens Cash Book Add receipt with this advance person preselected. */
  onRepay: (row: Advance) => void;
  /** Opens Cash Book voucher (money out) to add more advance for this person. */
  onAddMore: (row: Advance) => void;
  onUndoRepay: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onFetchRepayments: (row: Advance) => Promise<AdvanceRepaymentLine[]>;
};

function outstandingOf(row: Advance) {
  return Math.max(0, Number(row.amount) - Number(row.repaid_amount ?? 0));
}

function statusLabel(status: AdvanceStatus) {
  if (status === "pending") return "Pending";
  if (status === "approved") return "Approved";
  return "Repaid";
}

function statusColor(status: AdvanceStatus) {
  if (status === "pending") return "var(--warn)";
  if (status === "approved") return "var(--accent)";
  return "var(--ink-muted)";
}

export function AdvancesPanel({
  title,
  rows,
  blockedNames = [],
  knownNames = [],
  bookDate,
  canCreate,
  isBoss,
  busy = false,
  onAdd,
  onApprove,
  onRepay,
  onAddMore,
  onUndoRepay,
  onDelete,
  onFetchRepayments,
}: Props) {
  const nameListId = `${title.replace(/\s+/g, "-").toLowerCase()}-names`;
  const [personName, setPersonName] = useState("");
  const [amount, setAmount] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyRow, setHistoryRow] = useState<Advance | null>(null);
  const [historyLines, setHistoryLines] = useState<AdvanceRepaymentLine[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const blockedKeys = useMemo(
    () => new Set(blockedNames.map((n) => n.trim().toLowerCase()).filter(Boolean)),
    [blockedNames],
  );
  const suggestionNames = useMemo(
    () =>
      knownNames.filter((n) => !blockedKeys.has(n.trim().toLowerCase())),
    [knownNames, blockedKeys],
  );

  const totalOut = useMemo(
    () =>
      rows
        .filter((r) => r.status === "approved")
        .reduce((s, r) => s + outstandingOf(r), 0),
    [rows],
  );
  const totalPending = useMemo(
    () => rows.filter((r) => r.status === "pending").reduce((s, r) => s + Number(r.amount), 0),
    [rows],
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canCreate) return;
    const name = personName.trim();
    if (!name) {
      setError("Name is required");
      return;
    }
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) {
      setError("Enter a valid advance amount");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onAdd({ person_name: name, amount: n, entry_date: bookDate });
      setPersonName("");
      setAmount("");
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save";
      if (/advances_active_person|duplicate key/i.test(msg)) {
        setError(
          `Could not add another advance for “${name}”. Run migration 062_advances_allow_multiple_active.sql in Supabase.`,
        );
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  }

  async function openRepaymentHistory(row: Advance) {
    setHistoryRow(row);
    setHistoryLines([]);
    setHistoryError(null);
    setHistoryBusy(true);
    try {
      const lines = await onFetchRepayments(row);
      setHistoryLines(lines);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Could not load repayments");
    } finally {
      setHistoryBusy(false);
    }
  }

  function closeRepaymentHistory() {
    setHistoryRow(null);
    setHistoryLines([]);
    setHistoryError(null);
    setHistoryBusy(false);
  }

  return (
    <section style={{ fontFamily: "var(--font-body)" }}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
            {title}
          </h2>
        </div>
        {canCreate && !formOpen ? (
          <button
            type="button"
            aria-label={`Add ${title}`}
            onClick={() => {
              setFormOpen(true);
              setError(null);
            }}
            className="app-btn app-btn-primary inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] p-0 text-2xl font-semibold leading-none"
          >
            +
          </button>
        ) : null}
      </div>

      {formOpen && canCreate ? (
        <form
          onSubmit={submit}
          className="app-card mb-5 grid gap-3 p-4 md:grid-cols-[1.4fr_0.8fr_auto]"
        >
          <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
            Name of the person
            <input
              required
              list={nameListId}
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              className="app-input text-sm"
              style={{ borderColor: "var(--line)", color: "var(--ink)" }}
              placeholder="Person name"
              autoFocus
            />
            <datalist id={nameListId}>
              {suggestionNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
            Advance amount
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="app-input text-sm"
              style={{ borderColor: "var(--line)", color: "var(--ink)" }}
            />
          </label>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={saving || busy}
              className="app-btn app-btn-primary disabled:opacity-60"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setError(null);
              }}
              className="app-btn"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <p className="mb-3 text-sm" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      ) : null}

      <div className="app-card overflow-x-auto">
        <table className="app-table min-w-full text-left text-sm">
          <thead style={{ background: "var(--bg-deep)", color: "var(--ink-muted)" }}>
            <tr>
              <th className="px-3 py-2.5 font-medium whitespace-nowrap">Sl.no</th>
              <th className="px-3 py-2.5 font-medium">Date</th>
              <th className="px-3 py-2.5 font-medium">Name of the person</th>
              <th className="px-3 py-2.5 font-medium text-right">Amount due</th>
              <th className="px-3 py-2.5 font-medium">Status</th>
              <th className="w-0 px-2 py-2.5 text-center text-xs font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center" style={{ color: "var(--ink-muted)" }}>
                  No {title.toLowerCase()} entries yet.
                </td>
              </tr>
            ) : null}
            {rows.map((row, index) => {
              const due = outstandingOf(row);
              const displayAmount = row.status === "repaid" ? 0 : due;
              return (
              <tr key={row.id} className="border-t" style={{ borderColor: "var(--line)" }}>
                <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{index + 1}</td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {formatDisplayDate(row.entry_date)}
                </td>
                <td className="px-3 py-2.5 font-medium">
                  <button
                    type="button"
                    onClick={() => void openRepaymentHistory(row)}
                    className="text-left font-medium underline-offset-2 hover:underline"
                    style={{ color: "var(--ink)" }}
                    title={`View repayments for ${row.person_name}`}
                  >
                    {row.person_name}
                  </button>
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  <span className="font-semibold tabular-nums">{formatMoney(displayAmount)}</span>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span
                    className="rounded-full px-2 py-0.5 text-xs font-semibold"
                    style={{
                      color: statusColor(row.status),
                      background: "var(--bg-deep)",
                    }}
                  >
                    {statusLabel(row.status)}
                  </span>
                </td>
                <td className="w-0 px-2 py-2.5 whitespace-nowrap">
                  <div className="flex items-center justify-end gap-1">
                    {row.status === "pending" && isBoss ? (
                      <button
                        type="button"
                        disabled={saving || busy}
                        onClick={async () => {
                          if (!confirm(`Approve advance for ${row.person_name}?`)) return;
                          setSaving(true);
                          setError(null);
                          try {
                            await onApprove(row.id);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Approve failed");
                          } finally {
                            setSaving(false);
                          }
                        }}
                        className="rounded-md px-2 py-1 text-xs font-semibold text-white disabled:opacity-60"
                        style={{ background: "var(--accent)" }}
                      >
                        Approve
                      </button>
                    ) : null}
                    {row.status === "approved" || row.status === "pending" ? (
                      <button
                        type="button"
                        disabled={saving || busy || !canCreate}
                        onClick={() => onAddMore(row)}
                        className="rounded-md border px-2 py-1 text-xs font-semibold disabled:opacity-60"
                        style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                        title={`Add more advance for ${row.person_name} via voucher (money out)`}
                      >
                        Add more
                      </button>
                    ) : null}
                    {row.status === "approved" ? (
                      <button
                        type="button"
                        disabled={saving || busy}
                        onClick={() => onRepay(row)}
                        className="rounded-md border px-2 py-1 text-xs font-semibold disabled:opacity-60"
                        style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                        title={`Add receipt to recover ${row.person_name}'s advance`}
                      >
                        Repay
                      </button>
                    ) : null}
                    {row.status === "repaid" ? (
                      <button
                        type="button"
                        disabled={saving || busy}
                        onClick={async () => {
                          if (
                            !confirm(
                              `Undo repay for ${row.person_name}? Advance goes back to Approved and cash is marked out again.`,
                            )
                          ) {
                            return;
                          }
                          setSaving(true);
                          setError(null);
                          try {
                            await onUndoRepay(row.id);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Undo repay failed");
                          } finally {
                            setSaving(false);
                          }
                        }}
                        className="rounded-md border px-2 py-1 text-xs font-semibold disabled:opacity-60"
                        style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                      >
                        Undo repay
                      </button>
                    ) : null}
                    {(isBoss || row.status === "pending") ? (
                      <button
                        type="button"
                        disabled={saving || busy}
                        onClick={async () => {
                          if (!confirm(`Delete advance for ${row.person_name}?`)) return;
                          setSaving(true);
                          setError(null);
                          try {
                            await onDelete(row.id);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Delete failed");
                          } finally {
                            setSaving(false);
                          }
                        }}
                        className="rounded-md px-2 py-1 text-xs font-semibold disabled:opacity-40"
                        style={{ color: "var(--danger)" }}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-sm" style={{ color: "var(--ink-muted)" }}>
        <p>
          Pending: <span className="font-semibold" style={{ color: "var(--ink)" }}>{formatMoney(totalPending)}</span>
        </p>
        <p>
          Approved / out:{" "}
          <span className="font-semibold" style={{ color: "var(--danger)" }}>{formatMoney(totalOut)}</span>
        </p>
      </div>

      {historyRow && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
              role="presentation"
              onClick={closeRepaymentHistory}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="advance-repay-history-title"
                className="w-full max-w-md rounded-2xl border p-5 shadow-[var(--shadow)]"
                style={{ background: "var(--panel)", borderColor: "var(--line)" }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3
                      id="advance-repay-history-title"
                      className="text-lg font-semibold"
                      style={{ color: "var(--ink)" }}
                    >
                      {historyRow.person_name}
                    </h3>
                    <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
                      Advance {formatMoney(historyRow.amount)} · due{" "}
                      {formatMoney(
                        historyRow.status === "repaid" ? 0 : outstandingOf(historyRow),
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeRepaymentHistory}
                    className="rounded-lg border px-2.5 py-1 text-sm font-semibold"
                    style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                  >
                    Close
                  </button>
                </div>

                <div className="mt-4 overflow-hidden rounded-xl border" style={{ borderColor: "var(--line)" }}>
                  <table className="min-w-full text-left text-sm">
                    <thead style={{ background: "var(--bg-deep)", color: "var(--ink-muted)" }}>
                      <tr>
                        <th className="px-3 py-2 font-medium">Date</th>
                        <th className="px-3 py-2 font-medium">Via</th>
                        <th className="px-3 py-2 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyBusy ? (
                        <tr>
                          <td colSpan={3} className="px-3 py-6 text-center" style={{ color: "var(--ink-muted)" }}>
                            Loading…
                          </td>
                        </tr>
                      ) : historyError ? (
                        <tr>
                          <td colSpan={3} className="px-3 py-6 text-center" style={{ color: "var(--danger)" }}>
                            {historyError}
                          </td>
                        </tr>
                      ) : historyLines.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="px-3 py-6 text-center" style={{ color: "var(--ink-muted)" }}>
                            No repayments yet.
                          </td>
                        </tr>
                      ) : (
                        historyLines.map((line, i) => (
                          <tr key={`${line.date}-${i}`} className="border-t" style={{ borderColor: "var(--line)" }}>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {formatDisplayDate(line.date)}
                            </td>
                            <td className="px-3 py-2.5">{line.via}</td>
                            <td className="px-3 py-2.5 text-right tabular-nums font-semibold">
                              {formatMoney(line.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
