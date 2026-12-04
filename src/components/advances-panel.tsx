"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatDisplayDate, formatMoney } from "@/lib/dates";
import { IconArrowInward, IconArrowOutward } from "@/components/uk-square-icons";
import type { Advance, AdvanceRepayRequest, AdvanceStatus } from "@/lib/types";

export type AdvanceRepaymentLine = {
  date: string;
  amount: number;
  via: string;
  /** When set, Via is clickable and opens Cash Book on this day. */
  cashBook?: {
    date: string;
    search: string;
    filter?: "all" | "receipts" | "vouchers" | "advances";
  };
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
  /** Accounts actions need Boss approval — confirm before submit. */
  requireApproval?: boolean;
  busy?: boolean;
  pendingRepayRequests?: AdvanceRepayRequest[];
  onAdd: (input: { person_name: string; amount: number; entry_date: string }) => Promise<void>;
  onApprove: (id: string) => Promise<void>;
  onApproveRepayRequest?: (id: string) => Promise<void>;
  onRejectRepayRequest?: (id: string) => Promise<void>;
  /** Opens Cash Book Add receipt with this advance person preselected. */
  onRepay: (row: Advance, related?: Advance[]) => void;
  /** Opens Cash Book voucher (money out) to add more advance for this person. */
  onAddMore: (row: Advance) => void;
  onUndoRepay: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onFetchRepayments: (row: Advance, related: Advance[]) => Promise<AdvanceRepaymentLine[]>;
  /** Jump to Cash Book for a history line (date + search). */
  onOpenCashBook?: (opts: {
    date: string;
    search: string;
    filter?: "all" | "receipts" | "vouchers" | "advances";
  }) => void;
};

type PersonGroup = {
  key: string;
  person_name: string;
  entries: Advance[];
  entry_date: string;
  status: AdvanceStatus;
  amount: number;
  repaid_amount: number;
  due: number;
  actionRow: Advance;
  pendingRows: Advance[];
  approvedWithDue: Advance[];
  repaidRows: Advance[];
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

function isMoneyIn(via: string) {
  const v = via.trim().toLowerCase();
  return v === "receipt" || v === "repay";
}

/** One list row per person — multiple advances for the same name are combined. */
function mergeByPerson(rows: Advance[]): PersonGroup[] {
  const map = new Map<string, Advance[]>();
  for (const row of rows) {
    const key = row.person_name.trim().toLowerCase();
    if (!key) continue;
    const list = map.get(key) ?? [];
    list.push(row);
    map.set(key, list);
  }

  const groups: PersonGroup[] = [];
  for (const [key, entries] of map) {
    const sorted = [...entries].sort((a, b) =>
      `${a.entry_date}T${a.created_at}`.localeCompare(`${b.entry_date}T${b.created_at}`),
    );
    const pendingRows = sorted.filter((r) => r.status === "pending");
    const approvedWithDue = sorted.filter(
      (r) => r.status === "approved" && outstandingOf(r) > 0,
    );
    const repaidRows = sorted.filter((r) => r.status === "repaid");
    const amount = sorted.reduce((s, r) => s + Number(r.amount), 0);
    const repaid_amount = sorted.reduce((s, r) => s + Number(r.repaid_amount ?? 0), 0);
    const due = sorted.reduce((s, r) => s + (r.status === "repaid" ? 0 : outstandingOf(r)), 0);
    const status: AdvanceStatus =
      pendingRows.length > 0
        ? "pending"
        : approvedWithDue.length > 0 || due > 0
          ? "approved"
          : "repaid";
    const actionRow =
      approvedWithDue[0] ?? pendingRows[0] ?? repaidRows[repaidRows.length - 1] ?? sorted[0];
    groups.push({
      key,
      person_name: sorted[0].person_name.trim(),
      entries: sorted,
      entry_date: sorted[0].entry_date,
      status,
      amount,
      repaid_amount,
      due,
      actionRow,
      pendingRows,
      approvedWithDue,
      repaidRows,
    });
  }

  return groups.sort((a, b) => a.person_name.localeCompare(b.person_name));
}

export function AdvancesPanel({
  title,
  rows,
  blockedNames = [],
  knownNames = [],
  bookDate,
  canCreate,
  isBoss,
  requireApproval = false,
  busy = false,
  pendingRepayRequests = [],
  onAdd,
  onApprove,
  onApproveRepayRequest,
  onRejectRepayRequest,
  onRepay,
  onAddMore,
  onUndoRepay,
  onDelete,
  onFetchRepayments,
  onOpenCashBook,
}: Props) {
  const nameListId = `${title.replace(/\s+/g, "-").toLowerCase()}-names`;
  const [personName, setPersonName] = useState("");
  const [amount, setAmount] = useState("");
  const [entryDate, setEntryDate] = useState(bookDate);
  const [formOpen, setFormOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyGroup, setHistoryGroup] = useState<PersonGroup | null>(null);
  const [historyLines, setHistoryLines] = useState<AdvanceRepaymentLine[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const groups = useMemo(
    () => mergeByPerson(rows).filter((g) => g.due > 0),
    [rows],
  );

  const blockedKeys = useMemo(
    () => new Set(blockedNames.map((n) => n.trim().toLowerCase()).filter(Boolean)),
    [blockedNames],
  );
  const suggestionNames = useMemo(
    () => knownNames.filter((n) => !blockedKeys.has(n.trim().toLowerCase())),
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
    const dateValue = entryDate.trim() || bookDate;
    if (!dateValue) {
      setError("Date is required");
      return;
    }
    if (
      requireApproval &&
      !confirm(
        `Submit advance for ${name} (${formatMoney(n)}) for Boss approval? It will not leave cash until approved.`,
      )
    ) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onAdd({ person_name: name, amount: n, entry_date: dateValue });
      setPersonName("");
      setAmount("");
      setEntryDate(bookDate);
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

  async function openRepaymentHistory(group: PersonGroup) {
    setHistoryGroup(group);
    setHistoryLines([]);
    setHistoryError(null);
    setHistoryBusy(true);
    try {
      const lines = await onFetchRepayments(group.actionRow, group.entries);
      setHistoryLines(lines);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Could not load repayments");
    } finally {
      setHistoryBusy(false);
    }
  }

  function closeRepaymentHistory() {
    setHistoryGroup(null);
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
              setEntryDate(bookDate);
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
          className="app-card mb-5 grid gap-3 p-4 md:grid-cols-[1.2fr_0.7fr_0.7fr_auto]"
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
            Date
            <input
              required
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="app-input text-sm"
              style={{ borderColor: "var(--line)", color: "var(--ink)" }}
            />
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
                setEntryDate(bookDate);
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

      {pendingRepayRequests.length > 0 ? (
        <div
          className="app-card mb-4 overflow-hidden p-0"
          style={{ borderColor: "var(--warn)" }}
        >
          <div
            className="px-3 py-2 text-xs font-semibold uppercase tracking-wide"
            style={{ background: "var(--warn-soft)", color: "var(--warn)" }}
          >
            Repay awaiting Boss approval
          </div>
          <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
            {pendingRepayRequests.map((req) => (
              <li
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
              >
                <div>
                  <span className="font-semibold" style={{ color: "var(--ink)" }}>
                    {req.person_name}
                  </span>
                  <span className="mx-2" style={{ color: "var(--ink-muted)" }}>
                    ·
                  </span>
                  <span className="tabular-nums font-semibold">{formatMoney(req.amount)}</span>
                  <span className="ml-2 text-xs" style={{ color: "var(--ink-muted)" }}>
                    {formatDisplayDate(req.entry_date)}
                  </span>
                </div>
                {isBoss && onApproveRepayRequest ? (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={saving || busy}
                      className="rounded-md px-2 py-1 text-xs font-semibold text-white disabled:opacity-60"
                      style={{ background: "var(--accent)" }}
                      onClick={async () => {
                        if (
                          !confirm(
                            `Approve repay of ${formatMoney(req.amount)} for ${req.person_name}?`,
                          )
                        ) {
                          return;
                        }
                        setSaving(true);
                        setError(null);
                        try {
                          await onApproveRepayRequest(req.id);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Approve repay failed");
                        } finally {
                          setSaving(false);
                        }
                      }}
                    >
                      Approve repay
                    </button>
                    {onRejectRepayRequest ? (
                      <button
                        type="button"
                        disabled={saving || busy}
                        className="rounded-md border px-2 py-1 text-xs font-semibold disabled:opacity-60"
                        style={{ borderColor: "var(--line)", color: "var(--danger)" }}
                        onClick={async () => {
                          if (!confirm(`Reject repay request for ${req.person_name}?`)) return;
                          setSaving(true);
                          setError(null);
                          try {
                            await onRejectRepayRequest(req.id);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Reject failed");
                          } finally {
                            setSaving(false);
                          }
                        }}
                      >
                        Reject
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-xs font-semibold" style={{ color: "var(--warn)" }}>
                    Pending
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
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
            {groups.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center" style={{ color: "var(--ink-muted)" }}>
                  No {title.toLowerCase()} entries yet.
                </td>
              </tr>
            ) : null}
            {groups.map((group, index) => {
              const displayAmount = group.status === "repaid" ? 0 : group.due;
              return (
                <tr key={group.key} className="border-t" style={{ borderColor: "var(--line)" }}>
                  <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{index + 1}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {formatDisplayDate(group.entry_date)}
                    {group.entries.length > 1 ? (
                      <span className="ml-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                        ({group.entries.length})
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => void openRepaymentHistory(group)}
                      className="text-left font-medium underline-offset-2 hover:underline"
                      style={{ color: "var(--ink)" }}
                      title={`View history for ${group.person_name}`}
                    >
                      {group.person_name}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <span className="font-semibold tabular-nums">{formatMoney(displayAmount)}</span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <span
                      className="rounded-full px-2 py-0.5 text-xs font-semibold"
                      style={{
                        color: statusColor(group.status),
                        background: "var(--bg-deep)",
                      }}
                    >
                      {statusLabel(group.status)}
                    </span>
                  </td>
                  <td className="w-0 px-2 py-2.5 whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      {group.pendingRows.length > 0 && isBoss ? (
                        <button
                          type="button"
                          disabled={saving || busy}
                          onClick={async () => {
                            const n = group.pendingRows.length;
                            if (
                              !confirm(
                                n > 1
                                  ? `Approve ${n} advances for ${group.person_name}?`
                                  : `Approve advance for ${group.person_name}?`,
                              )
                            ) {
                              return;
                            }
                            setSaving(true);
                            setError(null);
                            try {
                              for (const row of group.pendingRows) {
                                await onApprove(row.id);
                              }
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
                      {group.status === "approved" || group.status === "pending" ? (
                        <button
                          type="button"
                          disabled={saving || busy || !canCreate}
                          onClick={() => onAddMore(group.actionRow)}
                          className="rounded-md border px-2 py-1 text-xs font-semibold disabled:opacity-60"
                          style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                          title={`Add more advance for ${group.person_name} via voucher (money out)`}
                        >
                          Add more
                        </button>
                      ) : null}
                      {group.approvedWithDue.length > 0 ? (
                        <button
                          type="button"
                          disabled={saving || busy}
                          onClick={() => onRepay(group.actionRow, group.entries)}
                          className="rounded-md border px-2 py-1 text-xs font-semibold disabled:opacity-60"
                          style={{ borderColor: "var(--line)", color: "var(--ink)" }}
                          title={`Add receipt to recover ${group.person_name}'s advance`}
                        >
                          Repay
                        </button>
                      ) : null}
                      {isBoss && group.status === "repaid" && group.repaidRows.length > 0 ? (
                        <button
                          type="button"
                          disabled={saving || busy}
                          onClick={async () => {
                            if (
                              !confirm(
                                `Undo repay for ${group.person_name}? Advance goes back to Approved and cash is marked out again.`,
                              )
                            ) {
                              return;
                            }
                            setSaving(true);
                            setError(null);
                            try {
                              for (const row of group.repaidRows) {
                                await onUndoRepay(row.id);
                              }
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
                      {isBoss || group.pendingRows.length > 0 ? (
                        <button
                          type="button"
                          disabled={saving || busy}
                          onClick={async () => {
                            const deletable = isBoss
                              ? group.entries
                              : group.pendingRows;
                            const n = deletable.length;
                            if (
                              !confirm(
                                n > 1
                                  ? `Delete ${n} advances for ${group.person_name}?`
                                  : `Delete advance for ${group.person_name}?`,
                              )
                            ) {
                              return;
                            }
                            setSaving(true);
                            setError(null);
                            try {
                              for (const row of deletable) {
                                await onDelete(row.id);
                              }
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
          Pending:{" "}
          <span className="font-semibold" style={{ color: "var(--ink)" }}>
            {formatMoney(totalPending)}
          </span>
        </p>
        <p>
          Approved / out:{" "}
          <span className="font-semibold" style={{ color: "var(--danger)" }}>
            {formatMoney(totalOut)}
          </span>
        </p>
      </div>

      {historyGroup && typeof document !== "undefined"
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
                      {historyGroup.person_name}
                    </h3>
                    <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
                      Advance {formatMoney(historyGroup.amount)} · due{" "}
                      {formatMoney(historyGroup.status === "repaid" ? 0 : historyGroup.due)}
                      {historyGroup.entries.length > 1
                        ? ` · ${historyGroup.entries.length} entries`
                        : ""}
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

                <div
                  className="mt-4 overflow-hidden rounded-xl border"
                  style={{ borderColor: "var(--line)" }}
                >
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
                          <td
                            colSpan={3}
                            className="px-3 py-6 text-center"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            Loading…
                          </td>
                        </tr>
                      ) : historyError ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-3 py-6 text-center"
                            style={{ color: "var(--danger)" }}
                          >
                            {historyError}
                          </td>
                        </tr>
                      ) : historyLines.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-3 py-6 text-center"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            No history yet.
                          </td>
                        </tr>
                      ) : (
                        historyLines.map((line, i) => {
                          const moneyIn = isMoneyIn(line.via);
                          return (
                          <tr
                            key={`${line.date}-${line.via}-${i}`}
                            className="border-t"
                            style={{ borderColor: "var(--line)" }}
                          >
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              {formatDisplayDate(line.date)}
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className="inline-flex shrink-0"
                                  title={moneyIn ? "Money in" : "Money out"}
                                >
                                  {moneyIn ? (
                                    <IconArrowInward size={18} />
                                  ) : (
                                    <IconArrowOutward size={18} />
                                  )}
                                </span>
                                {line.cashBook && onOpenCashBook ? (
                                  <button
                                    type="button"
                                    className="font-medium underline-offset-2 hover:underline"
                                    style={{
                                      color: moneyIn ? "var(--income)" : "var(--danger)",
                                    }}
                                    title={`Open Cash Book on ${formatDisplayDate(line.cashBook.date)}`}
                                    onClick={() => {
                                      const jump = line.cashBook;
                                      if (!jump) return;
                                      closeRepaymentHistory();
                                      onOpenCashBook(jump);
                                    }}
                                  >
                                    {line.via}
                                  </button>
                                ) : (
                                  <span
                                    style={{
                                      color: moneyIn ? "var(--income)" : "var(--danger)",
                                    }}
                                  >
                                    {line.via}
                                  </span>
                                )}
                              </span>
                            </td>
                            <td
                              className="px-3 py-2.5 text-right tabular-nums font-semibold"
                              style={{
                                color: moneyIn ? "var(--income)" : "var(--danger)",
                              }}
                            >
                              {formatMoney(line.amount)}
                            </td>
                          </tr>
                          );
                        })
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
