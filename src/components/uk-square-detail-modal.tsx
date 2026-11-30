"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UkSquarePaymentModal } from "@/components/uk-square-payment-modal";
import { createClient } from "@/lib/supabase/client";
import type { UkSquareBooking } from "@/lib/uk-square-data";
import { formatDisplayDate, todayBookDate } from "@/lib/dates";
import {
  AGREEMENT_LIFE_DAYS,
  UK_SQUARE_PAYMENT_CATEGORIES,
  categoryMeta,
  derivedBsp,
  dobToIsoDate,
  formatEntryDate,
  getAgreementCountdown,
  getAgreementWindow,
  isAgreementReady,
  isValidAgreementRegistrationDate,
  paymentApprovalChange,
  type UkSquareAgreementStatus,
  type UkSquarePaymentCategory,
  type UkSquarePaymentEntry,
} from "@/lib/uk-square-payments";

type Props = {
  booking: UkSquareBooking & { dbId?: string };
  canAdd?: boolean;
  canDelete?: boolean;
  isBoss?: boolean;
  agreementStatus?: UkSquareAgreementStatus | null;
  agreementRegisteredOn?: string | null;
  /** Planned agreement date — shown until registration is done. */
  agreementDate?: string | null;
  kathaReceived?: boolean;
  /** Date Katha was received (yyyy-mm-dd). */
  kathaReceivedOn?: string | null;
  onClose: () => void;
  /** Called after payment totals change so the list can refresh. */
  onPaymentsChanged?: () => void | Promise<void>;
  onApproveBooking?: () => void | Promise<void>;
  /** Accounts or Boss: mark Agreement done. */
  onApproveAgreement?: () => void | Promise<void>;
  /** Boss only: approve final Reg stage with registration date. */
  onSetRegistration?: (registeredOn: string) => void | Promise<void>;
  onSetAgreementNotDone?: () => void | Promise<void>;
  onCancelForReplacement?: () => void | Promise<void>;
  /** Boss: mark Katha received (pass received-on date) or clear it. */
  onSetKathaReceived?: (
    received: boolean,
    kathaDate?: string,
  ) => void | Promise<void>;
};

type DbPay = {
  id: string;
  booking_sl_no: number;
  site_no: string;
  category: UkSquarePaymentCategory;
  entry_sl_no: number;
  entry_date: string;
  amount: number;
  note: string;
  status: "pending" | "approved" | null;
  created_by: string | null;
};

function formatInr(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

function seedAmount(
  booking: Pick<UkSquareBooking, "toAsBooking" | "others" | "mrDKantha" | "dKantha" | "bsp">,
  key: UkSquarePaymentCategory,
): number | null {
  if (key === "as_booking") return booking.toAsBooking;
  if (key === "total_cash") return booking.others;
  if (key === "d_kantha") return booking.mrDKantha;
  if (key === "d_kantha_cash") return booking.dKantha;
  if (key === "bsp") return booking.bsp;
  // Reg cash / Reg W have no sheet seed column.
  return null;
}

function dbToEntry(row: DbPay): UkSquarePaymentEntry {
  return {
    id: row.id,
    bookingSlNo: row.booking_sl_no,
    siteNo: row.site_no ?? "",
    category: row.category,
    entrySlNo: row.entry_sl_no,
    entryDate: row.entry_date,
    amount: Number(row.amount),
    note: row.note ?? "",
    status: row.status === "pending" ? "pending" : "approved",
    createdBy: row.created_by ?? null,
  };
}

export function UkSquareDetailModal({
  booking,
  canAdd = false,
  canDelete = false,
  isBoss = false,
  agreementStatus = null,
  agreementRegisteredOn = null,
  agreementDate = null,
  kathaReceived = false,
  kathaReceivedOn = null,
  onClose,
  onPaymentsChanged,
  onApproveBooking,
  onApproveAgreement,
  onSetRegistration,
  onSetAgreementNotDone,
  onCancelForReplacement,
  onSetKathaReceived,
}: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [entries, setEntries] = useState<UkSquarePaymentEntry[]>([]);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [registeredOn, setRegisteredOn] = useState(
    () => agreementRegisteredOn || todayBookDate(),
  );
  const [kathaOn, setKathaOn] = useState(
    () => kathaReceivedOn || todayBookDate(),
  );
  const [activeCategory, setActiveCategory] =
    useState<UkSquarePaymentCategory | null>(null);
  /** Boss: expand Agreement row → enter/confirm date → Agreement done. */
  const [agreeDateOpen, setAgreeDateOpen] = useState(false);
  /** Boss: expand Katha row → enter received-on date. */
  const [kathaDateOpen, setKathaDateOpen] = useState(false);
  /** Accounts or Boss: expand Reg row → enter registration date. */
  const [regDateOpen, setRegDateOpen] = useState(false);
  const [kathaHoldProgress, setKathaHoldProgress] = useState(0);
  /** Which status stage is shown — only one at a time. */
  const [statusStage, setStatusStage] = useState<
    "agreement" | "katha" | "reg" | null
  >(null);
  const kathaHoldStartRef = useRef<number | null>(null);
  const kathaHoldFrameRef = useRef<number | null>(null);
  const kathaHoldDoneRef = useRef(false);
  const KATHA_HOLD_MS = 3000;
  /** Avoid double-inserting seed when React Strict Mode remounts. */
  const seedingRef = useRef<string | null>(null);
  /** Freeze original site amounts so opening one head doesn't blank the others. */
  const seedSnapshot = useMemo(
    () => ({
      toAsBooking: booking.toAsBooking,
      others: booking.others,
      mrDKantha: booking.mrDKantha,
      dKantha: booking.dKantha,
      bsp: booking.bsp,
    }),
    // Capture once per site open — not on every payment refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [booking.slNo, booking.siteNo],
  );

  const loadEntries = useCallback(async () => {
    const { data, error } = await supabase
      .from("uk_square_payment_entries")
      .select(
        "id, booking_sl_no, site_no, category, entry_sl_no, entry_date, amount, note, status, created_by",
      )
      .eq("booking_sl_no", booking.slNo)
      .order("entry_sl_no", { ascending: true });
    if (error) {
      setLoadError(error.message);
      setEntries([]);
      return;
    }
    setLoadError(null);
    setEntries(((data ?? []) as DbPay[]).map(dbToEntry));
  }, [booking.slNo, supabase]);

  const loadProfileNames = useCallback(async () => {
    const { data } = await supabase.from("profiles").select("id, full_name");
    const map: Record<string, string> = {};
    for (const row of data ?? []) {
      map[row.id] = row.full_name?.trim() || "User";
    }
    setProfileNames(map);
  }, [supabase]);

  function nameFor(userId: string | null | undefined) {
    if (!userId) return null;
    return profileNames[userId]?.trim() || "User";
  }

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  useEffect(() => {
    void loadProfileNames();
  }, [loadProfileNames]);

  const emptyHeads = (): Record<UkSquarePaymentCategory, number> => ({
    as_booking: 0,
    total_cash: 0,
    d_kantha: 0,
    d_kantha_cash: 0,
    bsp: 0,
    reg_cash: 0,
    reg_w: 0,
    reg_amount: 0,
  });

  const sums = useMemo(() => {
    const out = emptyHeads();
    const allOut = emptyHeads();
    const counts = emptyHeads();
    const approvedCounts = emptyHeads();
    const pendingCounts = emptyHeads();
    for (const e of entries) {
      counts[e.category] += 1;
      allOut[e.category] += e.amount;
      if (e.status === "pending") {
        pendingCounts[e.category] += 1;
        continue;
      }
      out[e.category] += e.amount;
      approvedCounts[e.category] += 1;
    }
    return { out, allOut, counts, approvedCounts, pendingCounts };
  }, [entries]);

  function headAmount(key: UkSquarePaymentCategory): number | null {
    if (sums.counts[key] > 0) return sums.allOut[key] || null;
    return seedAmount(seedSnapshot, key) ?? seedAmount(booking, key);
  }

  function displayAmount(key: UkSquarePaymentCategory): number | null {
    if (key === "bsp") {
      return derivedBsp(headAmount("total_cash"), headAmount("d_kantha_cash"));
    }
    return headAmount(key);
  }

  const cash = displayAmount("total_cash");
  const kanthaCash = displayAmount("d_kantha_cash");
  const kanthaW = displayAmount("d_kantha");
  // To AS Booking + Total Cash + Mr. D Kantha (W).
  const totalReceived =
    ((displayAmount("as_booking") ?? 0) +
      (displayAmount("total_cash") ?? 0) +
      (displayAmount("d_kantha") ?? 0)) ||
    null;
  const agreementAmountsReady = isAgreementReady(cash, kanthaW, kanthaCash);
  const agreementApproved = agreementStatus === "approved";
  const agreementNotDone = agreementStatus === "not_done" || !agreementStatus;
  const agreementCancelled = agreementStatus === "cancelled";
  const agreementPending = agreementStatus === "pending";
  const regRecorded = Boolean(agreementRegisteredOn);
  const regDone = regRecorded && kathaReceived;
  const canSetReg =
    Boolean(isBoss && onSetRegistration) &&
    agreementApproved &&
    kathaReceived &&
    !agreementCancelled &&
    !regRecorded;
  const countdownStart =
    agreementDate || dobToIsoDate(booking.dob || "") || "";
  /** 45-day window from Agreement done → stops when Reg is done. */
  const agreementCountdown = useMemo(() => {
    if (!agreementApproved || agreementCancelled || regDone) return null;
    return getAgreementCountdown(agreementDate, booking.dob || "");
  }, [
    agreementApproved,
    agreementCancelled,
    regDone,
    agreementDate,
    booking.dob,
  ]);
  const agreementWindow = useMemo(() => {
    if (agreementCountdown) {
      return {
        bookingIso: agreementCountdown.startIso,
        deadlineIso: agreementCountdown.deadlineIso,
        daysLeft: agreementCountdown.daysLeft,
        overdue: agreementCountdown.overdue,
      };
    }
    return getAgreementWindow(booking.dob || "");
  }, [agreementCountdown, booking.dob]);
  const registrationValid = isValidAgreementRegistrationDate(
    countdownStart || booking.dob || "",
    registeredOn,
  );
  const currentStatusStage: "agreement" | "katha" | "reg" = agreementCancelled
    ? "agreement"
    : !agreementApproved
      ? "agreement"
      : !kathaReceived
        ? "katha"
        : "reg";
  const shownStatusStage = statusStage ?? currentStatusStage;

  useEffect(() => {
    setStatusStage(null);
  }, [booking.slNo, agreementApproved, kathaReceived, regRecorded]);

  useEffect(() => {
    if (agreementRegisteredOn) setRegisteredOn(agreementRegisteredOn);
  }, [agreementRegisteredOn]);

  useEffect(() => {
    if (kathaReceivedOn) setKathaOn(kathaReceivedOn);
  }, [kathaReceivedOn]);

  async function confirmAndSetKathaReceived() {
    if (!onSetKathaReceived) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(kathaOn.trim())) {
      window.alert("Enter the Katha received date.");
      return;
    }
    const bookingIso = dobToIsoDate(booking.dob || "");
    if (bookingIso && kathaOn < bookingIso) {
      window.alert("Katha date cannot be before the booking date.");
      return;
    }
    if (
      !window.confirm(
        `Mark Katha received for Site ${booking.siteNo || booking.slNo} on ${formatDisplayDate(kathaOn)}?`,
      )
    ) {
      return;
    }
    await onSetKathaReceived(true, kathaOn);
    setKathaDateOpen(false);
  }

  async function confirmAndSetRegistration() {
    if (!onSetRegistration) return;
    if (!agreementApproved || !kathaReceived) {
      window.alert("Mark Agreement done, then Katha received, before Reg.");
      return;
    }
    if (!registrationValid) {
      window.alert(
        `Registration date must be within ${AGREEMENT_LIFE_DAYS} days of Agreement done` +
          (agreementWindow
            ? ` (${formatDisplayDate(agreementWindow.bookingIso)} → ${formatDisplayDate(agreementWindow.deadlineIso)}).`
            : "."),
      );
      return;
    }
    if (
      !window.confirm(
        `Mark Reg done for Site ${booking.siteNo || booking.slNo} on ${formatDisplayDate(registeredOn)}?`,
      )
    ) {
      return;
    }
    await onSetRegistration(registeredOn);
    setRegDateOpen(false);
  }

  async function confirmAndApproveAgreement() {
    if (!onApproveAgreement) return;
    if (!agreementAmountsReady) {
      window.alert(
        "Mark Agreement done only when Mr. D Kantha (W) + D KANTHA Cash = ₹5,00,000.",
      );
      return;
    }
    if (
      !window.confirm(
        `Mark Agreement done for Site ${booking.siteNo || booking.slNo}?` +
          (agreementDate
            ? `\n\nPlanned agreement date: ${formatDisplayDate(agreementDate)}.`
            : ""),
      )
    ) {
      return;
    }
    await onApproveAgreement();
    setAgreeDateOpen(false);
  }

  function clearKathaHold() {
    if (kathaHoldFrameRef.current !== null) {
      cancelAnimationFrame(kathaHoldFrameRef.current);
      kathaHoldFrameRef.current = null;
    }
    kathaHoldStartRef.current = null;
    setKathaHoldProgress(0);
  }

  function tickKathaHold(now: number) {
    const start = kathaHoldStartRef.current;
    if (start === null) return;
    const elapsed = now - start;
    setKathaHoldProgress(Math.min(1, elapsed / KATHA_HOLD_MS));
    if (elapsed >= KATHA_HOLD_MS) {
      if (!kathaHoldDoneRef.current) {
        kathaHoldDoneRef.current = true;
        clearKathaHold();
        void onSetKathaReceived?.(false);
      }
      return;
    }
    kathaHoldFrameRef.current = requestAnimationFrame(tickKathaHold);
  }

  function startKathaHold(e: React.PointerEvent) {
    if (!isBoss || !kathaReceived || busy || !onSetKathaReceived) return;
    e.preventDefault();
    kathaHoldDoneRef.current = false;
    kathaHoldStartRef.current = performance.now();
    setKathaHoldProgress(0);
    kathaHoldFrameRef.current = requestAnimationFrame(tickKathaHold);
  }

  function endKathaHold() {
    if (kathaHoldDoneRef.current) return;
    if (kathaHoldStartRef.current === null) return;
    clearKathaHold();
  }

  useEffect(() => {
    return () => clearKathaHold();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- unmount cleanup only
  }, []);

  const activeEntries = useMemo(
    () =>
      activeCategory
        ? entries
            .filter((e) => e.category === activeCategory)
            .sort((a, b) => a.entrySlNo - b.entrySlNo)
        : [],
    [activeCategory, entries],
  );

  const categoryOrder = useMemo(() => {
    const map = new Map(
      UK_SQUARE_PAYMENT_CATEGORIES.map((c, i) => [c.key, i] as const),
    );
    return map;
  }, []);

  /** Full ledger of every dated payment line on this site. */
  const entryLogs = useMemo(() => {
    return [...entries].sort((a, b) => {
      const d = a.entryDate.localeCompare(b.entryDate);
      if (d !== 0) return d;
      const ca = categoryOrder.get(a.category) ?? 99;
      const cb = categoryOrder.get(b.category) ?? 99;
      if (ca !== cb) return ca - cb;
      return a.entrySlNo - b.entrySlNo;
    });
  }, [entries, categoryOrder]);

  async function syncBookingTotals() {
    await supabase.rpc("sync_uk_square_booking_totals", {
      p_booking_sl_no: booking.slNo,
    });
  }

  /** Persist booking seed as Sl 1 · DOB when no dated lines exist yet. */
  useEffect(() => {
    if (!activeCategory || !canAdd) return;
    if (busy) return;
    const key = `${booking.slNo}:${activeCategory}`;
    if (seedingRef.current === key) return;
    const catEntries = entries.filter((e) => e.category === activeCategory);
    if (catEntries.length > 0) {
      seedingRef.current = key;
      return;
    }
    const seed =
      seedAmount(seedSnapshot, activeCategory) ??
      seedAmount(booking, activeCategory);
    if (seed == null || seed <= 0) return;

    const iso =
      dobToIsoDate(booking.dob) || new Date().toISOString().slice(0, 10);
    seedingRef.current = key;
    let cancelled = false;

    void (async () => {
      setBusy(true);
      try {
        const { error } = await supabase.rpc("ensure_uk_square_seed_payment", {
          p_booking_sl_no: booking.slNo,
          p_site_no: booking.siteNo,
          p_category: activeCategory,
          p_entry_date: iso,
          p_amount: seed,
        });
        if (error) throw new Error(error.message);
        if (cancelled) return;
        await loadEntries();
        await onPaymentsChanged?.();
      } catch {
        seedingRef.current = null;
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Seed once per open category when that head still has no dated rows.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional open-once seed
  }, [activeCategory, canAdd, entries, booking.slNo]);

  useEffect(() => {
    if (!activeCategory) seedingRef.current = null;
  }, [activeCategory]);

  async function handleAdd(input: {
    entryDate: string;
    amount: number;
    remarks: string;
  }) {
    if (!canAdd || !activeCategory) {
      throw new Error("You do not have permission to add payment entries.");
    }
    setBusy(true);
    try {
      const maxSl = activeEntries.reduce((m, e) => Math.max(m, e.entrySlNo), 0);
      const nextSl = maxSl + 1;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      // Accounts posts as pending; Boss posts as approved.
      const status = isBoss ? "approved" : "pending";
      const { error } = await supabase.from("uk_square_payment_entries").insert({
        booking_sl_no: booking.slNo,
        site_no: booking.siteNo,
        category: activeCategory,
        entry_sl_no: nextSl,
        entry_date: input.entryDate,
        amount: input.amount,
        note: input.remarks,
        status,
        created_by: user?.id ?? null,
      });
      if (error) throw new Error(error.message);
      await syncBookingTotals();
      await loadEntries();
      await onPaymentsChanged?.();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(entry: UkSquarePaymentEntry) {
    if (!canDelete || busy) return;
    if (
      !window.confirm(
        `Delete Sl ${entry.entrySlNo} · ${formatInr(entry.amount)}?`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase
        .from("uk_square_payment_entries")
        .delete()
        .eq("id", entry.id);
      if (error) throw new Error(error.message);
      await syncBookingTotals();
      await loadEntries();
      await onPaymentsChanged?.();
    } finally {
      setBusy(false);
    }
  }

  async function handleApprovePayment(entry: UkSquarePaymentEntry) {
    if (!isBoss || busy || entry.status !== "pending") return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("approve_uk_square_payment_entry", {
        p_id: entry.id,
      });
      if (error) throw new Error(error.message);
      await loadEntries();
      await onPaymentsChanged?.();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not approve payment.");
    } finally {
      setBusy(false);
    }
  }

  const bookingPending = booking.status === "pending";

  return (
    <section className="space-y-5" style={{ fontFamily: "var(--font-body)" }}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            className="mb-2 text-sm font-semibold"
            style={{ color: "var(--accent)" }}
          >
            ← Back to UK Square
          </button>
          <p
            className="text-base font-semibold uppercase tracking-[0.14em]"
            style={{ color: "var(--accent)" }}
          >
            Site {booking.siteNo || "—"}
          </p>
          <h2
            id="uk-square-detail-title"
            className="mt-1 text-3xl font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-display)", color: "var(--ink)" }}
          >
            {booking.clientName}
          </h2>
          <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
            Sl {booking.slNo}
            {booking.dob ? ` · DOB ${booking.dob}` : ""}
            {booking.facing ? ` · ${booking.facing}` : ""}
            {booking.realtors ? ` · ${booking.realtors}` : ""}
          </p>
          {bookingPending ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span
                className="rounded-full px-2.5 py-1 text-xs font-semibold"
                style={{ color: "var(--warn)", background: "var(--bg-deep)" }}
              >
                Pending Boss approval
              </span>
              {isBoss && onApproveBooking ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onApproveBooking()}
                  className="rounded-md px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                  style={{ background: "var(--accent)" }}
                >
                  Approve booking
                </button>
              ) : null}
            </div>
          ) : null}
          {booking.remarks?.trim() ? (
            <p className="mt-2 text-sm whitespace-pre-wrap" style={{ color: "var(--ink)" }}>
              <span style={{ color: "var(--ink-muted)" }}>Remarks · </span>
              {booking.remarks.trim()}
            </p>
          ) : null}
          <p className="mt-2 text-sm" style={{ color: "var(--ink-muted)" }}>
            Site details stay fixed. Click an amount to view dated cash / bank entries.
            {canAdd
              ? isBoss
                ? " You can add or delete payment lines."
                : " You can add payment lines (Boss approves)."
              : " Viewing only."}
          </p>
          {loadError ? (
            <p className="mt-1 text-sm" style={{ color: "var(--danger)" }}>
              Could not load payment entries: {loadError}
            </p>
          ) : null}
        </div>
        <div className="w-full max-w-[17.5rem] shrink-0">
          {(() => {
            const windowDays = agreementCountdown
              ? agreementCountdown.overdue
                ? 0
                : Math.max(0, agreementCountdown.daysLeft)
              : null;
            const canUpdateAgreement =
              Boolean(
                onApproveAgreement &&
                  (canAdd || isBoss) &&
                  !agreementApproved &&
                  !agreementCancelled &&
                  agreementAmountsReady,
              );
            const canUpdateKatha =
              Boolean(isBoss && onSetKathaReceived && agreementApproved && !kathaReceived);
            const canUndoKatha =
              Boolean(
                isBoss &&
                  onSetKathaReceived &&
                  kathaReceived &&
                  !regRecorded,
              );

            const statusTone = (done: boolean, warn = false, danger = false) =>
              danger
                ? { color: "var(--danger)", bg: "var(--danger-soft)" }
                : done
                  ? { color: "var(--accent)", bg: "var(--accent-soft)" }
                  : warn
                    ? { color: "var(--warn)", bg: "var(--warn-soft)" }
                    : { color: "var(--ink-muted)", bg: "var(--bg-deep)" };

            const regTone = statusTone(regDone, false, agreementCancelled);
            const agreeTone = statusTone(
              agreementApproved,
              agreementPending,
              agreementCancelled,
            );
            const kathaTone = statusTone(kathaReceived);

            const regLabel = agreementCancelled
              ? "Cancelled"
              : regDone
                ? "Done"
                : "Not done";
            const agreeLabel = agreementCancelled
              ? "Cancelled"
              : agreementApproved
                ? "Done"
                : agreementPending
                  ? "Awaiting Boss"
                  : "Not done";
            const kathaLabel = kathaReceived ? "Received" : "Not received";
            const countdownPct = agreementCountdown
              ? Math.round(
                  (agreementCountdown.overdue ? 1 : agreementCountdown.progress) * 100,
                )
              : 0;

            function goNextStage() {
              if (shownStatusStage === "agreement" && agreementApproved) {
                setStatusStage("katha");
                setAgreeDateOpen(false);
                setKathaDateOpen(false);
                return;
              }
              if (shownStatusStage === "katha" && kathaReceived) {
                setStatusStage("reg");
                setKathaDateOpen(false);
                return;
              }
              if (shownStatusStage === "reg" && regDone) {
                setStatusStage("agreement");
              }
            }

            return (
              <div
                className="overflow-hidden rounded-xl border"
                style={{ borderColor: "var(--line)", background: "var(--panel)" }}
              >
                <div
                  className="space-y-2 px-3 py-2"
                  style={{ borderBottom: "1px solid var(--line)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold" style={{ color: "var(--ink-muted)" }}>
                      Status
                    </p>
                    <div className="flex items-center gap-2">
                      {shownStatusStage === "reg" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRegDateOpen(false);
                            setStatusStage("katha");
                          }}
                          className="text-[11px] font-semibold"
                          style={{ color: "var(--accent)" }}
                          title="Back to Katha (step 2)"
                        >
                          ← Katha
                        </button>
                      ) : null}
                      <p className="text-[11px] tabular-nums" style={{ color: "var(--ink-muted)" }}>
                        Step{" "}
                        {shownStatusStage === "agreement"
                          ? "1"
                          : shownStatusStage === "katha"
                            ? "2"
                            : "3"}
                        /3
                      </p>
                    </div>
                  </div>
                  {agreementCountdown ? (
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className="text-[10px] font-medium"
                          style={{
                            color: agreementCountdown.overdue
                              ? "var(--danger)"
                              : "var(--ink-muted)",
                          }}
                          title={`From ${formatDisplayDate(agreementCountdown.startIso)} to ${formatDisplayDate(agreementCountdown.deadlineIso)}`}
                        >
                          Reg window · until {formatDisplayDate(agreementCountdown.deadlineIso)}
                        </p>
                        <p
                          className="text-[11px] font-semibold tabular-nums"
                          style={{
                            color: agreementCountdown.overdue
                              ? "var(--danger)"
                              : "var(--ink-muted)",
                          }}
                        >
                          {windowDays}/{AGREEMENT_LIFE_DAYS} days left
                        </p>
                      </div>
                      <span
                        className="mt-1.5 block h-1.5 overflow-hidden rounded-full"
                        style={{ background: "var(--bg-deep)" }}
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={countdownPct}
                        aria-label="Registration countdown from Agreement done"
                      >
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${countdownPct}%`,
                            background: agreementCountdown.overdue
                              ? "var(--danger)"
                              : "var(--accent)",
                          }}
                        />
                      </span>
                    </div>
                  ) : null}
                </div>

                <ul className="m-0 list-none p-0">
                  {shownStatusStage === "agreement" ? (
                  <li>
                    {canUpdateAgreement ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-expanded={agreeDateOpen}
                        onClick={() => {
                          setRegDateOpen(false);
                          setAgreeDateOpen((o) => !o);
                        }}
                        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-[var(--accent-soft)] disabled:opacity-60"
                        title="Click to update agreement"
                      >
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                          style={{ background: agreeTone.bg, color: agreeTone.color }}
                          aria-hidden
                        >
                          {agreementApproved ? "✓" : "1"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
                              Agreement
                            </span>
                            {windowDays != null && !agreementApproved && !agreementCancelled ? (
                              <span
                                className="shrink-0 text-[11px] font-semibold tabular-nums"
                                style={{
                                  color: agreementCountdown?.overdue
                                    ? "var(--danger)"
                                    : "var(--ink-muted)",
                                }}
                                title={
                                  agreementCountdown
                                    ? `From ${formatDisplayDate(agreementCountdown.startIso)} to ${formatDisplayDate(agreementCountdown.deadlineIso)}`
                                    : undefined
                                }
                              >
                                {windowDays}/{AGREEMENT_LIFE_DAYS} days left
                              </span>
                            ) : null}
                          </span>
                          {!agreementApproved && !agreementCancelled ? (
                            <span className="mt-1.5 block">
                              <span
                                className="block h-1.5 overflow-hidden rounded-full"
                                style={{ background: "var(--bg-deep)" }}
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={countdownPct}
                                aria-label="Agreement countdown"
                              >
                                <span
                                  className="block h-full rounded-full"
                                  style={{
                                    width: `${countdownPct}%`,
                                    background: agreementCountdown?.overdue
                                      ? "var(--danger)"
                                      : "var(--accent)",
                                  }}
                                />
                              </span>
                              <span className="mt-1 block text-[11px]" style={{ color: "var(--ink-muted)" }}>
                                {agreementDate
                                  ? `Agreement ${formatDisplayDate(agreementDate)}`
                                  : "Not done"}
                              </span>
                            </span>
                          ) : (
                            <span
                              className="mt-0.5 block text-sm font-semibold leading-tight"
                              style={{ color: agreeTone.color }}
                            >
                              {agreeLabel}
                            </span>
                          )}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-[var(--accent-soft)]"
                        onClick={() => {
                          if (agreementApproved) goNextStage();
                        }}
                        title={
                          agreementApproved
                            ? "Agreement done — click for Katha"
                            : agreementAmountsReady
                              ? "Agreement"
                              : "Needs Mr. D Kantha (W) + D KANTHA Cash = ₹5,00,000"
                        }
                      >
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                          style={{ background: agreeTone.bg, color: agreeTone.color }}
                          aria-hidden
                        >
                          {agreementApproved ? "✓" : "1"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
                              Agreement
                            </span>
                            {windowDays != null && !agreementApproved && !agreementCancelled ? (
                              <span
                                className="shrink-0 text-[11px] font-semibold tabular-nums"
                                style={{
                                  color: agreementCountdown?.overdue
                                    ? "var(--danger)"
                                    : "var(--ink-muted)",
                                }}
                              >
                                {windowDays}/{AGREEMENT_LIFE_DAYS} days left
                              </span>
                            ) : null}
                          </span>
                          {!agreementApproved && !agreementCancelled ? (
                            <span className="mt-1.5 block">
                              <span
                                className="block h-1.5 overflow-hidden rounded-full"
                                style={{ background: "var(--bg-deep)" }}
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={countdownPct}
                              >
                                <span
                                  className="block h-full rounded-full"
                                  style={{
                                    width: `${countdownPct}%`,
                                    background: agreementCountdown?.overdue
                                      ? "var(--danger)"
                                      : "var(--accent)",
                                  }}
                                />
                              </span>
                              <span className="mt-1 block text-[11px]" style={{ color: "var(--ink-muted)" }}>
                                {agreementDate
                                  ? `Agreement ${formatDisplayDate(agreementDate)}`
                                  : agreementAmountsReady
                                    ? "Not done"
                                    : "Needs ₹5L Kantha (W+Cash)"}
                              </span>
                            </span>
                          ) : (
                            <span
                              className="mt-0.5 block text-sm font-semibold leading-tight"
                              style={{ color: agreeTone.color }}
                            >
                              {agreeLabel}
                              {agreementApproved ? " · tap for Katha" : ""}
                            </span>
                          )}
                        </span>
                      </button>
                    )}
                    {agreeDateOpen && canUpdateAgreement ? (
                      <div className="space-y-2 pt-1 pr-3 pb-2.5 pl-10">
                        {agreementDate ? (
                          <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                            Planned {formatDisplayDate(agreementDate)}
                          </p>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy || !onApproveAgreement}
                          onClick={() => void confirmAndApproveAgreement()}
                          className="w-full rounded-md px-2 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60"
                          style={{ background: "var(--accent)" }}
                        >
                          Save as Agreement done
                        </button>
                      </div>
                    ) : null}
                  </li>
                  ) : null}

                  {shownStatusStage === "katha" ? (
                  <li>
                    {canUpdateKatha ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-expanded={kathaDateOpen}
                        onClick={() => {
                          setAgreeDateOpen(false);
                          setRegDateOpen(false);
                          setKathaDateOpen((o) => !o);
                        }}
                        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-[var(--accent-soft)] disabled:opacity-60"
                        title="Click to mark Katha received"
                      >
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                          style={{ background: kathaTone.bg, color: kathaTone.color }}
                          aria-hidden
                        >
                          2
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
                            Katha
                          </span>
                          <span
                            className="block text-sm font-semibold leading-tight"
                            style={{ color: kathaTone.color }}
                          >
                            {kathaLabel}
                          </span>
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2.5 px-3 py-2.5">
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          onClick={() => {
                            if (kathaReceived) goNextStage();
                            else setStatusStage("agreement");
                          }}
                          title={
                            kathaReceived
                              ? "Katha received — click for Reg"
                              : "Back to Agreement"
                          }
                        >
                          <span
                            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{ background: kathaTone.bg, color: kathaTone.color }}
                            aria-hidden
                          >
                            {kathaReceived ? "✓" : "2"}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[10px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
                              Katha
                            </span>
                            <span
                              className="block text-sm font-semibold leading-tight"
                              style={{ color: kathaTone.color }}
                            >
                              {kathaLabel}
                              {kathaReceived ? " · tap for Reg" : ""}
                            </span>
                            {kathaReceived && kathaReceivedOn ? (
                              <span
                                className="mt-0.5 block text-[11px] tabular-nums"
                                style={{ color: "var(--ink-muted)" }}
                              >
                                {formatDisplayDate(kathaReceivedOn)}
                              </span>
                            ) : null}
                          </span>
                        </button>
                        {canUndoKatha ? (
                          <button
                            type="button"
                            disabled={busy}
                            onPointerDown={startKathaHold}
                            onPointerUp={endKathaHold}
                            onPointerLeave={endKathaHold}
                            onPointerCancel={endKathaHold}
                            className="relative shrink-0 overflow-hidden rounded-md border px-2 py-1 text-[11px] font-semibold select-none disabled:opacity-60"
                            style={{
                              borderColor: "var(--line)",
                              background: "#fff",
                              color: "var(--ink-muted)",
                            }}
                            title="Hold 3 seconds to mark not received"
                          >
                            {kathaHoldProgress > 0 ? (
                              <span
                                className="pointer-events-none absolute inset-y-0 left-0 opacity-35"
                                style={{
                                  width: `${Math.round(kathaHoldProgress * 100)}%`,
                                  background: "var(--warn)",
                                }}
                                aria-hidden
                              />
                            ) : null}
                            <span className="relative">
                              {kathaHoldProgress > 0 ? "…" : "Hold"}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    )}
                    {kathaDateOpen && canUpdateKatha ? (
                      <div className="space-y-2 pt-1 pr-3 pb-2.5 pl-10">
                        <label
                          className="block text-[10px] font-semibold"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          Katha received on
                          <input
                            type="date"
                            value={kathaOn}
                            min={agreementWindow?.bookingIso}
                            onChange={(e) => setKathaOn(e.target.value)}
                            disabled={busy}
                            className="mt-1 block w-full rounded-md border px-2 py-1.5 text-sm"
                            style={{
                              borderColor: "var(--line)",
                              color: "var(--ink)",
                              background: "var(--bg-deep)",
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          disabled={
                            busy ||
                            !onSetKathaReceived ||
                            !/^\d{4}-\d{2}-\d{2}$/.test(kathaOn.trim())
                          }
                          onClick={() => void confirmAndSetKathaReceived()}
                          className="w-full rounded-md px-2 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60"
                          style={{ background: "var(--accent)" }}
                        >
                          Save as Katha received
                        </button>
                      </div>
                    ) : null}
                  </li>
                  ) : null}

                  {shownStatusStage === "reg" ? (
                  <li>
                    {canSetReg ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-expanded={regDateOpen}
                        onClick={() => {
                          setAgreeDateOpen(false);
                          setRegDateOpen((o) => !o);
                        }}
                        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-[var(--accent-soft)] disabled:opacity-60"
                        title="Click to update registration"
                      >
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                          style={{ background: regTone.bg, color: regTone.color }}
                          aria-hidden
                        >
                          {regDone ? "✓" : "3"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
                            Reg
                          </span>
                          <span
                            className="block text-sm font-semibold leading-tight"
                            style={{ color: regTone.color }}
                          >
                            {regLabel}
                          </span>
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-[var(--accent-soft)]"
                        onClick={() => setStatusStage("katha")}
                        title="Back to Katha"
                      >
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                          style={{ background: regTone.bg, color: regTone.color }}
                          aria-hidden
                        >
                          {regDone ? "✓" : "3"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
                            Reg
                          </span>
                          <span
                            className="block text-sm font-semibold leading-tight"
                            style={{ color: regTone.color }}
                          >
                            {regLabel}
                          </span>
                          {regDone && agreementRegisteredOn ? (
                            <span className="mt-0.5 block text-[11px] tabular-nums" style={{ color: "var(--ink-muted)" }}>
                              {formatDisplayDate(agreementRegisteredOn)}
                            </span>
                          ) : !regDone && !agreementCancelled && agreementApproved && kathaReceived && !isBoss ? (
                            <span className="mt-0.5 block text-[11px]" style={{ color: "var(--ink-muted)" }}>
                              Awaits Boss approval
                            </span>
                          ) : !regDone && !agreementCancelled && (!agreementApproved || !kathaReceived) ? (
                            <span className="mt-0.5 block text-[11px]" style={{ color: "var(--ink-muted)" }}>
                              After Katha
                            </span>
                          ) : null}
                        </span>
                      </button>
                    )}
                    {regDateOpen && canSetReg ? (
                      <div className="space-y-2 pt-1 pr-3 pb-2.5 pl-10">
                        <label
                          className="block text-[10px] font-semibold"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          Registered on
                          <input
                            type="date"
                            value={registeredOn}
                            min={agreementWindow?.bookingIso}
                            max={agreementWindow?.deadlineIso}
                            onChange={(e) => setRegisteredOn(e.target.value)}
                            disabled={busy}
                            className="mt-1 block w-full rounded-md border px-2 py-1.5 text-sm"
                            style={{
                              borderColor: registrationValid
                                ? "var(--line)"
                                : "var(--danger)",
                              color: "var(--ink)",
                              background: "var(--bg-deep)",
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          disabled={busy || !registrationValid || !onSetRegistration}
                          onClick={() => void confirmAndSetRegistration()}
                          className="w-full rounded-md px-2 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60"
                          style={{ background: "var(--accent)" }}
                        >
                          Save as Reg done
                        </button>
                      </div>
                    ) : null}
                  </li>
                  ) : null}
                </ul>
              </div>
            );
          })()}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className="rounded-2xl border p-4"
          style={{ borderColor: "var(--line)", background: "var(--panel)" }}
        >
          <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
            Price / sqft
          </p>
          <p
            className="mt-1 text-2xl font-semibold tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {booking.price ?? "—"}
          </p>
        </div>
        <div
          className="rounded-2xl border p-4"
          style={{ borderColor: "var(--line)", background: "var(--panel)" }}
        >
          <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
            Sqft
          </p>
          <p
            className="mt-1 text-2xl font-semibold tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {booking.sqft ?? "—"}
          </p>
        </div>
        <div
          className="rounded-2xl border p-4"
          style={{ borderColor: "var(--line)", background: "var(--panel)" }}
        >
          <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
            Facing
          </p>
          <p
            className="mt-1 text-2xl font-semibold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {booking.facing || "—"}
          </p>
        </div>
        <div
          className="rounded-2xl border p-4"
          style={{ borderColor: "var(--line)", background: "var(--panel)" }}
        >
          <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
            Total received
          </p>
          <p
            className="mt-1 text-2xl font-semibold tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {formatInr(totalReceived)}
          </p>
        </div>
      </div>

      <div>
        <h3
          className="text-lg font-semibold"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Cash &amp; bank entries
        </h3>
        <p className="mt-0.5 text-sm" style={{ color: "var(--ink-muted)" }}>
          Tap a row to open Sl · Date · Amount for that head. BSP Excess Cash = Total Cash − D KANTHA Cash.
          {!canAdd ? " Viewing only — Accounts or Boss can add entries." : ""}
        </p>
        {!agreementApproved && !agreementCancelled ? (
          <p
            className="mt-2 text-sm font-medium"
            style={{ color: agreementAmountsReady ? "var(--accent)" : "var(--ink-muted)" }}
            role="status"
          >
            {agreementAmountsReady
              ? "Kantha (W) + D KANTHA Cash = ₹5,00,000 — Agreement can be marked done."
              : "Agreement unlocks when Mr. D Kantha (W) + D KANTHA Cash = ₹5,00,000."}
          </p>
        ) : null}
      </div>

      <div
        className="overflow-hidden rounded-2xl border"
        style={{ borderColor: "var(--line)", background: "var(--panel)" }}
      >
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead style={{ background: "var(--bg-deep)", color: "var(--ink-muted)" }}>
              <tr>
                <th className="px-4 py-3 font-semibold">Entry</th>
                <th className="px-4 py-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {UK_SQUARE_PAYMENT_CATEGORIES.map((line) => {
                const amount = displayAmount(line.key);
                const count = sums.counts[line.key];
                const pending = sums.pendingCounts[line.key];
                const derived = Boolean(line.derived);
                const headEntries = entries.filter((e) => e.category === line.key);
                const change = derived
                  ? null
                  : paymentApprovalChange(
                      headEntries,
                      seedAmount(seedSnapshot, line.key) ??
                        seedAmount(booking, line.key),
                    );
                return (
                  <tr
                    key={line.key}
                    className={
                      derived
                        ? "border-t"
                        : "border-t cursor-pointer transition hover:bg-[var(--accent-soft)]"
                    }
                    style={{
                      borderColor: "var(--line)",
                      background: change ? "var(--warn-soft)" : undefined,
                    }}
                    onClick={() => {
                      if (derived) return;
                      setActiveCategory(line.key);
                    }}
                    title={
                      derived
                        ? line.note
                        : change
                          ? `Pending update ${formatInr(change.before)} → ${formatInr(change.after)}`
                          : canAdd
                            ? `Open ${line.label} to add dated entries`
                            : `Open ${line.label} entries`
                    }
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-medium">{line.label}</p>
                      <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                        {line.note}
                        {derived
                          ? " · calculated"
                          : count > 0
                            ? ` · ${count} dated entr${count === 1 ? "y" : "ies"}`
                            : canAdd
                              ? " · click to add dated entries"
                              : " · no dated entries yet"}
                        {!derived && pending > 0 ? ` · ${pending} pending` : ""}
                      </p>
                      {change ? (
                        <p
                          className="mt-1 text-xs font-semibold tabular-nums"
                          style={{ color: "var(--warn)" }}
                        >
                          <span className="line-through opacity-80">
                            {formatInr(change.before)}
                          </span>
                          <span className="mx-1.5">→</span>
                          <span style={{ color: "var(--accent)" }}>
                            {formatInr(change.after)}
                          </span>
                          {isBoss ? " · needs approval" : " · awaiting Boss"}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-right text-base font-semibold tabular-nums whitespace-nowrap">
                      <span
                        style={{
                          color: change
                            ? "var(--warn)"
                            : derived
                              ? "var(--ink-muted)"
                              : "var(--accent)",
                        }}
                      >
                        {formatInr(change ? change.after : amount)}
                      </span>
                    </td>
                  </tr>
                );
              })}
              <tr
                className="border-t-2"
                style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
              >
                <td className="px-4 py-3.5 font-semibold">Total received</td>
                <td className="px-4 py-3.5 text-right text-base font-semibold tabular-nums whitespace-nowrap">
                  {formatInr(totalReceived)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <h3
          className="text-lg font-semibold"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Entry log
        </h3>
        <p className="mt-0.5 text-sm" style={{ color: "var(--ink-muted)" }}>
          Every dated payment on this site, oldest first. Tap a row to open that head.
          {canAdd
            ? isBoss
              ? ""
              : " New lines wait for Boss approval."
            : " Only Accounts or Boss can add lines."}
        </p>
      </div>

      <div
        className="overflow-hidden rounded-2xl border"
        style={{ borderColor: "var(--line)", background: "var(--panel)" }}
      >
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead style={{ background: "var(--bg-deep)", color: "var(--ink-muted)" }}>
              <tr>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Date</th>
                <th className="px-4 py-3 font-semibold">Head</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Sl</th>
                <th className="px-4 py-3 font-semibold">Remarks</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Amount</th>
              </tr>
            </thead>
            <tbody>
              {entryLogs.length === 0 ? (
                <tr className="border-t" style={{ borderColor: "var(--line)" }}>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    No dated entries yet. Open a head above to add the first log.
                  </td>
                </tr>
              ) : (
                entryLogs.map((row) => {
                  const meta = categoryMeta(row.category);
                  const pending = row.status === "pending";
                  const byName = nameFor(row.createdBy);
                  return (
                    <tr
                      key={row.id}
                      className="border-t cursor-pointer transition hover:bg-[var(--accent-soft)]"
                      style={{
                        borderColor: "var(--line)",
                        background: pending ? "var(--warn-soft)" : undefined,
                      }}
                      onClick={() => setActiveCategory(row.category)}
                      title={
                        pending
                          ? `Pending ${meta.label} — open to review before / after`
                          : byName
                            ? `${meta.label} · by ${byName}`
                            : `Open ${meta.label}`
                      }
                    >
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        {formatEntryDate(row.entryDate)}
                      </td>
                      <td className="px-4 py-3 font-medium">{meta.label}</td>
                      <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                        {row.entrySlNo}
                      </td>
                      <td className="px-4 py-3 max-w-[16rem] whitespace-pre-wrap">
                        {row.note?.trim() || "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {pending ? (
                          <span
                            className="rounded px-2 py-0.5 text-[11px] font-semibold"
                            style={{ color: "var(--warn)", background: "var(--panel)" }}
                          >
                            Pending
                          </span>
                        ) : (
                          <span
                            className="rounded px-2 py-0.5 text-[11px] font-semibold"
                            style={{ color: "var(--accent)", background: "var(--bg-deep)" }}
                          >
                            Approved
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span
                          className="block font-semibold tabular-nums"
                          style={pending ? { color: "var(--warn)" } : undefined}
                        >
                          {formatInr(row.amount)}
                        </span>
                        <span
                          className="mt-0.5 block text-[11px] font-medium"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {byName ? `by ${byName}` : "—"}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {activeCategory ? (
        <UkSquarePaymentModal
          booking={booking}
          category={activeCategory}
          entries={activeEntries}
          seedAmount={
            seedAmount(seedSnapshot, activeCategory) ??
            seedAmount(booking, activeCategory)
          }
          canAdd={canAdd}
          canDelete={canDelete}
          isBoss={isBoss}
          busy={busy}
          onClose={() => setActiveCategory(null)}
          onAdd={handleAdd}
          onDelete={handleDelete}
          onApprove={handleApprovePayment}
        />
      ) : null}
    </section>
  );
}
