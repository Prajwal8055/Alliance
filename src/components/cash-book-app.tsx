"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AccountMenu, type AppNotification } from "@/components/account-menu";
import { ActivityLog } from "@/components/activity-log";
import { AdvancesPanel } from "@/components/advances-panel";
import { ApprovalModal } from "@/components/approval-modal";
import { EntriesPanel } from "@/components/entries-panel";
import { NoticeModal } from "@/components/notice-modal";
import { ProfilePanel } from "@/components/profile-panel";
import { StatementPanel } from "@/components/statement-panel";
import { UkSquarePanel } from "@/components/uk-square-panel";
import { SafetyPanel } from "@/components/safety-panel";
import { UsersPanel } from "@/components/users-panel";
import { VoucherPhotoModal } from "@/components/voucher-photo-modal";
import {
  CLOSE_MINUTES,
  formatDisplayDate,
  formatMoney,
  isPastCloseTime,
  localMinutesNow,
  todayBookDate,
} from "@/lib/dates";
import { clearSessionActivity, useIdleLogout } from "@/hooks/use-idle-logout";
import { createClient } from "@/lib/supabase/client";
import type {
  Advance,
  AdvanceRepayRequest,
  AuditLog,
  CashBookDay,
  Profile,
  Receipt,
  Voucher,
} from "@/lib/types";
import {
  fetchVoucherPhotoFlags,
  getVoucherPhotoSignedUrl,
  uploadVoucherPhoto,
} from "@/lib/voucher-photo";

type Tab =
  | "statement"
  | "receipts"
  | "vouchers"
  | "advances"
  | "activity"
  | "users"
  | "safety"
  | "profile"
  | "uk-square";

type Props = {
  initialDate: string;
  profile: Profile;
  initialDay: CashBookDay;
  initialReceipts: Receipt[];
  initialVouchers: Voucher[];
  initialAdvances: Advance[];
  initialLogs: AuditLog[];
};

function laterKey(date: string) {
  return `cashbook-later-${date}`;
}

function lowBalanceKey(date: string) {
  return `cashbook-low-balance-${date}`;
}

function approvedNoticeKey(date: string) {
  return `cashbook-approved-notice-${date}`;
}

/** Earliest date Advances From/To may search (01-10-2026). */
const ADVANCE_SEARCH_MIN = "2026-10-01";

export function CashBookApp({
  initialDate,
  profile,
  initialDay,
  initialReceipts,
  initialVouchers,
  initialAdvances,
  initialLogs,
}: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  useIdleLogout(true);
  const [bookDate, setBookDate] = useState(() => todayBookDate());
  const [day, setDay] = useState(initialDay);
  const [receipts, setReceipts] = useState(initialReceipts);
  const [vouchers, setVouchers] = useState(initialVouchers);
  const [advances, setAdvances] = useState(initialAdvances);
  /** Full Advances-tab browse list (From min … To); independent of day sheet. */
  const [browseAdvances, setBrowseAdvances] = useState<Advance[]>(initialAdvances);
  /** Longer lookback for Cash Flow weekly/monthly chart. */
  const [chartReceipts, setChartReceipts] = useState<Receipt[]>(initialReceipts);
  const [chartVouchers, setChartVouchers] = useState<Voucher[]>(initialVouchers);
  const [chartAdvances, setChartAdvances] = useState<Advance[]>(initialAdvances);
  const [activeAdvanceNames, setActiveAdvanceNames] = useState<
    { kind: string; person_name: string }[]
  >([]);
  const [recoverableAdvances, setRecoverableAdvances] = useState<Advance[]>([]);
  const [pendingRepayRequests, setPendingRepayRequests] = useState<AdvanceRepayRequest[]>(
    [],
  );
  const [repayAdvanceRequest, setRepayAdvanceRequest] = useState<{
    id: string;
    ids?: string[];
    person_name: string;
    kind: string;
    amount: number;
    repaid_amount?: number | null;
  } | null>(null);
  const clearRepayAdvanceRequest = useCallback(() => {
    setRepayAdvanceRequest(null);
  }, []);
  const [addMoreAdvanceRequest, setAddMoreAdvanceRequest] = useState<{
    person_name: string;
    kind: string;
  } | null>(null);
  const clearAddMoreAdvanceRequest = useCallback(() => {
    setAddMoreAdvanceRequest(null);
  }, []);
  const [cashBookJumpRequest, setCashBookJumpRequest] = useState<{
    date: string;
    search: string;
    filter: "all" | "receipts" | "vouchers" | "advances";
  } | null>(null);
  const clearCashBookJumpRequest = useCallback(() => {
    setCashBookJumpRequest(null);
  }, []);
  const [logs, setLogs] = useState(initialLogs);
  const [currentProfile, setCurrentProfile] = useState(profile);
  const [tab, setTab] = useState<Tab>(() =>
    profile.role === "boss" || profile.role === "accounts" ? "statement" : "receipts",
  );
  const [ukSquarePage, setUkSquarePage] = useState<
    | "main"
    | "dashboard"
    | "customers"
    | "registration"
    | "payment-search"
    | "reports"
    | "projects"
  >("main");
  const [ukSquareSiteOpen, setUkSquareSiteOpen] = useState(false);
  const [showApproval, setShowApproval] = useState(false);
  const [showLowBalance, setShowLowBalance] = useState(false);
  const [showApprovedNotice, setShowApprovedNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [rangeFrom, setRangeFrom] = useState(() => todayBookDate());
  const [rangeTo, setRangeTo] = useState(() => todayBookDate());
  const [rangeActive, setRangeActive] = useState(false);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [photoReview, setPhotoReview] = useState<{
    title: string;
    url: string | null;
    loading: boolean;
    error: string | null;
  } | null>(null);
  const [voucherPhotoFlags, setVoucherPhotoFlags] = useState<Record<string, true>>(
    {},
  );
  const titleHoldStartRef = useRef<number | null>(null);
  const titleHoldFrameRef = useRef<number | null>(null);
  const titleHoldDoneRef = useRef(false);
  const TITLE_HOLD_MS = 3000;

  const isBoss = currentProfile.role === "boss";
  const isHr = currentProfile.role === "hr";
  const isAccounts = currentProfile.role === "accounts";
  const canOpenUkSquare = isBoss || isAccounts;
  const cashBookHomeTab: Tab = isBoss || isAccounts ? "statement" : "receipts";
  const today = todayBookDate();
  const isToday = bookDate === today;
  // Accounts may only add/edit on the current cash-book day; Boss/HR can work any open day.
  const dayOpen =
    day.status === "open" && !rangeActive && (isBoss || isToday);
  // Today's sheet stays editable until 6:30 PM. Approving earlier locks Accounts out.
  const canApproveDay =
    isBoss &&
    !rangeActive &&
    day.status !== "approved" &&
    (!isToday || isPastCloseTime());
  const timezone =
    process.env.NEXT_PUBLIC_CASHBOOK_TIMEZONE ?? "Asia/Kolkata";

  async function createVoucherWithOptionalPhoto(input: {
    sheetDate: string;
    description: string;
    amount: number;
    remarks?: string;
    photoFile?: File | null;
  }) {
    const { data, error } = await supabase
      .from("vouchers")
      .insert({
        book_date: input.sheetDate,
        entry_date: input.sheetDate,
        description: input.description,
        remarks: input.remarks,
        amount: input.amount,
        created_by: currentProfile.id,
      })
      .select("id")
      .single();
    if (error) throw error;
    if (!data?.id) throw new Error("Voucher was not created");

    if (input.photoFile) {
      try {
        await uploadVoucherPhoto({
          voucherId: data.id,
          file: input.photoFile,
        });
        setVoucherPhotoFlags((prev) => ({ ...prev, [data.id]: true }));
      } catch (photoErr) {
        await supabase.from("vouchers").delete().eq("id", data.id);
        throw photoErr instanceof Error
          ? photoErr
          : new Error("Failed to upload voucher photo");
      }
    }
  }

  async function openVoucherPhoto(row: { id: string; number: string }) {
    setPhotoReview({
      title: row.number,
      url: null,
      loading: true,
      error: null,
    });
    try {
      const url = await getVoucherPhotoSignedUrl(row.id);
      setPhotoReview({
        title: row.number,
        url,
        loading: false,
        error: null,
      });
    } catch (err) {
      setPhotoReview({
        title: row.number,
        url: null,
        loading: false,
        error: err instanceof Error ? err.message : "Could not open photo",
      });
    }
  }

  function nameFor(userId: string | null | undefined) {
    if (!userId) return "—";
    if (profileNames[userId]?.trim()) return profileNames[userId].trim();
    if (userId === currentProfile.id) {
      return currentProfile.full_name?.trim() || "User";
    }
    return "User";
  }

  const loadProfiles = useCallback(async () => {
    const { data } = await supabase.from("profiles").select("id, full_name");
    const map: Record<string, string> = {};
    for (const row of data ?? []) {
      map[row.id] = row.full_name?.trim() || "User";
    }
    setProfileNames(map);
  }, [supabase]);

  const loadPendingRepayRequests = useCallback(async () => {
    const { data, error } = await supabase
      .from("advance_repay_requests")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    if (error) {
      // Table may not exist until migration 063 is applied.
      setPendingRepayRequests([]);
      return;
    }
    setPendingRepayRequests((data as AdvanceRepayRequest[]) ?? []);
  }, [supabase]);

  const loadActiveAdvanceNames = useCallback(async () => {
    const [{ data: activeRows }, { data: approvedRows }] = await Promise.all([
      supabase
        .from("advances")
        .select("kind, person_name")
        .in("status", ["pending", "approved"]),
      supabase.from("advances").select("*").eq("status", "approved"),
    ]);
    setActiveAdvanceNames(
      ((activeRows as { kind: string; person_name: string }[]) ?? []).map((row) => ({
        kind: row.kind || "salary",
        person_name: row.person_name,
      })),
    );
    setRecoverableAdvances((approvedRows as Advance[]) ?? []);
    await loadPendingRepayRequests();
  }, [supabase, loadPendingRepayRequests]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    void loadActiveAdvanceNames();
  }, [loadActiveAdvanceNames, advances]);

  const loadDay = useCallback(
    async (date: string, closedDay?: CashBookDay | null) => {
      const [
        { data: dayFallback },
        { data: receiptRows },
        { data: voucherRows },
        { data: advanceRows },
        { data: logRows },
      ] = await Promise.all([
        supabase.from("cash_book_days").select("*").eq("book_date", date).single(),
        supabase
          .from("receipts")
          .select("*")
          .eq("book_date", date)
          .order("created_at", { ascending: true }),
        supabase
          .from("vouchers")
          .select("*")
          .eq("book_date", date)
          .order("created_at", { ascending: true }),
        supabase
          .from("advances")
          .select("*")
          .or(`book_date.eq.${date},repaid_date.eq.${date}`)
          .order("sl_no", { ascending: true }),
        supabase
          .from("audit_logs")
          .select("*")
          .eq("book_date", date)
          .order("created_at", { ascending: false }),
      ]);

      const dayRow = closedDay ?? (dayFallback as CashBookDay | null);
      if (dayRow) setDay(dayRow);
      setReceipts((receiptRows as Receipt[]) ?? []);
      setVouchers((voucherRows as Voucher[]) ?? []);
      setAdvances((advanceRows as Advance[]) ?? []);
      setLogs((logRows as AuditLog[]) ?? []);
      const voucherList = (voucherRows as Voucher[]) ?? [];
      void fetchVoucherPhotoFlags(
        voucherList.map((v) => ({ id: v.id, created_by: v.created_by })),
      ).then((flags) => setVoucherPhotoFlags(flags));
    },
    [supabase],
  );

  const refresh = useCallback(
    async (date: string) => {
      const { error: ensureError } = await supabase.rpc("ensure_cash_book_day", {
        p_date: date,
      });
      if (ensureError) throw ensureError;

      const { data: closedDay } = await supabase.rpc("close_cash_book_day_if_due", {
        p_date: date,
        p_timezone: timezone,
      });

      await loadDay(date, closedDay as CashBookDay | null);
    },
    [loadDay, supabase, timezone],
  );

  useEffect(() => {
    setBookDate(initialDate);
    setRangeFrom(initialDate);
    setRangeTo(initialDate);
    setRangeActive(false);
    setDay(initialDay);
    setReceipts(initialReceipts);
    setVouchers(initialVouchers);
    setAdvances(initialAdvances);
    setLogs(initialLogs);
  }, [initialDate, initialDay, initialReceipts, initialVouchers, initialAdvances, initialLogs]);

  // Keep every open session in sync when any user adds/edits/deletes entries.
  useEffect(() => {
    const channel = supabase
      .channel(`cashbook-live-${bookDate}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "receipts",
          filter: `book_date=eq.${bookDate}`,
        },
        () => {
          if (!rangeActive) void loadDay(bookDate);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "vouchers",
          filter: `book_date=eq.${bookDate}`,
        },
        () => {
          if (!rangeActive) void loadDay(bookDate);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "advances",
          filter: `book_date=eq.${bookDate}`,
        },
        () => {
          if (!rangeActive) void loadDay(bookDate);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "cash_book_days",
          filter: `book_date=eq.${bookDate}`,
        },
        () => {
          if (!rangeActive) void loadDay(bookDate);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "audit_logs",
          filter: `book_date=eq.${bookDate}`,
        },
        () => {
          if (!rangeActive) void loadDay(bookDate);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [bookDate, loadDay, rangeActive, supabase]);

  useEffect(() => {
    if (!isBoss || !isToday || rangeActive) {
      setShowApproval(false);
      return;
    }
    const dismissed =
      typeof window !== "undefined" &&
      sessionStorage.getItem(laterKey(bookDate)) === "1";
    const needsApproval =
      day.status === "pending_approval" ||
      (day.status === "open" && isPastCloseTime());
    setShowApproval(needsApproval && !dismissed);
  }, [isBoss, isToday, bookDate, day.status, rangeActive]);

  async function onDateChange(next: string) {
    setBookDate(next);
    setRangeFrom(next);
    setRangeTo(next);
    setRangeActive(false);
    setBusy(true);
    setMessage(null);
    try {
      await refresh(next);
      router.replace(`/?date=${next}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to load day");
    } finally {
      setBusy(false);
    }
  }

  // Boss + Accounts use the combined statement Cash Book. Legacy HR stays on receipts/vouchers.
  useEffect(() => {
    if (tab === "uk-square") return;
    if ((isBoss || isAccounts) && (tab === "receipts" || tab === "vouchers")) {
      setTab("statement");
    } else if (isHr && (tab === "advances" || tab === "statement")) {
      setTab("receipts");
    }
  }, [isHr, isAccounts, isBoss, tab]);

  useEffect(() => {
    return () => {
      if (titleHoldFrameRef.current !== null) {
        cancelAnimationFrame(titleHoldFrameRef.current);
      }
    };
  }, []);

  function clearTitleHold() {
    if (titleHoldFrameRef.current !== null) {
      cancelAnimationFrame(titleHoldFrameRef.current);
      titleHoldFrameRef.current = null;
    }
    titleHoldStartRef.current = null;
  }

  function tickTitleHold(now: number) {
    const start = titleHoldStartRef.current;
    if (start === null) return;
    // Silent hold — no UI until the full 3s completes.
    if (now - start >= TITLE_HOLD_MS) {
      if (!titleHoldDoneRef.current) {
        titleHoldDoneRef.current = true;
        clearTitleHold();
        setUkSquarePage("main");
        setTab("uk-square");
      }
      return;
    }
    titleHoldFrameRef.current = requestAnimationFrame(tickTitleHold);
  }

  function startTitleHold(e: React.PointerEvent) {
    if (!isAccounts || tab === "uk-square") return;
    e.preventDefault();
    titleHoldDoneRef.current = false;
    titleHoldStartRef.current = performance.now();
    titleHoldFrameRef.current = requestAnimationFrame(tickTitleHold);
  }

  function endTitleHold() {
    if (titleHoldDoneRef.current) return;
    if (titleHoldStartRef.current === null) return;
    clearTitleHold();
  }

  // Flip to pending_approval at 6:30 PM without needing a full reload.
  useEffect(() => {
    if (!isToday || rangeActive || day.status !== "open") return;
    if (isPastCloseTime()) {
      void refresh(bookDate);
      return;
    }
    const msUntilClose = (CLOSE_MINUTES - localMinutesNow()) * 60_000 + 500;
    const id = window.setTimeout(() => {
      void refresh(bookDate);
    }, msUntilClose);
    return () => window.clearTimeout(id);
  }, [isToday, rangeActive, day.status, bookDate, refresh]);

  async function applyDateRange(nextFrom = rangeFrom, nextTo = rangeTo) {
    let from = nextFrom;
    let to = nextTo;
    if (!from || !to) {
      setMessage("Choose From and To dates");
      return;
    }
    // Accounts may browse history, but never ahead of today.
    if (isAccounts && (from > today || to > today)) {
      setMessage("Accounts can only search up to today's date.");
      from = from > today ? today : from;
      to = today;
      setRangeFrom(from);
      setRangeTo(to);
      return;
    }
    if (from > to) {
      setMessage("From date must be on or before To date");
      return;
    }

    setRangeFrom(from);
    setRangeTo(to);

    // Same day → normal editable sheet
    if (from === to) {
      await onDateChange(from);
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      await supabase.rpc("ensure_cash_book_day", { p_date: from });
      const [
        { data: fromDay },
        { data: receiptRows },
        { data: voucherRows },
        { data: advanceRows },
        { data: logRows },
      ] = await Promise.all([
        supabase.from("cash_book_days").select("*").eq("book_date", from).single(),
        supabase
          .from("receipts")
          .select("*")
          .gte("book_date", from)
          .lte("book_date", to)
          .order("book_date", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("vouchers")
          .select("*")
          .gte("book_date", from)
          .lte("book_date", to)
          .order("book_date", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("advances")
          .select("*")
          .gte("book_date", from)
          .lte("book_date", to)
          .order("sl_no", { ascending: true }),
        supabase
          .from("audit_logs")
          .select("*")
          .gte("book_date", from)
          .lte("book_date", to)
          .order("created_at", { ascending: false }),
      ]);

      if (fromDay) setDay(fromDay as CashBookDay);
      setReceipts((receiptRows as Receipt[]) ?? []);
      setVouchers((voucherRows as Voucher[]) ?? []);
      setAdvances((advanceRows as Advance[]) ?? []);
      setLogs((logRows as AuditLog[]) ?? []);
      const voucherList = (voucherRows as Voucher[]) ?? [];
      void fetchVoucherPhotoFlags(
        voucherList.map((v) => ({ id: v.id, created_by: v.created_by })),
      ).then((flags) => setVoucherPhotoFlags(flags));
      setRangeActive(true);
      setBookDate(from);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to apply date filter");
    } finally {
      setBusy(false);
    }
  }

  async function clearDateRange() {
    setRangeActive(false);
    // Accounts Clear always returns to today's editable sheet.
    const next = isAccounts ? today : bookDate;
    setRangeFrom(next);
    setRangeTo(next);
    setBusy(true);
    setMessage(null);
    try {
      if (isAccounts && bookDate !== today) {
        await onDateChange(today);
        return;
      }
      await refresh(next);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to clear filter");
    } finally {
      setBusy(false);
    }
  }

  /** Entry date owns the sheet — amounts always live on that day's book. */
  async function placeOnSheet(entryDate: string) {
    const sheetDate = entryDate || bookDate;
    const { error } = await supabase.rpc("ensure_cash_book_day", {
      p_date: sheetDate,
    });
    if (error) throw error;
    return sheetDate;
  }

  async function afterEntrySaved(sheetDate: string) {
    await supabase.rpc("recompute_opening_balances_from", { p_from: sheetDate });
    if (sheetDate === bookDate) {
      await refresh(bookDate);
      return;
    }
    await onDateChange(sheetDate);
  }

  async function approve() {
    setBusy(true);
    setMessage(null);
    try {
      const { error } = await supabase.rpc("approve_cash_book_day", {
        p_date: bookDate,
      });
      if (error) throw error;
      sessionStorage.removeItem(laterKey(bookDate));
      setShowApproval(false);
      await refresh(bookDate);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Approve failed");
    } finally {
      setBusy(false);
    }
  }

  function later() {
    sessionStorage.setItem(laterKey(bookDate), "1");
    setShowApproval(false);
  }

  async function unlock() {
    if (!confirm("Unlock this day for editing?")) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("unlock_cash_book_day", {
        p_date: bookDate,
      });
      if (error) throw error;
      await refresh(bookDate);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Unlock failed");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    clearSessionActivity();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const receiptTotal = receipts.reduce((s, r) => s + Number(r.amount), 0);
  const voucherTotal = vouchers.reduce((s, r) => s + Number(r.amount), 0);
  const advanceOutTotal = advances
    .filter((a) => {
      if (a.status !== "approved" && a.status !== "repaid") return false;
      return rangeActive || a.book_date === bookDate;
    })
    .reduce((s, a) => s + Number(a.amount), 0);
  const advanceRepaidToday = advances
    .filter(
      (a) =>
        a.status === "repaid" &&
        a.repaid_date === bookDate &&
        !a.repaid_via_receipt,
    )
    .reduce((s, a) => s + Number(a.amount), 0);
  const advancesForPanel = advances.filter((a) => a.book_date === bookDate);
  const advancesForTab = tab === "advances" ? browseAdvances : advancesForPanel;
  const salaryAdvances = advancesForTab.filter(
    (a) => (a.kind ?? "salary") === "salary",
  );
  const commissionAdvances = advancesForTab.filter(
    (a) => a.kind === "commission",
  );
  const advanceKnownNames = useMemo(() => {
    const names = new Set<string>();
    for (const a of [...advances, ...browseAdvances]) {
      const n = a.person_name?.trim();
      if (n) names.add(n);
    }
    for (const a of activeAdvanceNames) {
      const n = a.person_name?.trim();
      if (n) names.add(n);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [advances, browseAdvances, activeAdvanceNames]);

  const loadBrowseAdvances = useCallback(
    async (from: string, to: string) => {
      const fromDate = from < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : from;
      const toDate = to < fromDate ? fromDate : to;
      const { data, error } = await supabase
        .from("advances")
        .select("*")
        .gte("book_date", fromDate)
        .lte("book_date", toDate)
        .order("book_date", { ascending: true })
        .order("sl_no", { ascending: true });
      if (error) throw error;
      setBrowseAdvances((data as Advance[]) ?? []);
    },
    [supabase],
  );

  const loadChartHistory = useCallback(async () => {
    const from = ADVANCE_SEARCH_MIN;
    const to = todayBookDate();
    const [{ data: r }, { data: v }, { data: a }] = await Promise.all([
      supabase
        .from("receipts")
        .select("*")
        .gte("book_date", from)
        .lte("book_date", to)
        .order("book_date", { ascending: true }),
      supabase
        .from("vouchers")
        .select("*")
        .gte("book_date", from)
        .lte("book_date", to)
        .order("book_date", { ascending: true }),
      supabase
        .from("advances")
        .select("*")
        .gte("book_date", from)
        .lte("book_date", to)
        .order("book_date", { ascending: true }),
    ]);
    setChartReceipts((r as Receipt[]) ?? []);
    setChartVouchers((v as Voucher[]) ?? []);
    setChartAdvances((a as Advance[]) ?? []);
  }, [supabase]);

  useEffect(() => {
    if (!isBoss && !isAccounts) return;
    void loadChartHistory().catch(() => {
      /* keep prior series */
    });
  }, [isBoss, isAccounts, loadChartHistory, bookDate, receipts, vouchers, advances]);

  useEffect(() => {
    if (tab === "advances") {
      setRangeFrom(ADVANCE_SEARCH_MIN);
      setRangeTo(today);
      void loadBrowseAdvances(ADVANCE_SEARCH_MIN, today).catch(() => {
        /* keep prior list */
      });
      return;
    }
    // Leaving Advances: restore day range so Cash Book filters stay on the sheet date.
    if (!rangeActive) {
      setRangeFrom(bookDate);
      setRangeTo(bookDate);
    }
  }, [tab, loadBrowseAdvances, today, bookDate, rangeActive]);

  function blockedNamesForKind(kind: "salary" | "commission") {
    return activeAdvanceNames
      .filter((a) => (a.kind || "salary") === kind)
      .map((a) => a.person_name.trim())
      .filter(Boolean);
  }
  const closingBalance = rangeActive
    ? receiptTotal - voucherTotal - advanceOutTotal + advanceRepaidToday
    : Number(day.opening_balance ?? 0) +
      receiptTotal -
      voucherTotal -
      advanceOutTotal +
      advanceRepaidToday;
  const isProfileView = tab === "profile";
  const isUsersView = tab === "users" && isBoss;
  const isSafetyView = tab === "safety" && isBoss;
  const isActivityView = tab === "activity";

  useEffect(() => {
    if (!isBoss || rangeActive || showApproval) {
      setShowLowBalance(false);
      return;
    }
    if (closingBalance >= 5000) {
      setShowLowBalance(false);
      return;
    }
    const dismissed =
      typeof window !== "undefined" &&
      sessionStorage.getItem(lowBalanceKey(bookDate)) === "1";
    setShowLowBalance(!dismissed);
  }, [isBoss, rangeActive, showApproval, closingBalance, bookDate]);

  useEffect(() => {
    // Only nudge Accounts when today's sheet is approved — past approved days are quiet view-only.
    if (isBoss || rangeActive || showApproval || !isToday) {
      setShowApprovedNotice(false);
      return;
    }
    if (day.status !== "approved") {
      setShowApprovedNotice(false);
      return;
    }
    const dismissed =
      typeof window !== "undefined" &&
      sessionStorage.getItem(approvedNoticeKey(bookDate)) === "1";
    setShowApprovedNotice(!dismissed);
  }, [isBoss, rangeActive, showApproval, day.status, bookDate, isToday]);

  const pendingAdvances = useMemo(
    () =>
      (tab === "advances" ? browseAdvances : advances).filter((a) => a.status === "pending"),
    [tab, browseAdvances, advances],
  );

  const notifications = useMemo((): AppNotification[] => {
    const items: AppNotification[] = [];
    if (day.status === "pending_approval" && isBoss) {
      items.push({
        id: "day-pending",
        title: "Day awaiting approval",
        body: `${formatDisplayDate(bookDate)} is ready for Boss approval.`,
        tone: "warn",
        onClick: () => setTab(cashBookHomeTab),
      });
    }
    if (day.status === "approved") {
      items.push({
        id: "day-locked",
        title: "Sheet approved",
        body: `${formatDisplayDate(bookDate)} is locked. Hold Unlock day to reopen.`,
        tone: "info",
        onClick: () => setTab(cashBookHomeTab),
      });
    }
    if (!rangeActive && closingBalance < 5000) {
      items.push({
        id: "low-cash",
        title: "Low closing balance",
        body: `Cash is ${formatMoney(closingBalance)} (below ₹5,000).`,
        tone: "danger",
        onClick: () => setTab(cashBookHomeTab),
      });
    }
    if (isBoss && pendingAdvances.length > 0) {
      items.push({
        id: "adv-pending",
        title: `${pendingAdvances.length} advance${pendingAdvances.length === 1 ? "" : "s"} pending`,
        body: "Open Advances to review and approve.",
        tone: "warn",
        onClick: () => setTab("advances"),
      });
    }
    if (isBoss && pendingRepayRequests.length > 0) {
      items.push({
        id: "adv-repay-pending",
        title: `${pendingRepayRequests.length} repay${pendingRepayRequests.length === 1 ? "" : "s"} pending`,
        body: "Open Advances to approve repay requests.",
        tone: "warn",
        onClick: () => setTab("advances"),
      });
    }
    return items;
  }, [
    day.status,
    bookDate,
    rangeActive,
    closingBalance,
    pendingAdvances.length,
    pendingRepayRequests.length,
    isBoss,
    cashBookHomeTab,
  ]);

  if (isProfileView || isUsersView || isSafetyView || isActivityView) {
    return (
      <div
        className={`mx-auto flex w-full flex-1 flex-col px-4 py-8 ${
          isProfileView ? "max-w-2xl" : "max-w-6xl"
        }`}
      >
        <button
          type="button"
          onClick={() => setTab(cashBookHomeTab)}
          className="mb-6 inline-flex w-fit items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition hover:bg-[var(--bg-deep)]"
          style={{
            borderColor: "var(--line)",
            background: "var(--panel)",
            color: "var(--ink)",
            fontFamily: "var(--font-body)",
          }}
        >
          <span aria-hidden="true">←</span>
          Back
        </button>

        {isProfileView ? (
          <ProfilePanel
            profile={currentProfile}
            onProfileUpdated={(next) => {
              setCurrentProfile(next);
              setProfileNames((prev) => ({
                ...prev,
                [next.id]: next.full_name?.trim() || "User",
              }));
            }}
            onDataWiped={async () => {
              setTab(cashBookHomeTab);
              setBusy(true);
              setMessage(null);
              try {
                await refresh(bookDate);
                router.refresh();
              } catch (err) {
                setMessage(err instanceof Error ? err.message : "Failed to reload after wipe");
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : null}

        {isUsersView ? (
          <div className="app-card p-5">
            <UsersPanel />
          </div>
        ) : null}

        {isSafetyView ? (
          <div className="app-card p-5">
            <SafetyPanel />
          </div>
        ) : null}

        {isActivityView ? (
          <div className="app-card p-5">
            <section>
              <h2 className="mb-2 text-2xl font-semibold">Log</h2>
              <p className="mb-4 text-sm" style={{ color: "var(--ink-muted)", fontFamily: "var(--font-body)" }}>
                Every create, edit, and delete by Boss or Accounts is recorded for this day.
              </p>
              <ActivityLog logs={logs} />
            </section>
          </div>
        ) : null}
      </div>
    );
  }

  const navTabs = (
    [
      ...(isBoss || isAccounts
        ? ([["statement", "Cash Book"] as const] as const)
        : ([
            ["receipts", "Receipts"] as const,
            ["vouchers", "Voucher"] as const,
          ] as const)),
      ...(isAccounts || isBoss
        ? ([["advances", "Advances"] as const] as const)
        : []),
    ] as const
  );

  const accountMenu = (
    <AccountMenu
      profile={currentProfile}
      isBoss={isBoss}
      notifications={notifications}
      onOpenProfile={() => setTab("profile")}
      onOpenActivity={() => setTab("activity")}
      onOpenUsers={() => setTab("users")}
      onOpenSafety={() => setTab("safety")}
      onSignOut={signOut}
    />
  );

  return (
    <div
      className={
        tab === "uk-square" && canOpenUkSquare
          ? "flex h-dvh min-h-0 w-full flex-col overflow-hidden"
          : "flex w-full flex-1 flex-col"
      }
    >
      <div
        className={
          tab === "uk-square" && canOpenUkSquare
            ? "relative flex min-h-0 w-full flex-1 flex-col overflow-hidden"
            : "mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-4 py-6 sm:px-6"
        }
      >
        {tab !== "uk-square" ? (
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1
                className="relative inline-flex overflow-hidden rounded-lg text-[1.85rem] font-semibold tracking-tight select-none touch-none sm:text-[2rem]"
                style={{ color: "var(--ink)" }}
                onPointerDown={startTitleHold}
                onPointerUp={endTitleHold}
                onPointerLeave={endTitleHold}
                onPointerCancel={endTitleHold}
                onContextMenu={(e) => {
                  if (isAccounts) e.preventDefault();
                }}
              >
                <span className="relative z-10 px-0.5">Cash Book</span>
              </h1>
              <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
                Receipts and vouchers together like a bank statement.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {navTabs.length > 0 ? (
                <div
                  className="inline-flex rounded-[14px] border p-1"
                  style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
                >
                  {navTabs.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className="rounded-[11px] px-4 py-2 text-sm font-semibold transition"
                      style={{
                        background: tab === id ? "var(--accent)" : "transparent",
                        color: tab === id ? "#fff" : "var(--ink)",
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
              {accountMenu}
            </div>
          </header>
        ) : null}

        {message ? (
          <p className="mt-4 text-sm" style={{ color: "var(--danger)" }}>
            {message}
          </p>
        ) : null}

        {rangeActive ? (
          <p className="mt-3 text-sm" style={{ color: "var(--ink-muted)" }}>
            Showing {rangeFrom} to {rangeTo} (view only). Set From and To to the same day (or Clear) to
            edit.
          </p>
        ) : null}

        {tab === "uk-square" && canOpenUkSquare ? (
          <UkSquarePanel
            onBack={() => {
              setUkSquarePage("main");
              setUkSquareSiteOpen(false);
              setTab(cashBookHomeTab);
            }}
            canAdd={isAccounts || isBoss}
            canDelete={isBoss}
            isBoss={isBoss}
            page={ukSquarePage}
            onPageChange={setUkSquarePage}
            profileName={currentProfile.full_name?.trim() || "User"}
            profileRole={isBoss ? "Admin" : isAccounts ? "Accounts" : isHr ? "HR" : "Member"}
            accountProfile={currentProfile}
            notifications={notifications}
            onOpenProfile={() => setTab("profile")}
            onOpenActivity={() => setTab("activity")}
            onOpenUsers={() => setTab("users")}
            onOpenSafety={() => setTab("safety")}
            onSignOut={signOut}
            onSiteOpenChange={setUkSquareSiteOpen}
          />
        ) : null}

        {tab === "statement" && (isBoss || isAccounts) ? (
          <div className="mt-5">
            <StatementPanel
            bookDate={bookDate}
            dayStatus={day.status}
            openingBalance={Number(day.opening_balance ?? 0)}
            receipts={receipts}
            vouchers={vouchers}
            advances={rangeActive ? advances : advancesForPanel}
            chartReceipts={rangeActive ? receipts : chartReceipts}
            chartVouchers={rangeActive ? vouchers : chartVouchers}
            chartAdvances={rangeActive ? advances : chartAdvances}
            rangeFrom={rangeFrom}
            rangeTo={rangeTo}
            rangeActive={rangeActive}
            dayActionBusy={busy}
            showApprove={canApproveDay}
            showUnlock={!rangeActive && isBoss && day.status === "approved"}
            canExport={isBoss}
            canChangeEntryDate={isBoss}
            canEditOpeningBalance={isBoss && !rangeActive}
            canMutateEntries={dayOpen || (isBoss && !rangeActive)}
            rangeMinDate={isAccounts ? ADVANCE_SEARCH_MIN : undefined}
            rangeMaxDate={isAccounts ? today : undefined}
            onApproveDay={approve}
            onUnlockDay={unlock}
            onRangeFromChange={(date) => {
              if (isAccounts) {
                let from = date;
                if (from < ADVANCE_SEARCH_MIN) from = ADVANCE_SEARCH_MIN;
                if (from > today) from = today;
                void applyDateRange(from, from);
                return;
              }
              void applyDateRange(date, date);
            }}
            onRangeToChange={(date) => {
              if (isAccounts) {
                let to = date;
                if (to > today) to = today;
                const from =
                  rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom;
                const nextTo = to < from ? from : to;
                void applyDateRange(from, nextTo);
                return;
              }
              const to = date < rangeFrom ? rangeFrom : date;
              void applyDateRange(rangeFrom, to);
            }}
            onClearRange={() => void clearDateRange()}
            onOpenUkSquare={
              canOpenUkSquare
                ? () => {
                    setUkSquarePage("main");
                    setTab("uk-square");
                  }
                : undefined
            }
            onUpdateOpeningBalance={async (amount) => {
              const { error } = await supabase
                .from("cash_book_days")
                .update({ opening_balance: amount })
                .eq("book_date", bookDate);
              if (error) throw error;
              await supabase.rpc("recompute_opening_balances_from", { p_from: bookDate });
              await refresh(bookDate);
            }}
            repayAdvanceRequest={repayAdvanceRequest}
            onRepayAdvanceRequestHandled={clearRepayAdvanceRequest}
            addMoreAdvanceRequest={addMoreAdvanceRequest}
            onAddMoreAdvanceRequestHandled={clearAddMoreAdvanceRequest}
            jumpToRequest={cashBookJumpRequest}
            onJumpToRequestHandled={clearCashBookJumpRequest}
            requireAdvanceApproval={isAccounts}
            onAddReceipt={async (input) => {
              const sheetDate = await placeOnSheet(
                isAccounts ? today : input.entry_date || bookDate,
              );
              const ids =
                input.advance_ids && input.advance_ids.length > 0
                  ? input.advance_ids
                  : input.advance_id
                    ? [input.advance_id]
                    : [];

              // Accounts repay → pending Boss approval (no cash movement yet).
              if (input.request_approval && ids.length > 0) {
                const personMatch = input.description.match(/—\s*(.+)$/);
                const person_name = personMatch?.[1]?.trim() || "Unknown";
                const kind = /commission/i.test(input.description)
                  ? "commission"
                  : "salary";
                const { error } = await supabase.from("advance_repay_requests").insert({
                  person_name,
                  kind,
                  amount: input.amount,
                  entry_date: sheetDate,
                  description: input.description,
                  remarks: input.remarks,
                  advance_ids: ids,
                  created_by: currentProfile.id,
                  status: "pending",
                });
                if (error) throw error;
                await loadPendingRepayRequests();
                setMessage(
                  `Repay for ${person_name} sent for Boss approval (${formatMoney(input.amount)}).`,
                );
                return;
              }

              const { error } = await supabase.from("receipts").insert({
                book_date: sheetDate,
                entry_date: sheetDate,
                description: input.description,
                remarks: input.remarks,
                amount: input.amount,
                created_by: currentProfile.id,
              });
              if (error) throw error;
              if (ids.length > 0) {
                const { data: targetRows, error: loadErr } = await supabase
                  .from("advances")
                  .select("id, amount, repaid_amount, status, book_date, created_at")
                  .in("id", ids)
                  .eq("status", "approved");
                if (loadErr) throw loadErr;
                const ordered = [...(targetRows ?? [])].sort((a, b) =>
                  `${a.book_date}T${a.created_at}`.localeCompare(
                    `${b.book_date}T${b.created_at}`,
                  ),
                );
                let remaining = Number(input.amount);
                for (const row of ordered) {
                  if (remaining <= 0.001) break;
                  const due = Math.max(
                    0,
                    Number(row.amount) - Number(row.repaid_amount ?? 0),
                  );
                  if (due <= 0) continue;
                  const applyAmt = Math.min(remaining, due);
                  const { error: advError } = await supabase.rpc("apply_receipt_to_advance", {
                    p_advance_id: row.id,
                    p_amount: applyAmt,
                    p_date: sheetDate,
                  });
                  if (advError) throw advError;
                  remaining -= applyAmt;
                }
                await loadActiveAdvanceNames();
                await loadBrowseAdvances(
                  rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom,
                  rangeTo,
                );
              }
              await afterEntrySaved(sheetDate);
            }}
            onAddVoucher={async (input) => {
              const sheetDate = await placeOnSheet(
                isAccounts ? today : input.entry_date || bookDate,
              );
              // Additional advance via voucher UI — store as advance only (no voucher row).
              if (input.advance_more) {
                const { data: created, error } = await supabase
                  .from("advances")
                  .insert({
                    book_date: sheetDate,
                    entry_date: sheetDate,
                    kind:
                      input.advance_more.kind === "commission" ? "commission" : "salary",
                    person_name: input.advance_more.person_name,
                    amount: input.amount,
                    created_by: currentProfile.id,
                    status: "pending",
                  })
                  .select("id")
                  .single();
                if (error) throw error;
                if (isBoss && created?.id) {
                  const { error: apprErr } = await supabase.rpc("approve_advance", {
                    p_id: created.id,
                  });
                  if (apprErr) throw apprErr;
                } else if (isAccounts) {
                  setMessage(
                    `Additional advance for ${input.advance_more.person_name} sent for Boss approval.`,
                  );
                }
                await afterEntrySaved(sheetDate);
                await loadActiveAdvanceNames();
                await loadBrowseAdvances(
                  rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom,
                  rangeTo,
                );
                return;
              }
              await createVoucherWithOptionalPhoto({
                sheetDate,
                description: input.description,
                remarks: input.remarks,
                amount: input.amount,
              });
              await afterEntrySaved(sheetDate);
            }}
            onUpdateReceipt={async (id, input) => {
              const sheetDate = await placeOnSheet(
                isAccounts ? today : input.entry_date || bookDate,
              );
              const { error } = await supabase
                .from("receipts")
                .update({
                  description: input.description,
                  remarks: input.remarks,
                  amount: input.amount,
                  entry_date: sheetDate,
                  book_date: sheetDate,
                })
                .eq("id", id);
              if (error) throw error;
              await afterEntrySaved(sheetDate);
            }}
            onUpdateVoucher={async (id, input) => {
              const sheetDate = await placeOnSheet(
                isAccounts ? today : input.entry_date || bookDate,
              );
              const { error } = await supabase
                .from("vouchers")
                .update({
                  description: input.description,
                  remarks: input.remarks,
                  amount: input.amount,
                  entry_date: sheetDate,
                  book_date: sheetDate,
                })
                .eq("id", id);
              if (error) throw error;
              await afterEntrySaved(sheetDate);
            }}
            onDeleteReceipt={async (id) => {
              const { error } = await supabase.from("receipts").delete().eq("id", id);
              if (error) throw error;
              await supabase.rpc("recompute_opening_balances_from", { p_from: bookDate });
              await refresh(bookDate);
            }}
            onDeleteVoucher={async (id) => {
              const { error } = await supabase.from("vouchers").delete().eq("id", id);
              if (error) throw error;
              setVoucherPhotoFlags((prev) => {
                if (!prev[id]) return prev;
                const next = { ...prev };
                delete next[id];
                return next;
              });
              await supabase.rpc("recompute_opening_balances_from", { p_from: bookDate });
              await refresh(bookDate);
            }}
          />
        </div>
      ) : null}

      {(tab === "receipts" || tab === "vouchers") ? (
      <div className="app-card mt-6 p-5">
        {tab === "receipts" ? (
          <EntriesPanel
            kind="receipt"
            title="Receipts"
            bookDate={bookDate}
            dayStatus={day.status}
            dayOpen={dayOpen}
            openingBalance={rangeActive ? undefined : Number(day.opening_balance ?? 0)}
            canEditOpeningBalance={isBoss && !rangeActive}
            showApprove={canApproveDay}
            showUnlock={!rangeActive && isBoss && day.status === "approved"}
            showEditWindow
            alwaysEditable={isBoss && !rangeActive}
            canUnlockEntry={isBoss && !rangeActive}
            dayActionBusy={busy}
            onApproveDay={approve}
            onUnlockDay={unlock}
            rangeFrom={rangeFrom}
            rangeTo={rangeTo}
            rangeActive={rangeActive}
            rangeMinDate={isAccounts ? ADVANCE_SEARCH_MIN : undefined}
            rangeMaxDate={isAccounts ? today : undefined}
            lockedEntryDate={isAccounts ? today : undefined}
            onRangeFromChange={(date) => {
              if (isAccounts) {
                let from = date;
                if (from < ADVANCE_SEARCH_MIN) from = ADVANCE_SEARCH_MIN;
                if (from > today) from = today;
                const toRaw = rangeTo > today ? today : rangeTo;
                const to = toRaw < from ? from : toRaw;
                void applyDateRange(from, to);
                return;
              }
              void applyDateRange(date, date);
            }}
            onRangeToChange={(date) => {
              if (isAccounts) {
                let to = date;
                if (to > today) to = today;
                const from =
                  rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom;
                const nextTo = to < from ? from : to;
                void applyDateRange(from, nextTo);
                return;
              }
              const to = date < rangeFrom ? rangeFrom : date;
              void applyDateRange(rangeFrom, to);
            }}
            onClearRange={() => void clearDateRange()}
            recoverableAdvances={recoverableAdvances}
            onUpdateOpeningBalance={async (amount) => {
              const { error } = await supabase
                .from("cash_book_days")
                .update({ opening_balance: amount })
                .eq("book_date", bookDate);
              if (error) throw error;
              await supabase.rpc("recompute_opening_balances_from", { p_from: bookDate });
              await refresh(bookDate);
            }}
            onUnlockEntry={async (id) => {
              if (!dayOpen) {
                const { error: dayError } = await supabase.rpc("unlock_cash_book_day", {
                  p_date: bookDate,
                });
                if (dayError) throw dayError;
              }
              const { error } = await supabase.rpc("unlock_entry", {
                p_kind: "receipt",
                p_id: id,
              });
              if (error) throw error;
              await refresh(bookDate);
            }}
            rows={receipts.map((r) => ({
              id: r.id,
              number: r.receipt_number,
              entry_date: r.entry_date,
              description: r.description,
              amount: Number(r.amount),
              editable_until: r.editable_until,
              created_by_name: nameFor(r.created_by),
            }))}
            onAdd={async (input) => {
              const sheetDate = await placeOnSheet(
                isAccounts ? today : input.entry_date || bookDate,
              );
              const { error } = await supabase.from("receipts").insert({
                book_date: sheetDate,
                entry_date: sheetDate,
                description: input.description,
                amount: input.amount,
                created_by: currentProfile.id,
              });
              if (error) throw error;
              if (input.advance_id) {
                const { error: advError } = await supabase.rpc("apply_receipt_to_advance", {
                  p_advance_id: input.advance_id,
                  p_amount: input.amount,
                  p_date: sheetDate,
                });
                if (advError) throw advError;
                await loadActiveAdvanceNames();
              }
              await afterEntrySaved(sheetDate);
            }}
            onUpdate={async (id, input) => {
              const sheetDate = await placeOnSheet(
                isAccounts ? today : input.entry_date || bookDate,
              );
              const { error } = await supabase
                .from("receipts")
                .update({
                  description: input.description,
                  amount: input.amount,
                  entry_date: sheetDate,
                  book_date: sheetDate,
                })
                .eq("id", id);
              if (error) throw error;
              await afterEntrySaved(sheetDate);
            }}
            onDelete={async (id) => {
              const { error } = await supabase.from("receipts").delete().eq("id", id);
              if (error) throw error;
              await supabase.rpc("recompute_opening_balances_from", { p_from: bookDate });
              await refresh(bookDate);
            }}
          />
        ) : null}

        {tab === "vouchers" ? (
          <EntriesPanel
            kind="voucher"
            title="Voucher"
            bookDate={bookDate}
            dayStatus={day.status}
            dayOpen={dayOpen}
            showApprove={canApproveDay}
            showUnlock={!rangeActive && isBoss && day.status === "approved"}
            showEditWindow
            alwaysEditable={isBoss && !rangeActive}
            canUnlockEntry={isBoss && !rangeActive}
            dayActionBusy={busy}
            onApproveDay={approve}
            onUnlockDay={unlock}
            rangeFrom={rangeFrom}
            rangeTo={rangeTo}
            rangeActive={rangeActive}
            rangeMinDate={isAccounts ? ADVANCE_SEARCH_MIN : undefined}
            rangeMaxDate={isAccounts ? today : undefined}
            lockedEntryDate={isAccounts ? today : undefined}
            onRangeFromChange={(date) => {
              if (isAccounts) {
                let from = date;
                if (from < ADVANCE_SEARCH_MIN) from = ADVANCE_SEARCH_MIN;
                if (from > today) from = today;
                const toRaw = rangeTo > today ? today : rangeTo;
                const to = toRaw < from ? from : toRaw;
                void applyDateRange(from, to);
                return;
              }
              void applyDateRange(date, date);
            }}
            onRangeToChange={(date) => {
              if (isAccounts) {
                let to = date;
                if (to > today) to = today;
                const from =
                  rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom;
                const nextTo = to < from ? from : to;
                void applyDateRange(from, nextTo);
                return;
              }
              const to = date < rangeFrom ? rangeFrom : date;
              void applyDateRange(rangeFrom, to);
            }}
            onClearRange={() => void clearDateRange()}
            onUnlockEntry={async (id) => {
              if (!dayOpen) {
                const { error: dayError } = await supabase.rpc("unlock_cash_book_day", {
                  p_date: bookDate,
                });
                if (dayError) throw dayError;
              }
              const { error } = await supabase.rpc("unlock_entry", {
                p_kind: "voucher",
                p_id: id,
              });
              if (error) throw error;
              await refresh(bookDate);
            }}
            rows={vouchers.map((v) => ({
              id: v.id,
              number: v.voucher_number,
              entry_date: v.entry_date,
              description: v.description,
              amount: Number(v.amount),
              editable_until: v.editable_until,
              created_by_name: nameFor(v.created_by),
              photo_path:
                v.photo_path || (voucherPhotoFlags[v.id] ? `${v.created_by}/${v.id}.jpg` : null),
            }))}
            onViewPhoto={(row) => openVoucherPhoto(row)}
            onAdd={async (input) => {
              const sheetDate = await placeOnSheet(
                isAccounts ? today : input.entry_date || bookDate,
              );
              await createVoucherWithOptionalPhoto({
                sheetDate,
                description: input.description,
                amount: input.amount,
                photoFile: input.photoFile,
              });
              await afterEntrySaved(sheetDate);
            }}
            onUpdate={async (id, input) => {
              const sheetDate = await placeOnSheet(
                isAccounts ? today : input.entry_date || bookDate,
              );
              const { error } = await supabase
                .from("vouchers")
                .update({
                  description: input.description,
                  amount: input.amount,
                  entry_date: sheetDate,
                  book_date: sheetDate,
                })
                .eq("id", id);
              if (error) throw error;
              await afterEntrySaved(sheetDate);
            }}
            onDelete={async (id) => {
              const { error } = await supabase.from("vouchers").delete().eq("id", id);
              if (error) throw error;
              setVoucherPhotoFlags((prev) => {
                if (!prev[id]) return prev;
                const next = { ...prev };
                delete next[id];
                return next;
              });
              await supabase.rpc("recompute_opening_balances_from", { p_from: bookDate });
              await refresh(bookDate);
            }}
          />
        ) : null}

      </div>
      ) : null}

      {tab === "advances" && (isAccounts || isBoss) ? (
        <>
          <div className="app-card mt-6 flex flex-wrap items-end gap-2 px-3 py-2">
            <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
              From
              <input
                type="date"
                value={rangeFrom}
                min={ADVANCE_SEARCH_MIN}
                onChange={(e) => {
                  const date =
                    e.target.value < ADVANCE_SEARCH_MIN
                      ? ADVANCE_SEARCH_MIN
                      : e.target.value;
                  setRangeFrom(date);
                  setRangeTo(date < rangeTo ? rangeTo : date);
                }}
                className="app-input text-sm"
                style={{ borderColor: "var(--line)", background: "#fff", color: "var(--ink)" }}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
              To
              <input
                type="date"
                value={rangeTo}
                min={rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom}
                onChange={(e) => {
                  const date = e.target.value;
                  setRangeTo(date < rangeFrom ? rangeFrom : date);
                }}
                className="app-input text-sm"
                style={{ borderColor: "var(--line)", background: "#fff", color: "var(--ink)" }}
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void (async () => {
                  setBusy(true);
                  setMessage(null);
                  try {
                    const from =
                      rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom;
                    const to = rangeTo < from ? from : rangeTo;
                    setRangeFrom(from);
                    setRangeTo(to);
                    await loadBrowseAdvances(from, to);
                  } catch (err) {
                    setMessage(
                      err instanceof Error ? err.message : "Failed to load advances",
                    );
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
              className="app-btn app-btn-primary disabled:opacity-60"
            >
              Apply
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRangeFrom(ADVANCE_SEARCH_MIN);
                setRangeTo(today);
                void (async () => {
                  setBusy(true);
                  try {
                    await loadBrowseAdvances(ADVANCE_SEARCH_MIN, today);
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
              className="app-btn disabled:opacity-60"
            >
              Show all
            </button>
          </div>
          {(
            [
              ["salary", "Salary advance", salaryAdvances] as const,
              ["commission", "Commission advance", commissionAdvances] as const,
            ]
          ).map(([kind, title, rows]) => (
            <div key={kind} className="app-card mt-6 p-5">
              <AdvancesPanel
                title={title}
                rows={rows}
                blockedNames={blockedNamesForKind(kind)}
                knownNames={advanceKnownNames}
                bookDate={bookDate}
                canCreate={(isAccounts || isBoss) && (dayOpen || (isBoss && !rangeActive))}
                isBoss={isBoss}
                busy={busy}
                requireApproval={isAccounts}
                pendingRepayRequests={pendingRepayRequests.filter(
                  (r) => (r.kind || "salary") === kind,
                )}
                onAdd={async (input) => {
                  const sheetDate = await placeOnSheet(
                    isAccounts ? today : input.entry_date || bookDate,
                  );
                  const { data: created, error } = await supabase
                    .from("advances")
                    .insert({
                      book_date: sheetDate,
                      entry_date: sheetDate,
                      kind,
                      person_name: input.person_name,
                      amount: input.amount,
                      created_by: currentProfile.id,
                      status: "pending",
                    })
                    .select("id")
                    .single();
                  if (error) throw error;
                  if (isBoss && created?.id) {
                    const { error: apprErr } = await supabase.rpc("approve_advance", {
                      p_id: created.id,
                    });
                    if (apprErr) throw apprErr;
                  } else if (isAccounts) {
                    setMessage(
                      `Advance for ${input.person_name} sent for Boss approval.`,
                    );
                  }
                  await afterEntrySaved(sheetDate);
                  await loadActiveAdvanceNames();
                  await loadBrowseAdvances(
                    rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom,
                    rangeTo,
                  );
                }}
                onApprove={async (id) => {
                  const { error } = await supabase.rpc("approve_advance", { p_id: id });
                  if (error) throw error;
                  await refresh(bookDate);
                  await loadActiveAdvanceNames();
                  await loadBrowseAdvances(
                    rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom,
                    rangeTo,
                  );
                }}
                onApproveRepayRequest={async (id) => {
                  const { error } = await supabase.rpc("approve_advance_repay_request", {
                    p_id: id,
                  });
                  if (error) throw error;
                  await refresh(bookDate);
                  await loadActiveAdvanceNames();
                  await loadBrowseAdvances(
                    rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom,
                    rangeTo,
                  );
                }}
                onRejectRepayRequest={async (id) => {
                  const { error } = await supabase.rpc("reject_advance_repay_request", {
                    p_id: id,
                  });
                  if (error) throw error;
                  await loadPendingRepayRequests();
                }}
                onRepay={(row, related = [row]) => {
                  const approved = related
                    .filter((r) => r.status === "approved")
                    .sort((a, b) =>
                      `${a.entry_date}T${a.created_at}`.localeCompare(
                        `${b.entry_date}T${b.created_at}`,
                      ),
                    );
                  const withDue = approved.filter(
                    (r) =>
                      Math.max(0, Number(r.amount) - Number(r.repaid_amount ?? 0)) > 0,
                  );
                  const targets = withDue.length > 0 ? withDue : approved;
                  const amount = related.reduce((s, r) => s + Number(r.amount), 0);
                  const repaid_amount = related.reduce(
                    (s, r) => s + Number(r.repaid_amount ?? 0),
                    0,
                  );
                  setRepayAdvanceRequest({
                    id: (targets[0] ?? row).id,
                    ids: targets.map((r) => r.id),
                    person_name: row.person_name,
                    kind: row.kind ?? "salary",
                    amount,
                    repaid_amount,
                  });
                  setTab("statement");
                }}
                onAddMore={(row) => {
                  setAddMoreAdvanceRequest({
                    person_name: row.person_name,
                    kind: row.kind ?? "salary",
                  });
                  setTab("statement");
                }}
                onOpenCashBook={({ date, search, filter }) => {
                  setCashBookJumpRequest({ date, search, filter: filter ?? "all" });
                  setTab("statement");
                  void applyDateRange(date, date);
                }}
                onFetchRepayments={async (row, related = [row]) => {
                  const kindLabel =
                    (row.kind ?? "salary") === "commission"
                      ? "Advance commission"
                      : "Advance salary";
                  const description = `${kindLabel} — ${row.person_name}`;
                  const person = row.person_name;
                  const lines: {
                    date: string;
                    amount: number;
                    via: string;
                    cashBook?: {
                      date: string;
                      search: string;
                      filter?: "all" | "receipts" | "vouchers" | "advances";
                    };
                  }[] = related
                    .slice()
                    .sort((a, b) =>
                      `${a.entry_date}T${a.created_at}`.localeCompare(
                        `${b.entry_date}T${b.created_at}`,
                      ),
                    )
                    .map((r) => ({
                      date: r.entry_date,
                      amount: Number(r.amount),
                      via: "Advance",
                      cashBook: {
                        date: r.book_date || r.entry_date,
                        search: person,
                        filter: "advances",
                      },
                    }));
                  const { data, error } = await supabase
                    .from("receipts")
                    .select("entry_date, amount, description, book_date")
                    .eq("description", description)
                    .order("entry_date", { ascending: true });
                  if (error) throw error;
                  for (const r of data ?? []) {
                    lines.push({
                      date: r.entry_date,
                      amount: Number(r.amount),
                      via: "Receipt",
                      cashBook: {
                        date: r.book_date || r.entry_date,
                        search: person,
                        filter: "receipts",
                      },
                    });
                  }
                  const receiptTotal = (data ?? []).reduce(
                    (s, r) => s + Number(r.amount),
                    0,
                  );
                  for (const r of related) {
                    const repaid = Number(r.repaid_amount ?? 0);
                    if (
                      r.repaid_date &&
                      repaid > 0 &&
                      r.repaid_via_receipt === false
                    ) {
                      // Only add non-receipt repay remainder once for the person group.
                      continue;
                    }
                  }
                  const nonReceiptRepaid = related.reduce((s, r) => {
                    if (!r.repaid_date || r.repaid_via_receipt !== false) return s;
                    return s + Number(r.repaid_amount ?? 0);
                  }, 0);
                  if (nonReceiptRepaid > receiptTotal + 0.001) {
                    const date =
                      related
                        .filter((r) => r.repaid_date && r.repaid_via_receipt === false)
                        .map((r) => r.repaid_date as string)
                        .sort()
                        .at(-1) ?? row.repaid_date ?? row.entry_date;
                    lines.push({
                      date,
                      amount: nonReceiptRepaid - receiptTotal,
                      via: "Repay",
                    });
                  } else if ((data ?? []).length === 0) {
                    for (const r of related) {
                      const repaid = Number(r.repaid_amount ?? 0);
                      if (r.repaid_date && repaid > 0) {
                        lines.push({
                          date: r.repaid_date,
                          amount: repaid,
                          via: r.repaid_via_receipt ? "Receipt" : "Repay",
                        });
                      }
                    }
                  }
                  return lines.sort((a, b) => a.date.localeCompare(b.date));
                }}
                onUndoRepay={async (id) => {
                  const { data: row, error: fetchErr } = await supabase
                    .from("advances")
                    .select("book_date, repaid_date")
                    .eq("id", id)
                    .single();
                  if (fetchErr) throw fetchErr;
                  const { error: rpcErr } = await supabase.rpc("undo_repay_advance", {
                    p_id: id,
                  });
                  if (rpcErr) {
                    // Fallback until migration 061 is applied in Supabase.
                    const { error } = await supabase
                      .from("advances")
                      .update({
                        status: "approved",
                        repaid_amount: 0,
                        repaid_date: null,
                        repaid_by: null,
                        repaid_via_receipt: false,
                      })
                      .eq("id", id)
                      .eq("status", "repaid");
                    if (error) throw error;
                    const from =
                      row?.book_date && row?.repaid_date
                        ? row.book_date < row.repaid_date
                          ? row.book_date
                          : row.repaid_date
                        : row?.book_date || bookDate;
                    await supabase.rpc("recompute_opening_balances_from", { p_from: from });
                  }
                  await refresh(bookDate);
                  await loadActiveAdvanceNames();
                  await loadBrowseAdvances(
                    rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom,
                    rangeTo,
                  );
                }}
                onDelete={async (id) => {
                  const { error } = await supabase.from("advances").delete().eq("id", id);
                  if (error) throw error;
                  await supabase.rpc("recompute_opening_balances_from", { p_from: bookDate });
                  await refresh(bookDate);
                  await loadActiveAdvanceNames();
                  await loadBrowseAdvances(
                    rangeFrom < ADVANCE_SEARCH_MIN ? ADVANCE_SEARCH_MIN : rangeFrom,
                    rangeTo,
                  );
                }}
              />
            </div>
          ))}
        </>
      ) : null}

      {(tab === "receipts" || tab === "vouchers" || tab === "advances") ? (
        <div
          className="app-card mt-6 grid gap-3 p-4 sm:grid-cols-4"
          style={{ fontFamily: "var(--font-body)" }}
        >
          <div>
            <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Total receipts
            </p>
            <p className="mt-1 text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
              {formatMoney(
                rangeActive
                  ? receiptTotal
                  : Number(day.opening_balance ?? 0) + receiptTotal,
              )}
            </p>
            {rangeActive ? (
              <p className="mt-0.5 text-xs" style={{ color: "var(--ink-muted)" }}>
                Entries in range
              </p>
            ) : null}
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Total vouchers
            </p>
            <p className="mt-1 text-2xl font-semibold" style={{ fontFamily: "var(--font-display)" }}>
              {formatMoney(voucherTotal)}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Total advance
            </p>
            <p className="mt-1 text-2xl font-semibold" style={{ fontFamily: "var(--font-display)", color: "var(--danger)" }}>
              {formatMoney(advanceOutTotal)}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              {rangeActive ? "Net" : "Closing balance"}
            </p>
            <p
              className="mt-1 text-2xl font-semibold"
              style={{
                fontFamily: "var(--font-display)",
                color: closingBalance < 5000 ? "var(--danger)" : undefined,
              }}
            >
              {formatMoney(closingBalance)}
            </p>
            {!rangeActive ? (
              <p className="mt-0.5 text-xs" style={{ color: "var(--ink-muted)" }}>
                Next day’s opening
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {showApproval ? (
        <ApprovalModal
          bookDate={bookDate}
          logs={logs}
          busy={busy}
          onApprove={approve}
          onLater={later}
        />
      ) : null}

      {showLowBalance ? (
        <NoticeModal
          tone="warn"
          eyebrow="Low cash"
          title="Closing balance below ₹5,000"
          body={`Closing balance is ${formatMoney(closingBalance)} for ${formatDisplayDate(bookDate)}. Review vouchers or add receipts before the balance runs too low.`}
          confirmLabel="Got it"
          onDismiss={() => {
            sessionStorage.setItem(lowBalanceKey(bookDate), "1");
            setShowLowBalance(false);
          }}
        />
      ) : null}

      {showApprovedNotice ? (
        <NoticeModal
          tone="info"
          eyebrow="Day locked"
          title={`Sheet approved for ${formatDisplayDate(bookDate)}`}
          body="Boss has approved and locked this cash book day. You can view entries, but new edits are closed."
          confirmLabel="OK"
          onDismiss={() => {
            sessionStorage.setItem(approvedNoticeKey(bookDate), "1");
            setShowApprovedNotice(false);
          }}
        />
      ) : null}

      {photoReview ? (
        <VoucherPhotoModal
          title={photoReview.title}
          imageUrl={photoReview.url}
          loading={photoReview.loading}
          error={photoReview.error}
          onClose={() => setPhotoReview(null)}
        />
      ) : null}
      </div>
    </div>
  );
}
