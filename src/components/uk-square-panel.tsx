"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccountMenu,
  type AppNotification,
} from "@/components/account-menu";
import { RealtorReportPanel } from "@/components/realtor-report-panel";
import { UkSquareAddModal } from "@/components/uk-square-add-modal";
import {
  UkSquareAdvanceModal,
  type UkSquareAdvanceRow,
} from "@/components/uk-square-advance-modal";
import { UkSquareCustomerModal } from "@/components/uk-square-customer-modal";
import { UkSquareDetailModal } from "@/components/uk-square-detail-modal";
import { CustomerPaymentSearchPanel } from "@/components/customer-payment-search-panel";
import { ProjectManagementPanel } from "@/components/project-management-panel";
import { RegistrationCalculatorPanel } from "@/components/registration-calculator-panel";
import { UkCustomersPanel } from "@/components/uk-customers-panel";
import { UkSquareDashboardPanel } from "@/components/uk-square-dashboard-panel";
import {
  IconBookings,
  IconCalculator,
  IconChart,
  IconChevronLeft,
  IconChevronRight,
  IconEye,
  IconFilter,
  IconLayers,
  IconLayoutGrid,
  IconPlus,
  IconSearch,
  IconSettings,
  IconUsers,
  IconWallet,
} from "@/components/uk-square-icons";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import {
  UK_SQUARE_BOOKINGS,
  MAY_DAY_INDIA_BRAND,
  UK_SQUARE_TITLE,
  type UkSquareBooking,
} from "@/lib/uk-square-data";
import { UK_SQUARE_AGREEMENT_SEED } from "@/lib/uk-square-agreement-seed";
import {
  mapProjectSite,
  UK_PROJECT_SITE_SELECT,
  type UkProjectSite,
} from "@/lib/uk-projects";
import {
  AGREEMENT_LIFE_DAYS,
  dobToIsoDate,
  getAgreementCountdown,
  derivedBsp,
  isRegCategory,
  isTotalCashUnallocated,
  type UkSquareAgreementStatus,
} from "@/lib/uk-square-payments";

type AgreementMeta = {
  status: UkSquareAgreementStatus;
  registeredOn: string | null;
  agreementDate: string | null;
  kathaReceived: boolean;
  kathaReceivedOn: string | null;
};

/** Normalize Supabase date / timestamptz strings to yyyy-mm-dd. */
function normalizeAgreeDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  return dobToIsoDate(t);
}

type Props = {
  onBack: () => void;
  /** Accounts (and Boss) may add bookings via the 3-step popup. */
  canAdd?: boolean;
  /** Boss (super user) may delete any booking row. */
  canDelete?: boolean;
  /** Boss approves pending bookings / payments. */
  isBoss?: boolean;
  /** Sidebar page within UK Square / May Day India shell. */
  page?:
    | "main"
    | "dashboard"
    | "customers"
    | "registration"
    | "payment-search"
    | "reports"
    | "projects";
  onPageChange?: (
    page:
      | "main"
      | "dashboard"
      | "customers"
      | "registration"
      | "payment-search"
      | "reports"
      | "projects",
  ) => void;
  /** Signed-in profile for the sidebar card. */
  profileName?: string;
  profileRole?: string;
  /** Full profile for account menu actions. */
  accountProfile?: Profile;
  notifications?: AppNotification[];
  /** Open Cash Book profile settings. */
  onOpenProfile?: () => void;
  onOpenActivity?: () => void;
  onOpenUsers?: () => void;
  onOpenSafety?: () => void;
  onSignOut?: () => void;
  /** True while a site cash/bank detail is open. */
  onSiteOpenChange?: (open: boolean) => void;
};

type BookingRow = UkSquareBooking & {
  /** Present when the row lives in uk_square_bookings. */
  dbId?: string;
  /** Approved Reg amount lines. Not stored on the booking row. */
  regAmount?: number | null;
  /** Accounts Reg amount lines waiting for Boss approval. */
  regPending?: number | null;
};

type DbRow = {
  id: string;
  sl_no: number;
  dob: string;
  client_name: string;
  site_no: string;
  price: number | null;
  sqft: number | null;
  sr_value: number | null;
  facing: string;
  realtors: string;
  to_as_booking: number | null;
  others: number | null;
  mr_d_kantha: number | null;
  total: number | null;
  d_kantha: number | null;
  bsp: number | null;
  remarks: string | null;
  phone: string | null;
  reference: string | null;
  address: string | null;
  birth_date: string | null;
  status: "pending" | "approved" | null;
  realtor_commission: number | null;
  commission_remarks: string | null;
  commission_status: "unpaid" | "paid_pending" | "approved" | null;
  commission_paid_at: string | null;
  commission_approved_at: string | null;
};

type PaySum = {
  as: number;
  cash: number;
  kantha: number;
  kanthaCash: number;
  bsp: number;
  reg: number;
  hasAs: boolean;
  hasCash: boolean;
  hasKantha: boolean;
  hasKanthaCash: boolean;
  hasBsp: boolean;
  hasReg: boolean;
  has: boolean;
  /** Accounts lines waiting for Boss approval. */
  pendingCount: number;
  /** Pending Reg amount, kept visible before Boss approves. */
  pendingReg: number;
};

function formatInr(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

function matchesQuery(row: BookingRow, q: string) {
  if (!q) return true;
  const site = String(row.siteNo ?? "").toLowerCase();
  // Pure site-looking queries match Site No. only (never Sl No.).
  if (/^\d+[a-z]?$/i.test(q)) {
    return site === q || site.startsWith(`${q}`);
  }
  const hay = [
    row.dob,
    row.clientName,
    row.phone,
    row.reference,
    site,
    row.facing,
    row.realtors,
  ]
    .map((v) => String(v ?? "").toLowerCase())
    .join(" ");
  return hay.includes(q);
}

/** Split "A & B" / "A, B" realtor cells into individual names. */
function splitRealtors(raw: string): string[] {
  return raw
    .split(/&|,|\//)
    .map((s) => s.trim())
    .filter(Boolean);
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

function dbToBooking(row: DbRow): BookingRow {
  const commissionStatus =
    row.commission_status === "paid_pending" ||
    row.commission_status === "approved"
      ? row.commission_status
      : "unpaid";
  return {
    dbId: row.id,
    slNo: row.sl_no,
    dob: row.dob ?? "",
    clientName: row.client_name,
    siteNo: row.site_no ?? "",
    price: row.price == null ? null : Number(row.price),
    sqft: row.sqft == null ? null : Number(row.sqft),
    srValue: row.sr_value == null ? 1200 : Number(row.sr_value),
    facing: row.facing ?? "",
    realtors: row.realtors ?? "",
    toAsBooking: row.to_as_booking == null ? null : Number(row.to_as_booking),
    others: row.others == null ? null : Number(row.others),
    mrDKantha: row.mr_d_kantha == null ? null : Number(row.mr_d_kantha),
    total: row.total == null ? null : Number(row.total),
    dKantha: row.d_kantha == null ? null : Number(row.d_kantha),
    bsp: row.bsp == null ? null : Number(row.bsp),
    remarks: row.remarks ?? "",
    phone: row.phone ?? "",
    reference: row.reference ?? "",
    address: row.address ?? "",
    birthDate: row.birth_date ?? "",
    status: row.status === "pending" ? "pending" : "approved",
    realtorCommission:
      row.realtor_commission == null ? null : Number(row.realtor_commission),
    commissionRemarks: row.commission_remarks ?? "",
    commissionStatus,
    commissionPaidAt: row.commission_paid_at ?? null,
    commissionApprovedAt: row.commission_approved_at ?? null,
  };
}

/** One visible row per site (prefer DB override / higher sl_no). */
function dedupeBySite(rows: BookingRow[]): BookingRow[] {
  const bySite = new Map<string, BookingRow>();
  const noSite: BookingRow[] = [];
  for (const row of rows) {
    const site = row.siteNo.trim();
    if (!site) {
      noSite.push(row);
      continue;
    }
    const key = site.toLowerCase();
    const prev = bySite.get(key);
    if (!prev) {
      bySite.set(key, row);
      continue;
    }
    // Prefer DB row; else keep higher sl_no
    if (row.dbId && !prev.dbId) {
      bySite.set(key, row);
    } else if (Boolean(row.dbId) === Boolean(prev.dbId) && row.slNo >= prev.slNo) {
      bySite.set(key, row);
    }
  }
  return [...bySite.values(), ...noSite].sort((a, b) => a.slNo - b.slNo);
}

function bookingPayload(
  booking: UkSquareBooking,
  userId: string | null,
  status: "pending" | "approved",
) {
  return {
    sl_no: booking.slNo,
    dob: booking.dob,
    client_name: booking.clientName,
    site_no: booking.siteNo,
    price: booking.price,
    sqft: booking.sqft,
    sr_value: booking.srValue ?? 1200,
    facing: booking.facing,
    realtors: booking.realtors,
    to_as_booking: booking.toAsBooking,
    others: booking.others,
    mr_d_kantha: booking.mrDKantha,
    total: booking.total,
    d_kantha: booking.dKantha,
    bsp: booking.bsp,
    remarks: booking.remarks ?? "",
    phone: booking.phone ?? "",
    reference: booking.reference ?? "",
    address: booking.address ?? "",
    birth_date: booking.birthDate ?? "",
    realtor_commission: booking.realtorCommission ?? null,
    commission_remarks: booking.commissionRemarks ?? "",
    commission_status: booking.commissionStatus ?? "unpaid",
    status,
    created_by: userId,
  };
}

export function UkSquarePanel({
  onBack,
  canAdd = false,
  canDelete = false,
  isBoss = false,
  page = "main",
  onPageChange,
  profileName = "User",
  profileRole = "Member",
  accountProfile,
  notifications = [],
  onOpenProfile,
  onOpenActivity,
  onOpenUsers,
  onOpenSafety,
  onSignOut,
  onSiteOpenChange,
}: Props) {
  const supabase = useMemo(() => createClient(), []);
  /** Edit / Delete / Approve — Boss-only. */
  const showActions = canDelete || isBoss;
  const [query, setQuery] = useState("");
  const [facingFilter, setFacingFilter] = useState("");
  const [realtorFilter, setRealtorFilter] = useState("");
  const [siteFilter, setSiteFilter] = useState("");
  /** Clickable summary cards: only rows with an amount in that column. */
  const [amountFilter, setAmountFilter] = useState<
    "kantha" | "kanthaCash" | "bsp" | "reg" | null
  >(null);
  /** Agreement / Katha / Reg stage filters. */
  const [stageFilter, setStageFilter] = useState<
    | "agreement_done"
    | "agreement_not_done"
    | "katha_done"
    | "katha_not_done"
    | "reg_done"
    | "reg_not_done"
    | "cancelled"
    | null
  >(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [stageFiltersOpen, setStageFiltersOpen] = useState(false);
  /** Desktop sidebar starts expanded; collapses to an icon rail. */
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  /** Summary total cards are hidden until revealed via the eye control. */
  const [showTotals, setShowTotals] = useState(false);
  const [added, setAdded] = useState<BookingRow[]>([]);
  /** Sums from dated payment lines, keyed by booking sl_no. */
  const [paymentSums, setPaymentSums] = useState<Map<number, PaySum>>(new Map());
  const [advances, setAdvances] = useState<UkSquareAdvanceRow[]>([]);
  const [agreements, setAgreements] = useState<Map<number, AgreementMeta>>(
    new Map(),
  );
  const [hiddenSlNos, setHiddenSlNos] = useState<Set<number>>(new Set());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showAdvance, setShowAdvance] = useState(false);
  const [editing, setEditing] = useState<BookingRow | null>(null);
  const [detail, setDetail] = useState<BookingRow | null>(null);
  const [customerInfo, setCustomerInfo] = useState<BookingRow | null>(null);
  const [menuSlNo, setMenuSlNo] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [deletingSlNo, setDeletingSlNo] = useState<number | null>(null);
  const [cdrSites, setCdrSites] = useState<UkProjectSite[]>([]);

  useEffect(() => {
    if (isBoss) return;
    // Accounts: Bookings, Registration Calculator, Payment Search only.
    if (
      page === "dashboard" ||
      page === "customers" ||
      page === "reports" ||
      page === "projects"
    ) {
      onPageChange?.("main");
    }
  }, [isBoss, page, onPageChange]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data: projects, error: projErr } = await supabase
        .from("uk_projects")
        .select("id, slug")
        .eq("active", true)
        .eq("slug", "uk-square")
        .limit(1);
      if (cancelled || projErr || !projects?.[0]?.id) {
        if (!cancelled) setCdrSites([]);
        return;
      }
      const { data, error } = await supabase
        .from("uk_project_sites")
        .select(UK_PROJECT_SITE_SELECT)
        .eq("project_id", projects[0].id)
        .order("site_no")
        .limit(5000);
      if (cancelled) return;
      if (error) {
        setCdrSites([]);
        return;
      }
      setCdrSites((data ?? []).map(mapProjectSite));
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const loadBookings = useCallback(async () => {
    const bookingSelectWithCustomer =
      "id, sl_no, dob, client_name, site_no, price, sqft, sr_value, facing, realtors, to_as_booking, others, mr_d_kantha, total, d_kantha, bsp, remarks, phone, reference, address, birth_date, status, realtor_commission, commission_remarks, commission_status, commission_paid_at, commission_approved_at";
    const bookingSelectLegacy =
      "id, sl_no, dob, client_name, site_no, price, sqft, sr_value, facing, realtors, to_as_booking, others, mr_d_kantha, total, d_kantha, bsp, remarks, status";

    const [bookingsFirst, hiddenRes, payRes, advRes, agreeRes] = await Promise.all([
      supabase
        .from("uk_square_bookings")
        .select(bookingSelectWithCustomer)
        .order("sl_no", { ascending: true }),
      supabase.from("uk_square_hidden_sl_nos").select("sl_no"),
      supabase
        .from("uk_square_payment_entries")
        .select("booking_sl_no, category, amount, status"),
      supabase
        .from("uk_square_advances")
        .select("id, destination, entry_date, amount, note, entry_kind")
        .eq("status", "approved")
        .order("entry_date", { ascending: false }),
      supabase
        .from("uk_square_agreements")
        .select(
          "booking_sl_no, status, registered_on, agreement_date, katha_received, katha_received_on, site_no",
        ),
    ]);

    let bookingsRes: typeof bookingsFirst = bookingsFirst;
    // Older DBs may not have newer columns yet — fall back so the sheet still loads.
    if (
      bookingsRes.error &&
      /phone|birth_date|address|reference|realtor_commission|commission_|column/i.test(
        bookingsRes.error.message,
      )
    ) {
      bookingsRes = (await supabase
        .from("uk_square_bookings")
        .select(bookingSelectLegacy)
        .order("sl_no", { ascending: true })) as typeof bookingsFirst;
    }

    if (bookingsRes.error) {
      setLoadError(bookingsRes.error.message);
      setAdded([]);
    } else {
      setLoadError(null);
      setAdded(((bookingsRes.data ?? []) as DbRow[]).map(dbToBooking));
    }

    if (hiddenRes.error) {
      // Table may not exist yet on older DBs — ignore quietly
      setHiddenSlNos(new Set());
    } else {
      setHiddenSlNos(
        new Set(((hiddenRes.data ?? []) as { sl_no: number }[]).map((r) => r.sl_no)),
      );
    }

    if (!payRes.error && payRes.data) {
      const map = new Map<number, PaySum>();
      for (const row of payRes.data as {
        booking_sl_no: number;
        category: string;
        amount: number;
        status: string | null;
      }[]) {
        const cur = map.get(row.booking_sl_no) ?? {
          as: 0,
          cash: 0,
          kantha: 0,
          kanthaCash: 0,
          bsp: 0,
          reg: 0,
          hasAs: false,
          hasCash: false,
          hasKantha: false,
          hasKanthaCash: false,
          hasBsp: false,
          hasReg: false,
          has: false,
          pendingCount: 0,
          pendingReg: 0,
        };
        // Pending lines wait for Boss. Reg cash / Reg W still show on the sheet.
        if (row.status === "pending") {
          cur.pendingCount += 1;
          if (isRegCategory(row.category)) {
            cur.pendingReg += Number(row.amount) || 0;
          }
          map.set(row.booking_sl_no, cur);
          continue;
        }
        cur.has = true;
        const amt = Number(row.amount) || 0;
        if (row.category === "as_booking") {
          cur.as += amt;
          cur.hasAs = true;
        } else if (row.category === "total_cash") {
          cur.cash += amt;
          cur.hasCash = true;
        } else if (row.category === "d_kantha") {
          cur.kantha += amt;
          cur.hasKantha = true;
        } else if (row.category === "d_kantha_cash") {
          cur.kanthaCash += amt;
          cur.hasKanthaCash = true;
        } else if (row.category === "bsp") {
          cur.bsp += amt;
          cur.hasBsp = true;
        } else if (isRegCategory(row.category)) {
          cur.reg += amt;
          cur.hasReg = true;
        }
        map.set(row.booking_sl_no, cur);
      }
      setPaymentSums(map);
    } else {
      setPaymentSums(new Map());
    }

    if (!advRes.error && advRes.data) {
      setAdvances(
        (
          advRes.data as {
            id: string;
            destination: "d_kantha" | "d_kantha_cash";
            entry_date: string;
            amount: number;
            note: string | null;
            entry_kind: "advance" | "refund" | null;
          }[]
        ).map((a) => ({
          id: a.id,
          destination: a.destination,
          entryDate: a.entry_date,
          amount: Number(a.amount) || 0,
          note: a.note ?? "",
          entryKind: a.entry_kind === "refund" ? "refund" : "advance",
        })),
      );
    } else {
      setAdvances([]);
    }

    if (!agreeRes.error && agreeRes.data) {
      const map = new Map<number, AgreementMeta>();
      for (const row of agreeRes.data as {
        booking_sl_no: number;
        status: string;
        registered_on: string | null;
        agreement_date: string | null;
        katha_received: boolean | null;
        katha_received_on: string | null;
        site_no: string | null;
      }[]) {
        const status = row.status as UkSquareAgreementStatus;
        if (
          status === "pending" ||
          status === "approved" ||
          status === "not_done" ||
          status === "cancelled"
        ) {
          map.set(row.booking_sl_no, {
            status,
            registeredOn: normalizeAgreeDate(row.registered_on),
            agreementDate: normalizeAgreeDate(row.agreement_date),
            kathaReceived: Boolean(row.katha_received),
            kathaReceivedOn: normalizeAgreeDate(row.katha_received_on),
          });
        }
      }
      // Fallback: planned date / Katha / Reg from Excel seed when DB row missing.
      for (const booking of [
        ...UK_SQUARE_BOOKINGS,
        ...(((bookingsRes.data ?? []) as DbRow[]).map(dbToBooking) as BookingRow[]),
      ]) {
        if (map.has(booking.slNo)) continue;
        const seed = UK_SQUARE_AGREEMENT_SEED[booking.siteNo];
        if (!seed) continue;
        const bookingIso = dobToIsoDate(booking.dob || "");
        if (seed.cancelled) {
          map.set(booking.slNo, {
            status: "cancelled",
            registeredOn: null,
            agreementDate: null,
            kathaReceived: false,
            kathaReceivedOn: null,
          });
        } else {
          // Excel: Agrm Date → Agreement done; Registration Date → Reg done;
          // Katha Received as marked (do not infer from Reg).
          const agreementDone = Boolean(seed.agreementDate);
          map.set(booking.slNo, {
            status: agreementDone ? "approved" : "not_done",
            registeredOn: seed.registrationDone ? bookingIso : null,
            agreementDate: seed.agreementDate,
            kathaReceived: seed.kathaReceived,
            kathaReceivedOn: seed.kathaReceived && agreementDone ? seed.agreementDate : null,
          });
        }
      }
      setAgreements(map);
    } else {
      setAgreements(new Map());
    }
  }, [supabase]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (menuSlNo == null) return;
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuSlNo(null);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuSlNo(null);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuSlNo]);

  const allBookings = useMemo(() => {
    const map = new Map<number, BookingRow>();
    for (const row of UK_SQUARE_BOOKINGS) {
      if (hiddenSlNos.has(row.slNo)) continue;
      map.set(row.slNo, row);
    }
    for (const row of added) {
      if (hiddenSlNos.has(row.slNo)) continue;
      map.set(row.slNo, row);
    }
    const merged = [...map.values()].map((row) => {
      const pay = paymentSums.get(row.slNo);
      const kantha = pay?.hasKantha ? pay.kantha || null : row.mrDKantha;
      const dKantha = pay?.hasKanthaCash ? Number(pay.kanthaCash) : row.dKantha;
      const others = pay?.hasCash ? Number(pay.cash) : row.others;
      // BSP Excess Cash = Total Cash − D KANTHA Cash.
      const bsp =
        others != null || dKantha != null
          ? derivedBsp(others, dKantha)
          : pay?.hasBsp
            ? Number(pay.bsp)
            : row.bsp;
      const reg = pay?.hasReg ? Number(pay.reg) : null;
      const cashPart = others ?? 0;
      const kanthaPart = kantha ?? 0;
      return {
        ...row,
        toAsBooking: pay?.hasAs ? pay.as || null : row.toAsBooking,
        others,
        mrDKantha: kantha,
        dKantha,
        bsp,
        total: cashPart + kanthaPart || null,
        regAmount: reg,
        regPending: pay?.pendingReg ? pay.pendingReg : null,
      };
    });
    return dedupeBySite(merged);
  }, [added, hiddenSlNos, paymentSums]);

  // Keep open site detail totals in sync after payment / booking reloads
  useEffect(() => {
    setDetail((prev) => {
      if (!prev) return prev;
      const refreshed = allBookings.find((r) => r.slNo === prev.slNo);
      return refreshed ?? prev;
    });
  }, [allBookings]);

  useEffect(() => {
    onSiteOpenChange?.(Boolean(detail));
    return () => onSiteOpenChange?.(false);
  }, [detail, onSiteOpenChange]);

  const nextSlNo = useMemo(() => {
    const max = allBookings.reduce((m, r) => Math.max(m, r.slNo), 0);
    return max + 1;
  }, [allBookings]);

  const facingOptions = useMemo(
    () => uniqueSorted(allBookings.map((r) => r.facing)),
    [allBookings],
  );
  const realtorOptions = useMemo(
    () => uniqueSorted(allBookings.flatMap((r) => splitRealtors(r.realtors))),
    [allBookings],
  );
  const siteOptions = useMemo(
    () =>
      uniqueSorted(allBookings.map((r) => r.siteNo)).sort((a, b) => {
        const na = Number(a);
        const nb = Number(b);
        if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
        return a.localeCompare(b, undefined, { numeric: true });
      }),
    [allBookings],
  );

  const q = query.trim().toLowerCase();
  const filtersActive = Boolean(
    facingFilter || realtorFilter || siteFilter || amountFilter || stageFilter,
  );

  function hasAmount(value: number | null | undefined): boolean {
    return value != null && !Number.isNaN(Number(value)) && Number(value) !== 0;
  }

  function matchesStageFilter(row: BookingRow): boolean {
    if (!stageFilter) return true;
    const st = agreements.get(row.slNo);
    const agreementDone = st?.status === "approved";
    const cancelled = st?.status === "cancelled";
    const kathaDone = Boolean(st?.kathaReceived);
    const regDone = Boolean(st?.registeredOn);
    switch (stageFilter) {
      case "agreement_done":
        return agreementDone && !cancelled;
      case "agreement_not_done":
        return !agreementDone && !cancelled;
      case "katha_done":
        return kathaDone;
      case "katha_not_done":
        return !kathaDone && !cancelled;
      case "reg_done":
        return regDone;
      case "reg_not_done":
        return !regDone && !cancelled;
      case "cancelled":
        return cancelled;
      default:
        return true;
    }
  }

  const rows = useMemo(() => {
    return allBookings.filter((row) => {
      if (!matchesQuery(row, q)) return false;
      if (facingFilter && row.facing.trim().toLowerCase() !== facingFilter.toLowerCase()) {
        return false;
      }
      if (siteFilter && row.siteNo.trim() !== siteFilter) return false;
      if (realtorFilter) {
        const names = splitRealtors(row.realtors).map((n) => n.toLowerCase());
        if (!names.includes(realtorFilter.toLowerCase())) return false;
      }
      if (amountFilter === "kantha" && !hasAmount(row.mrDKantha)) {
        return false;
      }
      if (amountFilter === "kanthaCash" && !hasAmount(row.dKantha)) {
        return false;
      }
      if (amountFilter === "bsp" && !hasAmount(row.bsp)) {
        return false;
      }
      if (
        amountFilter === "reg" &&
        !hasAmount(row.regAmount) &&
        !hasAmount(row.regPending)
      ) {
        return false;
      }
      if (!matchesStageFilter(row)) return false;
      return true;
    });
  }, [
    allBookings,
    q,
    facingFilter,
    realtorFilter,
    siteFilter,
    amountFilter,
    stageFilter,
    agreements,
  ]);

  function clearFilters() {
    setFacingFilter("");
    setRealtorFilter("");
    setSiteFilter("");
    setAmountFilter(null);
    setStageFilter(null);
  }

  const stageFilterOptions: {
    key: NonNullable<typeof stageFilter>;
    label: string;
  }[] = [
    { key: "agreement_done", label: "Agreement done" },
    { key: "agreement_not_done", label: "Agreement not done" },
    { key: "katha_done", label: "Katha done" },
    { key: "katha_not_done", label: "Katha not done" },
    { key: "reg_done", label: "Reg done" },
    { key: "reg_not_done", label: "Reg not done" },
    { key: "cancelled", label: "Cancelled" },
  ];

  function toggleAmountFilter(key: "kantha" | "kanthaCash" | "bsp" | "reg") {
    setAmountFilter((prev) => (prev === key ? null : key));
  }

  const sheetTotals = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        acc.sqft += row.sqft ?? 0;
        // Pending bookings stay visible but out of money totals until Boss approves.
        if (row.status === "pending") return acc;
        acc.booking += row.toAsBooking ?? 0;
        acc.others += row.others ?? 0;
        acc.kantha += row.mrDKantha ?? 0;
        acc.total += row.total ?? 0;
        acc.dKanthaCash += row.dKantha ?? 0;
        acc.bsp += row.bsp ?? 0;
        acc.reg += (row.regAmount ?? 0) + (row.regPending ?? 0);
        return acc;
      },
      { sqft: 0, booking: 0, others: 0, kantha: 0, total: 0, dKanthaCash: 0, bsp: 0, reg: 0 },
    );
  }, [rows]);

  const advanceTotals = useMemo(() => {
    let kantha = 0;
    let kanthaCash = 0;
    for (const a of advances) {
      const signed = a.entryKind === "refund" ? -a.amount : a.amount;
      if (a.destination === "d_kantha") kantha += signed;
      else kanthaCash += signed;
    }
    return { kantha, kanthaCash, all: kantha + kanthaCash };
  }, [advances]);

  /** Sheet totals plus global advances (not site-linked). */
  const totals = useMemo(() => {
    const kantha = sheetTotals.kantha + advanceTotals.kantha;
    const dKanthaCash = sheetTotals.dKanthaCash + advanceTotals.kanthaCash;
    const others = sheetTotals.others + advanceTotals.kanthaCash;
    const bsp = sheetTotals.bsp - advanceTotals.all;
    const total = sheetTotals.total + advanceTotals.all;
    return {
      ...sheetTotals,
      others,
      kantha,
      dKanthaCash,
      bsp,
      total,
    };
  }, [sheetTotals, advanceTotals]);

  const pendingCount = useMemo(
    () => rows.filter((r) => r.status === "pending").length,
    [rows],
  );

  const agreementForSites = useMemo(() => {
    return allBookings.map((row) => agreements.get(row.slNo) ?? null);
  }, [allBookings, agreements]);

  const agreementDoneCount = useMemo(
    () =>
      agreementForSites.filter((s) => s?.status === "approved").length,
    [agreementForSites],
  );

  const agreementPendingCount = useMemo(
    () =>
      agreementForSites.filter((s) => s?.status === "pending").length,
    [agreementForSites],
  );

  const agreementNotDoneCount = useMemo(
    () =>
      agreementForSites.filter((s) => !s || s.status === "not_done").length,
    [agreementForSites],
  );

  const agreementCancelledCount = useMemo(
    () =>
      agreementForSites.filter((s) => s?.status === "cancelled").length,
    [agreementForSites],
  );

  const kathaReceivedCount = useMemo(
    () => agreementForSites.filter((s) => s?.kathaReceived).length,
    [agreementForSites],
  );

  const regDoneCount = useMemo(
    () => agreementForSites.filter((s) => Boolean(s?.registeredOn)).length,
    [agreementForSites],
  );

  const overdueRegCount = useMemo(() => {
    let n = 0;
    for (const row of allBookings) {
      const st = agreements.get(row.slNo);
      if (st?.status !== "approved" || st.registeredOn) continue;
      const cd = getAgreementCountdown(st.agreementDate, row.dob || "");
      if (cd?.overdue) n += 1;
    }
    return n;
  }, [allBookings, agreements]);

  const agreementSiteTotal = allBookings.length;
  const agreementProgressPct =
    agreementSiteTotal > 0
      ? Math.min(
          100,
          Math.round((agreementDoneCount / agreementSiteTotal) * 100),
        )
      : 0;

  const unallocatedCashRows = useMemo(() => {
    return rows.filter((r) =>
      isTotalCashUnallocated(r.others, r.dKantha, r.bsp, r.regAmount),
    );
  }, [rows]);

  async function insertInitialPaymentLines(
    booking: UkSquareBooking,
    userId: string | null,
    status: "pending" | "approved",
  ) {
    const iso =
      dobToIsoDate(booking.dob) || new Date().toISOString().slice(0, 10);
    const lines: { category: string; amount: number }[] = [];
    if (booking.toAsBooking != null && booking.toAsBooking > 0) {
      lines.push({ category: "as_booking", amount: booking.toAsBooking });
    }
    // Seed Total Cash + Kantha heads. BSP is derived (Total Cash − D KANTHA Cash).
    if (booking.others != null && booking.others > 0) {
      lines.push({ category: "total_cash", amount: booking.others });
    }
    if (booking.mrDKantha != null && booking.mrDKantha > 0) {
      lines.push({ category: "d_kantha", amount: booking.mrDKantha });
    }
    if (booking.dKantha != null && booking.dKantha > 0) {
      lines.push({ category: "d_kantha_cash", amount: booking.dKantha });
    }
    if (lines.length === 0) return;
    const { error } = await supabase.from("uk_square_payment_entries").insert(
      lines.map((line) => ({
        booking_sl_no: booking.slNo,
        site_no: booking.siteNo,
        category: line.category,
        entry_sl_no: 1,
        entry_date: iso,
        amount: line.amount,
        status,
        created_by: userId,
      })),
    );
    if (error) throw new Error(error.message);
  }

  async function handleSave(booking: UkSquareBooking) {
    setBusy(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const status = isBoss ? "approved" : "pending";
      const priorCommission = editing?.realtorCommission ?? null;
      const commissionLocked = !isBoss && priorCommission != null;
      const nextCommission = commissionLocked
        ? priorCommission
        : (booking.realtorCommission ?? null);
      const nextCommissionRemarks = commissionLocked
        ? (editing?.commissionRemarks ?? "")
        : (booking.commissionRemarks ?? "");
      const amountChanged =
        isBoss &&
        priorCommission != null &&
        nextCommission != null &&
        Number(priorCommission) !== Number(nextCommission);
      const nextCommissionStatus = amountChanged
        ? "unpaid"
        : (editing?.commissionStatus ?? booking.commissionStatus ?? "unpaid");

      const payload = {
        ...bookingPayload(
          {
            ...booking,
            realtorCommission: nextCommission,
            commissionRemarks: nextCommissionRemarks,
            commissionStatus: nextCommissionStatus,
          },
          user?.id ?? null,
          status,
        ),
        ...(amountChanged
          ? {
              commission_paid_at: null,
              commission_paid_by: null,
              commission_approved_at: null,
            }
          : {}),
      };

      if (editing?.dbId) {
        // Site already exists — only metadata (payments are dated lines on the site page)
        const { error } = await supabase
          .from("uk_square_bookings")
          .update({
            dob: payload.dob,
            client_name: payload.client_name,
            site_no: payload.site_no,
            price: payload.price,
            sqft: payload.sqft,
            sr_value: payload.sr_value,
            facing: payload.facing,
            realtors: payload.realtors,
            phone: payload.phone,
            reference: payload.reference,
            address: payload.address,
            birth_date: payload.birth_date,
            realtor_commission: payload.realtor_commission,
            commission_remarks: payload.commission_remarks,
            commission_status: payload.commission_status,
            ...(amountChanged
              ? {
                  commission_paid_at: null,
                  commission_paid_by: null,
                  commission_approved_at: null,
                }
              : {}),
          })
          .eq("id", editing.dbId);
        if (error) throw new Error(error.message);
      } else if (editing) {
        // Seed row edit → persist metadata override (keep seed money until payment lines exist)
        const { error } = await supabase.from("uk_square_bookings").insert(payload);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase.from("uk_square_bookings").insert(payload);
        if (error) throw new Error(error.message);
        await insertInitialPaymentLines(booking, user?.id ?? null, status);
      }
      const wasEditing = Boolean(editing);
      await loadBookings();
      setShowAdd(false);
      setEditing(null);
      if (!wasEditing) {
        // After create, open the site page for dated payment entries
        setDetail({
          ...booking,
          realtorCommission: nextCommission,
          commissionRemarks: nextCommissionRemarks,
          commissionStatus: nextCommissionStatus,
          status,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveBooking(row: BookingRow) {
    if (!isBoss || !row.dbId || busy) return;
    if (
      !window.confirm(
        `Approve UK Square booking for ${row.clientName || `Site ${row.siteNo}`}?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setMenuSlNo(null);
    try {
      const { error } = await supabase.rpc("approve_uk_square_booking", {
        p_id: row.dbId,
      });
      if (error) throw new Error(error.message);
      await loadBookings();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not approve booking.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(row: BookingRow) {
    if (!canDelete || busy) return;
    const label = `Site ${row.siteNo || "—"} · ${row.clientName || "booking"}`;
    if (!window.confirm(`Delete UK Square entry ${label}? This cannot be undone.`)) {
      return;
    }
    setBusy(true);
    setDeletingSlNo(row.slNo);
    setMenuSlNo(null);
    try {
      if (row.dbId) {
        const { error } = await supabase
          .from("uk_square_bookings")
          .delete()
          .eq("id", row.dbId);
        if (error) throw new Error(error.message);
      } else {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        const { error } = await supabase.from("uk_square_hidden_sl_nos").insert({
          sl_no: row.slNo,
          hidden_by: user?.id ?? null,
        });
        if (error) throw new Error(error.message);
      }
      await loadBookings();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not delete entry.");
    } finally {
      setBusy(false);
      setDeletingSlNo(null);
    }
  }

  function openEdit(row: BookingRow) {
    setMenuSlNo(null);
    setDetail(null);
    setShowAdd(false);
    setEditing(row);
  }

  const toolBtnClass =
    "inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-[11px] border px-3.5 text-sm font-semibold transition-[background-color,border-color,color,transform] duration-150 hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-50";
  const primaryBtnClass =
    "inline-flex h-11 items-center justify-center gap-2 rounded-[11px] px-4 text-sm font-semibold text-white transition-[background-color,opacity,transform] duration-150 hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-50";
  const metricCardClass =
    "uk-card rounded-[14px] px-3.5 py-3 text-left";

  const navItems = [
    ...(isBoss
      ? [
          {
            id: "dashboard" as const,
            label: "Dashboard",
            icon: IconLayoutGrid,
            active: page === "dashboard",
            onClick: () => onPageChange?.("dashboard"),
          },
        ]
      : []),
    {
      id: "bookings" as const,
      label: "Payments",
      icon: IconBookings,
      active: page === "main",
      onClick: () => onPageChange?.("main"),
    },
    {
      id: "registration" as const,
      label: "Registration Calculator",
      icon: IconCalculator,
      active: page === "registration",
      onClick: () => onPageChange?.("registration"),
    },
    {
      id: "payment-search" as const,
      label: "Payment Search",
      icon: IconSearch,
      active: page === "payment-search",
      onClick: () => onPageChange?.("payment-search"),
    },
    ...(isBoss
      ? [
          {
            id: "customers" as const,
            label: "Customers",
            icon: IconUsers,
            active: page === "customers",
            onClick: () => onPageChange?.("customers"),
          },
          {
            id: "reports" as const,
            label: "Reports",
            icon: IconChart,
            active: page === "reports",
            onClick: () => onPageChange?.("reports"),
          },
          {
            id: "projects" as const,
            label: "Project Management",
            icon: IconLayers,
            active: page === "projects",
            onClick: () => onPageChange?.("projects"),
          },
        ]
      : []),
  ];

  const detailDrawer = detail ? (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/25 transition-opacity"
        aria-label="Close site details"
        onClick={() => setDetail(null)}
      />
      <div
        className="uk-square-drawer relative z-10 flex h-full w-full max-w-[42rem] flex-col overflow-y-auto border-l p-5 sm:p-6"
        style={{
          borderColor: "var(--uk-line)",
          background: "var(--uk-card)",
          boxShadow: "-12px 0 40px rgba(29,29,31,0.12)",
        }}
      >
        <UkSquareDetailModal
          booking={detail}
          canAdd={canAdd || isBoss}
          canDelete={canDelete}
          isBoss={isBoss}
          agreementStatus={agreements.get(detail.slNo)?.status ?? null}
          agreementRegisteredOn={
            agreements.get(detail.slNo)?.registeredOn ?? null
          }
          agreementDate={agreements.get(detail.slNo)?.agreementDate ?? null}
          kathaReceived={agreements.get(detail.slNo)?.kathaReceived ?? false}
          kathaReceivedOn={agreements.get(detail.slNo)?.kathaReceivedOn ?? null}
          onClose={() => setDetail(null)}
          onPaymentsChanged={() => loadBookings()}
          onMarkCommissionPaid={
            detail.dbId &&
            detail.realtorCommission != null &&
            (detail.commissionStatus ?? "unpaid") === "unpaid"
              ? async () => {
                  setBusy(true);
                  try {
                    const {
                      data: { user },
                    } = await supabase.auth.getUser();
                    const paidAt = new Date().toISOString();
                    const { error } = await supabase
                      .from("uk_square_bookings")
                      .update({
                        commission_status: "paid_pending",
                        commission_paid_at: paidAt,
                        commission_paid_by: user?.id ?? null,
                      })
                      .eq("id", detail.dbId!);
                    if (error) throw new Error(error.message);
                    setDetail((prev) =>
                      prev
                        ? {
                            ...prev,
                            commissionStatus: "paid_pending",
                            commissionPaidAt: paidAt,
                          }
                        : prev,
                    );
                    await loadBookings();
                  } catch (e) {
                    window.alert(
                      e instanceof Error
                        ? e.message
                        : "Could not mark commission paid.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onApproveCommissionPaid={
            isBoss && detail.dbId && detail.commissionStatus === "paid_pending"
              ? async () => {
                  setBusy(true);
                  try {
                    const approvedAt = new Date().toISOString();
                    const { error } = await supabase
                      .from("uk_square_bookings")
                      .update({
                        commission_status: "approved",
                        commission_approved_at: approvedAt,
                      })
                      .eq("id", detail.dbId!);
                    if (error) throw new Error(error.message);
                    setDetail((prev) =>
                      prev
                        ? {
                            ...prev,
                            commissionStatus: "approved",
                            commissionApprovedAt: approvedAt,
                          }
                        : prev,
                    );
                    await loadBookings();
                  } catch (e) {
                    window.alert(
                      e instanceof Error
                        ? e.message
                        : "Could not approve commission.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onApproveBooking={
            detail.dbId && detail.status === "pending"
              ? () => handleApproveBooking(detail)
              : undefined
          }
          onApproveAgreement={
            canAdd || isBoss
              ? async (agreementDate) => {
                  const bookingDob = dobToIsoDate(detail.dob || "");
                  if (!bookingDob) {
                    window.alert("This site needs a valid booking date first.");
                    return;
                  }
                  const date = agreementDate.trim();
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
                    window.alert("Enter a valid agreement date.");
                    return;
                  }
                  setBusy(true);
                  try {
                    const { error } = await supabase.rpc(
                      "approve_uk_square_agreement",
                      {
                        p_booking_sl_no: detail.slNo,
                        p_site_no: detail.siteNo,
                        p_booking_dob: bookingDob,
                        p_agreement_date: date,
                      },
                    );
                    if (error) throw new Error(error.message);
                    await loadBookings();
                  } catch (e) {
                    window.alert(
                      e instanceof Error
                        ? e.message
                        : "Could not mark agreement done.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onSetRegistration={
            isBoss
              ? async (registeredOn) => {
                  const bookingDob = dobToIsoDate(detail.dob || "");
                  if (!bookingDob) {
                    window.alert("This site needs a valid booking date first.");
                    return;
                  }
                  setBusy(true);
                  try {
                    const { error } = await supabase.rpc(
                      "set_uk_square_registration",
                      {
                        p_booking_sl_no: detail.slNo,
                        p_registered_on: registeredOn,
                        p_site_no: detail.siteNo,
                        p_booking_dob: bookingDob,
                      },
                    );
                    if (error) throw new Error(error.message);
                    await loadBookings();
                  } catch (e) {
                    window.alert(
                      e instanceof Error
                        ? e.message
                        : "Could not mark Reg done.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onSetAgreementNotDone={
            isBoss
              ? async () => {
                  if (
                    !window.confirm(
                      `Mark Site ${detail.siteNo || detail.slNo} as Agreement not done?`,
                    )
                  ) {
                    return;
                  }
                  setBusy(true);
                  try {
                    const { error } = await supabase.rpc(
                      "set_uk_square_agreement_not_done",
                      {
                        p_booking_sl_no: detail.slNo,
                        p_site_no: detail.siteNo,
                      },
                    );
                    if (error) throw new Error(error.message);
                    await loadBookings();
                  } catch (e) {
                    window.alert(
                      e instanceof Error
                        ? e.message
                        : "Could not set agreement not done.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onCancelSite={
            isBoss
              ? async (remarks) => {
                  setBusy(true);
                  try {
                    const { error } = await supabase.rpc("cancel_uk_square_site", {
                      p_booking_sl_no: detail.slNo,
                      p_site_no: detail.siteNo,
                      p_remarks: remarks,
                    });
                    if (error) throw new Error(error.message);
                    await loadBookings();
                  } catch (e) {
                    window.alert(
                      e instanceof Error ? e.message : "Could not cancel site.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onSwitchSite={
            isBoss
              ? async (newSiteNo, remarks) => {
                  setBusy(true);
                  try {
                    const next = newSiteNo.trim();
                    const taken = allBookings.find(
                      (r) =>
                        r.slNo !== detail.slNo &&
                        r.siteNo.trim().toLowerCase() === next.toLowerCase(),
                    );
                    if (taken) {
                      throw new Error(
                        `Site ${next} already belongs to Sl ${taken.slNo} (${taken.clientName}).`,
                      );
                    }
                    const { data, error } = await supabase.rpc(
                      "switch_uk_square_site",
                      {
                        p_booking_sl_no: detail.slNo,
                        p_new_site_no: next,
                        p_remarks: remarks,
                      },
                    );
                    if (error) throw new Error(error.message);
                    if (data === "needs_booking") {
                      const {
                        data: { user },
                      } = await supabase.auth.getUser();
                      const payload = bookingPayload(
                        { ...detail, siteNo: next, remarks: remarks || detail.remarks },
                        user?.id ?? null,
                        detail.status === "pending" ? "pending" : "approved",
                      );
                      const { error: insertError } = await supabase
                        .from("uk_square_bookings")
                        .insert(payload);
                      if (insertError) throw new Error(insertError.message);
                    }
                    await loadBookings();
                    setDetail((prev) =>
                      prev && prev.slNo === detail.slNo
                        ? { ...prev, siteNo: next }
                        : prev,
                    );
                  } catch (e) {
                    window.alert(
                      e instanceof Error ? e.message : "Could not switch site.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onSetKathaReceived={
            isBoss
              ? async (received, kathaDate) => {
                  if (received && !kathaDate) {
                    window.alert("Enter the Katha received date.");
                    return;
                  }
                  setBusy(true);
                  try {
                    const { error } = await supabase.rpc(
                      "set_uk_square_katha_received",
                      {
                        p_booking_sl_no: detail.slNo,
                        p_received: received,
                        p_site_no: detail.siteNo,
                        p_agreement_date:
                          agreements.get(detail.slNo)?.agreementDate ?? null,
                        p_katha_date: received ? kathaDate : null,
                      },
                    );
                    if (error) throw new Error(error.message);
                    await loadBookings();
                  } catch (e) {
                    window.alert(
                      e instanceof Error
                        ? e.message
                        : "Could not update Katha received.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
        />
      </div>
    </div>
  ) : null;

  return (
    <div className="uk-square-app flex min-h-0 flex-1">
      <aside
        className={`relative z-20 hidden shrink-0 flex-col overflow-visible border-r py-5 transition-[width] duration-200 ease-out md:flex ${
          sidebarCollapsed ? "w-[4.25rem] px-2" : "w-[15.5rem] px-3"
        }`}
        style={{ borderColor: "var(--uk-line)", background: "#fbfbfc" }}
      >
        <button
          type="button"
          onClick={() => setSidebarCollapsed((v) => !v)}
          className="absolute top-1/2 right-0 z-30 hidden h-7 w-7 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border bg-white shadow-sm transition hover:bg-[var(--uk-green-soft)] md:inline-flex"
          style={{ borderColor: "var(--uk-line)", color: "var(--uk-muted)" }}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!sidebarCollapsed}
        >
          {sidebarCollapsed ? (
            <IconChevronRight size={14} />
          ) : (
            <IconChevronLeft size={14} />
          )}
        </button>
        <div
          className={`flex items-center pb-6 ${
            sidebarCollapsed ? "justify-center" : "gap-2.5 px-2"
          }`}
        >
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-xs font-bold text-white"
            style={{ background: "var(--uk-green)" }}
            title={MAY_DAY_INDIA_BRAND}
          >
            MD
          </span>
          {!sidebarCollapsed ? (
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold tracking-tight">{MAY_DAY_INDIA_BRAND}</p>
              <p className="text-[11px]" style={{ color: "var(--uk-muted)" }}>
                Bookings
              </p>
            </div>
          ) : null}
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto" aria-label={MAY_DAY_INDIA_BRAND}>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                title={item.label}
                className={`flex items-center rounded-[11px] text-sm font-medium transition-colors ${
                  sidebarCollapsed
                    ? "justify-center px-0 py-2.5"
                    : "gap-2.5 px-3 py-2.5 text-left"
                }`}
                style={{
                  background: item.active ? "var(--uk-green-soft)" : "transparent",
                  color: item.active ? "var(--uk-green)" : "var(--uk-ink)",
                }}
              >
                <Icon size={17} />
                {!sidebarCollapsed ? item.label : null}
              </button>
            );
          })}
          <div className="mt-auto pt-4">
            <button
              type="button"
              onClick={() => (onOpenProfile ? onOpenProfile() : onBack())}
              title="Settings"
              className={`flex w-full items-center rounded-[11px] text-sm font-medium transition-colors hover:bg-white ${
                sidebarCollapsed
                  ? "justify-center px-0 py-2.5"
                  : "gap-2.5 px-3 py-2.5 text-left"
              }`}
              style={{ color: "var(--uk-muted)" }}
            >
              <IconSettings size={17} />
              {!sidebarCollapsed ? "Settings" : null}
            </button>
            <div className="mt-3">
              {accountProfile && onOpenProfile && onOpenActivity && onOpenUsers && onOpenSafety && onSignOut ? (
                <AccountMenu
                  variant="sidebar"
                  sidebarCollapsed={sidebarCollapsed}
                  profile={accountProfile}
                  isBoss={isBoss}
                  notifications={notifications}
                  displayName={profileName}
                  displayRole={profileRole}
                  onOpenProfile={onOpenProfile}
                  onOpenActivity={onOpenActivity}
                  onOpenUsers={onOpenUsers}
                  onOpenSafety={onOpenSafety}
                  onSignOut={onSignOut}
                />
              ) : null}
            </div>
          </div>
        </nav>
      </aside>

      <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-5 sm:px-6">
      <header className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="mb-2 inline-flex items-center gap-1 text-sm font-medium md:hidden"
              style={{ color: "var(--uk-green)" }}
            >
              ← Cash Book
            </button>
            <h2
              className="text-[1.65rem] font-semibold tracking-tight sm:text-[1.85rem]"
              style={{ color: "var(--uk-ink)" }}
            >
              {page === "dashboard" && isBoss
                ? "Dashboard"
                : page === "customers"
                  ? "Customers"
                  : page === "registration"
                    ? "Registration Calculator"
                    : page === "payment-search"
                      ? "Payment Search"
                      : page === "projects"
                        ? "Project Management"
                        : page === "reports"
                          ? "Reports"
                          : UK_SQUARE_TITLE}
            </h2>
            {page === "dashboard" && isBoss ? (
              <p className="mt-1 text-sm" style={{ color: "var(--uk-muted)" }}>
                All layouts from CDR — available, pending, and booked.
              </p>
            ) : null}
            {page === "main" ? (
            <p className="mt-1 text-sm tabular-nums" style={{ color: "var(--uk-muted)" }}>
              {filtersActive || query.trim()
                ? `${rows.length} of ${agreementSiteTotal} sites shown`
                : `Total sites · ${agreementSiteTotal}`}
              {pendingCount > 0
                ? ` · ${pendingCount} awaiting Boss approval`
                : ""}
            </p>
            ) : null}
            {loadError ? (
              <p className="mt-2 text-sm" style={{ color: "var(--danger)" }} role="alert">
                Could not load saved bookings: {loadError}
              </p>
            ) : null}
          </div>
        </div>

        {page === "main" ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {(
              [
                {
                  label: "Agreement",
                  value: `${agreementDoneCount} / ${agreementSiteTotal}`,
                  hint: `${agreementProgressPct}%`,
                  icon: IconLayers,
                  ring: true,
                },
                {
                  label: "Total Booking",
                  value: formatInr(sheetTotals.others),
                  hint: "Total cash on sheet",
                  icon: IconLayers,
                  ring: false,
                },
                {
                  label: "Total Cash",
                  value: formatInr(sheetTotals.kantha),
                  hint: "Mr. D Kantha (W)",
                  icon: IconWallet,
                  ring: false,
                },
                {
                  label: "Clients",
                  value: String(agreementSiteTotal),
                  hint: "Active sheet",
                  icon: IconUsers,
                  ring: false,
                },
              ] as const
            ).map((card) => {
              const Icon = card.icon;
              const r = 18;
              const c = 2 * Math.PI * r;
              const dash = (agreementProgressPct / 100) * c;
              return (
                <div key={card.label} className="uk-card flex items-center gap-3 px-4 py-4">
                  {card.ring ? (
                    <div className="relative h-12 w-12 shrink-0">
                      <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
                        <circle
                          cx="24"
                          cy="24"
                          r={r}
                          fill="none"
                          stroke="var(--bg-deep)"
                          strokeWidth="4"
                        />
                        <circle
                          cx="24"
                          cy="24"
                          r={r}
                          fill="none"
                          stroke="var(--uk-green)"
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={`${dash} ${c - dash}`}
                          transform="rotate(-90 24 24)"
                        />
                      </svg>
                      <span
                        className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold tabular-nums"
                        style={{ color: "var(--uk-green)" }}
                      >
                        {agreementProgressPct}%
                      </span>
                    </div>
                  ) : (
                    <span
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px]"
                      style={{ background: "var(--uk-green-soft)", color: "var(--uk-green)" }}
                    >
                      <Icon size={18} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium" style={{ color: "var(--uk-muted)" }}>
                      {card.label}
                    </p>
                    <p className="mt-0.5 truncate text-lg font-semibold tabular-nums tracking-tight">
                      {card.value}
                    </p>
                    <p className="text-[11px]" style={{ color: "var(--uk-muted)" }}>
                      {card.hint}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {page === "reports" ? (
          <div className="space-y-4 pt-1">
            {isBoss ? <RealtorReportPanel bookings={allBookings} /> : null}
            <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
              Snapshot of agreement, Katha, registration, and cash attention.
            </p>

            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  {
                    label: "Agreement",
                    value: `${agreementDoneCount}/${agreementSiteTotal}`,
                    hint: `Not done ${agreementNotDoneCount}${
                      agreementPendingCount > 0
                        ? ` · Pending ${agreementPendingCount}`
                        : ""
                    }${
                      agreementCancelledCount > 0
                        ? ` · Cancelled ${agreementCancelledCount}`
                        : ""
                    }`,
                    done: agreementDoneCount,
                    total: agreementSiteTotal,
                  },
                  {
                    label: "Katha",
                    value: `${kathaReceivedCount}/${agreementSiteTotal}`,
                    hint: `Not received ${Math.max(0, agreementSiteTotal - kathaReceivedCount)}`,
                    done: kathaReceivedCount,
                    total: agreementSiteTotal,
                  },
                  {
                    label: "Reg",
                    value: `${regDoneCount}/${agreementSiteTotal}`,
                    hint:
                      overdueRegCount > 0
                        ? `${overdueRegCount} past ${AGREEMENT_LIFE_DAYS}-day window`
                        : `Within ${AGREEMENT_LIFE_DAYS}-day window`,
                    done: regDoneCount,
                    total: agreementSiteTotal,
                  },
                ] as const
              ).map((card) => {
                const pct =
                  card.total > 0
                    ? Math.min(100, Math.round((card.done / card.total) * 100))
                    : 0;
                return (
                  <div
                    key={card.label}
                    className="uk-card px-3.5 py-3"
                  >
                    <p
                      className="text-[11px] font-medium uppercase tracking-wide"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {card.label}
                    </p>
                    <p
                      className="mt-1 text-2xl font-semibold tabular-nums"
                      style={{ fontFamily: "var(--font-display)", color: "var(--ink)" }}
                    >
                      {card.value}
                    </p>
                    <div
                      className="mt-2 h-1 overflow-hidden rounded-full"
                      style={{ background: "var(--bg-deep)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, background: "var(--accent)" }}
                      />
                    </div>
                    <p className="mt-2 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      {card.hint}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ["To AS Booking", totals.booking],
                  ["Mr. D Kantha (W)", totals.kantha],
                  ["D KANTHA Cash", totals.dKanthaCash],
                  ["BSP Excess Cash", totals.bsp],
                  ["Reg cash", totals.reg],
                ] as const
              ).map(([label, amount]) => (
                <div
                  key={label}
                  className="rounded-xl border px-3.5 py-3"
                  style={{ borderColor: "var(--line)", background: "var(--panel)" }}
                >
                  <p
                    className="text-[11px] font-medium uppercase tracking-wide"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {label}
                  </p>
                  <p
                    className="mt-1 text-lg font-semibold tabular-nums"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {formatInr(amount)}
                  </p>
                </div>
              ))}
            </div>

            <div
              className="rounded-xl border px-3.5 py-3"
              style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            >
              <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
                Needs attention
              </p>
              <ul className="mt-2 space-y-1.5 text-sm" style={{ color: "var(--ink-muted)" }}>
                <li>
                  Cash allocation ·{" "}
                  <span
                    className="font-semibold tabular-nums"
                    style={{
                      color:
                        unallocatedCashRows.length > 0
                          ? "var(--danger)"
                          : "var(--accent)",
                    }}
                  >
                    {unallocatedCashRows.length} site
                    {unallocatedCashRows.length === 1 ? "" : "s"}
                  </span>
                </li>
                <li>
                  Reg window overdue ·{" "}
                  <span
                    className="font-semibold tabular-nums"
                    style={{
                      color: overdueRegCount > 0 ? "var(--danger)" : "var(--accent)",
                    }}
                  >
                    {overdueRegCount} site{overdueRegCount === 1 ? "" : "s"}
                  </span>
                </li>
                <li>
                  Bookings awaiting Boss ·{" "}
                  <span className="font-semibold tabular-nums" style={{ color: "var(--ink)" }}>
                    {pendingCount}
                  </span>
                </li>
                <li>
                  Advances posted ·{" "}
                  <span className="font-semibold tabular-nums" style={{ color: "var(--ink)" }}>
                    {formatInr(advanceTotals.all)}
                  </span>
                </li>
              </ul>
              {unallocatedCashRows.length > 0 ? (
                <p className="mt-3 text-sm" style={{ color: "var(--ink)" }}>
                  Open from Main:{" "}
                  {unallocatedCashRows.slice(0, 12).map((r, i) => (
                    <span key={`rep-unalloc-${r.slNo}`}>
                      {i > 0 ? ", " : null}
                      <button
                        type="button"
                        onClick={() => setDetail(r)}
                        className="font-semibold underline underline-offset-2"
                        style={{ color: "var(--accent)" }}
                      >
                        Site {r.siteNo || r.slNo}
                      </button>
                    </span>
                  ))}
                  {unallocatedCashRows.length > 12
                    ? ` · +${unallocatedCashRows.length - 12} more`
                    : null}
                </p>
              ) : null}
              {overdueRegCount > 0 ? (
                <p className="mt-2 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  Overdue = Agreement done + {AGREEMENT_LIFE_DAYS} days passed and Reg still open.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {page === "customers" && isBoss ? (
          <UkCustomersPanel
            rows={allBookings
              .filter((b) => b.clientName.trim())
              .map((b) => ({
                projectName: UK_SQUARE_TITLE,
                siteNo: b.siteNo,
                clientName: b.clientName,
                phone: b.phone,
                facing: b.facing,
                sqft: b.sqft,
                price: b.price,
                status: b.status,
              }))}
          />
        ) : null}

        {page === "registration" ? (
          <RegistrationCalculatorPanel
            isBoss={isBoss}
            bookings={allBookings.map((b) => ({
              siteNo: b.siteNo,
              clientName: b.clientName,
              facing: b.facing,
              sqft: b.sqft,
              price: b.price,
              srValue: b.srValue,
            }))}
          />
        ) : null}

        {page === "payment-search" ? (
          <CustomerPaymentSearchPanel
            bookings={allBookings.map((b) => ({
              slNo: b.slNo,
              siteNo: b.siteNo,
              clientName: b.clientName,
              dob: b.dob,
              sqft: b.sqft,
              price: b.price,
              srValue: b.srValue,
              toAsBooking: b.toAsBooking,
              others: b.others,
              mrDKantha: b.mrDKantha,
              dKantha: b.dKantha,
            }))}
          />
        ) : null}

        {page === "projects" && isBoss ? <ProjectManagementPanel /> : null}

        {page === "dashboard" && isBoss ? (
          <UkSquareDashboardPanel
            sites={cdrSites}
            bookings={allBookings}
            agreements={agreements}
          />
        ) : null}

        {page === "main" ? (
        <>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <label className="relative min-w-[min(100%,16rem)] flex-1 max-w-xl">
              <span className="sr-only">Search bookings</span>
              <span
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: "var(--uk-muted)" }}
              >
                <IconSearch size={16} />
              </span>
              <input
                id="uk-square-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Client, site, realtor…"
                className="h-11 w-full rounded-[12px] border bg-white py-2 pl-10 pr-3 text-sm outline-none transition focus:ring-2 focus:ring-[color-mix(in_srgb,var(--uk-green)_25%,transparent)]"
                style={{
                  borderColor: "var(--uk-line)",
                  color: "var(--uk-ink)",
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => setShowTotals((v) => !v)}
              className={toolBtnClass}
              style={{
                borderColor: showTotals ? "var(--uk-green)" : "var(--uk-line)",
                background: showTotals ? "var(--uk-green-soft)" : "white",
                color: "var(--uk-ink)",
              }}
              aria-pressed={showTotals}
              title={showTotals ? "Hide money totals" : "Show money totals"}
            >
              <IconEye size={17} />
              <span className="hidden sm:inline">Columns</span>
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setStageFiltersOpen(false);
                  setFiltersOpen((o) => !o);
                }}
                className={toolBtnClass}
                style={{
                  borderColor:
                    facingFilter || realtorFilter || siteFilter || filtersOpen
                      ? "var(--accent)"
                      : "var(--line)",
                  background:
                    facingFilter || realtorFilter || siteFilter || filtersOpen
                      ? "var(--accent-soft)"
                      : "var(--panel)",
                  color: "var(--ink)",
                }}
                aria-expanded={filtersOpen}
              >
                <IconFilter size={16} />
                Filters
                {facingFilter || realtorFilter || siteFilter ? " · on" : ""}
              </button>
              {filtersOpen ? (
                <div
                  className="absolute left-0 z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-xl border p-4 shadow-[var(--shadow)] sm:left-auto sm:right-0"
                  style={{ borderColor: "var(--line)", background: "var(--panel)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">Filter bookings</p>
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="text-xs font-semibold"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-3 flex flex-col gap-3">
                    <label
                      className="flex flex-col gap-1.5 text-xs font-medium"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      Facing
                      <select
                        value={facingFilter}
                        onChange={(e) => setFacingFilter(e.target.value)}
                        className="h-10 rounded-lg border px-3 text-sm"
                        style={{
                          borderColor: "var(--line)",
                          background: "#fff",
                          color: "var(--ink)",
                        }}
                      >
                        <option value="">All facings</option>
                        {facingOptions.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label
                      className="flex flex-col gap-1.5 text-xs font-medium"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      Realtor
                      <select
                        value={realtorFilter}
                        onChange={(e) => setRealtorFilter(e.target.value)}
                        className="h-10 rounded-lg border px-3 text-sm"
                        style={{
                          borderColor: "var(--line)",
                          background: "#fff",
                          color: "var(--ink)",
                        }}
                      >
                        <option value="">All realtors</option>
                        {realtorOptions.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label
                      className="flex flex-col gap-1.5 text-xs font-medium"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      Site
                      <select
                        value={siteFilter}
                        onChange={(e) => setSiteFilter(e.target.value)}
                        className="h-10 rounded-lg border px-3 text-sm"
                        style={{
                          borderColor: "var(--line)",
                          background: "#fff",
                          color: "var(--ink)",
                        }}
                      >
                        <option value="">All sites</option>
                        {siteOptions.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFacingFilter("");
                        setRealtorFilter("");
                        setSiteFilter("");
                      }}
                      disabled={!facingFilter && !realtorFilter && !siteFilter}
                      className="h-10 rounded-lg border px-3 text-sm font-semibold disabled:opacity-50"
                      style={{ borderColor: "var(--line)", background: "#fff" }}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="h-10 rounded-lg px-3 text-sm font-semibold text-white"
                      style={{ background: "var(--accent)" }}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setFiltersOpen(false);
                  setStageFiltersOpen((o) => !o);
                }}
                className={toolBtnClass}
                style={{
                  borderColor: stageFilter || stageFiltersOpen ? "var(--accent)" : "var(--line)",
                  background:
                    stageFilter || stageFiltersOpen ? "var(--accent-soft)" : "var(--panel)",
                  color: "var(--ink)",
                }}
                aria-expanded={stageFiltersOpen}
                title="Filter by Agreement, Katha, Reg, or Cancelled"
              >
                Status
                {stageFilter
                  ? ` · ${stageFilterOptions.find((o) => o.key === stageFilter)?.label ?? "on"}`
                  : ""}
              </button>
              {stageFiltersOpen ? (
                <div
                  className="absolute left-0 z-30 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-xl border p-3 shadow-[var(--shadow)] sm:left-auto sm:right-0"
                  style={{ borderColor: "var(--line)", background: "var(--panel)" }}
                >
                  <div className="flex items-center justify-between gap-2 px-1 pb-2">
                    <p className="text-sm font-semibold">Stage status</p>
                    <button
                      type="button"
                      onClick={() => setStageFiltersOpen(false)}
                      className="text-xs font-semibold"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      Close
                    </button>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStageFilter(null);
                        setStageFiltersOpen(false);
                      }}
                      className="rounded-lg px-3 py-2 text-left text-sm font-medium transition hover:bg-[var(--accent-soft)]"
                      style={{
                        color: stageFilter == null ? "var(--accent)" : "var(--ink)",
                        background: stageFilter == null ? "var(--accent-soft)" : undefined,
                      }}
                    >
                      All sites
                    </button>
                    {stageFilterOptions.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setStageFilter((prev) => (prev === opt.key ? null : opt.key));
                          setStageFiltersOpen(false);
                        }}
                        className="rounded-lg px-3 py-2 text-left text-sm font-medium transition hover:bg-[var(--accent-soft)]"
                        style={{
                          color: stageFilter === opt.key ? "var(--accent)" : "var(--ink)",
                          background:
                            stageFilter === opt.key ? "var(--accent-soft)" : undefined,
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canAdd ? (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setShowAdvance(false);
                  setShowAdd(true);
                }}
                className={primaryBtnClass}
                style={{ background: "var(--uk-green)" }}
              >
                <IconPlus size={16} />
                Add Booking
              </button>
            ) : null}
            {canAdd || isBoss ? (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setShowAdd(false);
                  setShowAdvance(true);
                }}
                className={toolBtnClass}
                style={{
                  borderColor: "var(--uk-line)",
                  background: "white",
                  color: "var(--uk-ink)",
                }}
              >
                Advance
              </button>
            ) : null}
          </div>
        </div>

        <div
          className="uk-card flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:gap-5"
          title={`Agreement done ${agreementDoneCount} of ${agreementSiteTotal} sites. Not done ${agreementNotDoneCount}${agreementCancelledCount > 0 ? ` · Cancelled ${agreementCancelledCount}` : ""}${agreementPendingCount > 0 ? ` · Pending ${agreementPendingCount}` : ""} · Katha received ${kathaReceivedCount}`}
        >
          <div className="flex min-w-[9.5rem] items-baseline justify-between gap-3 sm:justify-start sm:gap-2">
            <span className="text-xs font-semibold" style={{ color: "var(--uk-muted)" }}>
              Agreement
            </span>
            <span className="text-sm font-semibold tabular-nums">
              {agreementDoneCount}
              <span style={{ color: "var(--uk-muted)" }}>/{agreementSiteTotal}</span>
            </span>
          </div>
          <div
            className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full"
            style={{ background: "var(--bg-deep)" }}
            role="progressbar"
            aria-valuenow={agreementDoneCount}
            aria-valuemin={0}
            aria-valuemax={agreementSiteTotal}
            aria-label="Agreement done progress"
          >
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{
                width: `${agreementProgressPct}%`,
                background: "var(--uk-green)",
              }}
            />
          </div>
          <p
            className="shrink-0 text-xs tabular-nums sm:text-right"
            style={{ color: "var(--uk-muted)" }}
          >
            Not done {agreementNotDoneCount}
            {agreementCancelledCount > 0 ? ` · Cancelled ${agreementCancelledCount}` : ""}
            {agreementPendingCount > 0 ? ` · Pending ${agreementPendingCount}` : ""}
            {` · Katha ${kathaReceivedCount}`}
          </p>
        </div>
        </>
        ) : null}
      </header>

      {page === "main" && unallocatedCashRows.length > 0 ? (
        <div
          className="flex gap-3 rounded-xl border px-4 py-3"
          style={{
            borderColor: "color-mix(in srgb, var(--danger) 35%, var(--line))",
            background: "var(--danger-soft)",
            color: "var(--ink)",
          }}
          role="alert"
        >
          <span
            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
            style={{ background: "var(--danger)" }}
            aria-hidden="true"
          >
            !
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold" style={{ color: "var(--danger)" }}>
              {unallocatedCashRows.length} site
              {unallocatedCashRows.length === 1 ? " needs" : "s need"} cash allocation
            </p>
            <p className="mt-0.5 text-sm" style={{ color: "var(--ink)" }}>
              BSP Excess Cash must equal Total Cash − D KANTHA Cash —{" "}
              {unallocatedCashRows.map((r, i) => (
                <span key={`unalloc-${r.slNo}`}>
                  {i > 0 ? ", " : null}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSlNo(null);
                      setDetail(r);
                    }}
                    className="font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    style={{ color: "var(--accent)" }}
                    title={`Open Site ${r.siteNo || r.slNo}`}
                  >
                    Site {r.siteNo || r.slNo}
                  </button>
                </span>
              ))}
              . Open a site to fix Total Cash / D KANTHA Cash.
            </p>
          </div>
        </div>
      ) : null}

      {page === "main" && showTotals ? (
        <div className="grid gap-2.5 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
          <div
            className={metricCardClass}
            style={{ borderColor: "var(--line)", background: "var(--panel)" }}
          >
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Sites
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums" style={{ fontFamily: "var(--font-display)" }}>
              {rows.length}
            </p>
          </div>
          <div
            className={metricCardClass}
            style={{ borderColor: "var(--line)", background: "var(--panel)" }}
          >
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              To AS Booking
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums" style={{ fontFamily: "var(--font-display)" }}>
              {formatInr(totals.booking)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleAmountFilter("kantha")}
            className={`${metricCardClass} transition-[border-color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]`}
            style={{
              borderColor: amountFilter === "kantha" ? "var(--accent)" : "var(--line)",
              background: amountFilter === "kantha" ? "var(--accent-soft)" : "var(--panel)",
            }}
            aria-pressed={amountFilter === "kantha"}
            title="Show only rows with a Mr. D Kantha (W) amount"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Mr. D Kantha (W)
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums" style={{ fontFamily: "var(--font-display)" }}>
              {formatInr(totals.kantha)}
            </p>
            <p className="mt-1 text-[11px] font-medium" style={{ color: "var(--accent)" }}>
              {amountFilter === "kantha" ? "Filter on · click to clear" : "Click to filter"}
            </p>
          </button>
          <div
            className={metricCardClass}
            style={{ borderColor: "var(--line)", background: "var(--panel)" }}
          >
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Total received
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums" style={{ fontFamily: "var(--font-display)" }}>
              {formatInr(totals.total)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleAmountFilter("kanthaCash")}
            className={`${metricCardClass} transition-[border-color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]`}
            style={{
              borderColor: amountFilter === "kanthaCash" ? "var(--accent)" : "var(--line)",
              background: amountFilter === "kanthaCash" ? "var(--accent-soft)" : "var(--panel)",
            }}
            aria-pressed={amountFilter === "kanthaCash"}
            title="Show only rows with a D KANTHA Cash amount"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              D KANTHA Cash
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums" style={{ fontFamily: "var(--font-display)" }}>
              {formatInr(totals.dKanthaCash)}
            </p>
            <p className="mt-1 text-[11px] font-medium" style={{ color: "var(--accent)" }}>
              {amountFilter === "kanthaCash" ? "Filter on · click to clear" : "Click to filter"}
            </p>
          </button>
          <button
            type="button"
            onClick={() => toggleAmountFilter("bsp")}
            className={`${metricCardClass} transition-[border-color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]`}
            style={{
              borderColor: amountFilter === "bsp" ? "var(--accent)" : "var(--line)",
              background: amountFilter === "bsp" ? "var(--accent-soft)" : "var(--panel)",
            }}
            aria-pressed={amountFilter === "bsp"}
            title="Show only rows with a BSP Excess Cash amount"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              BSP Excess Cash
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums" style={{ fontFamily: "var(--font-display)" }}>
              {formatInr(totals.bsp)}
            </p>
            <p className="mt-1 text-[11px] font-medium" style={{ color: "var(--accent)" }}>
              {amountFilter === "bsp" ? "Filter on · click to clear" : "Click to filter"}
            </p>
          </button>
          <button
            type="button"
            onClick={() => toggleAmountFilter("reg")}
            className={`${metricCardClass} transition-[border-color,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]`}
            style={{
              borderColor: amountFilter === "reg" ? "var(--accent)" : "var(--line)",
              background: amountFilter === "reg" ? "var(--accent-soft)" : "var(--panel)",
            }}
            aria-pressed={amountFilter === "reg"}
            title="Show only rows with Reg cash"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
              Reg cash + W
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums" style={{ fontFamily: "var(--font-display)" }}>
              {formatInr(totals.reg)}
            </p>
            <p className="mt-1 text-[11px] font-medium" style={{ color: "var(--accent)" }}>
              {amountFilter === "reg" ? "Filter on · click to clear" : "Click to filter"}
            </p>
          </button>
        </div>
      ) : null}

      {page === "main" ? (
      <div className="uk-card overflow-hidden">
        <div className="max-h-[min(70vh,52rem)] overflow-auto">
          <table className="uk-table min-w-full text-left text-sm">
            <thead
              className="sticky top-0 z-20 border-b"
              style={{
                borderColor: "var(--uk-line)",
                backdropFilter: "blur(10px)",
              }}
            >
              <tr>
                <th className="px-3 py-3.5 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Sl No.
                </th>
                <th className="px-3 py-3.5 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  DOB
                </th>
                <th className="uk-square-sticky-client px-3 py-3.5 text-[11px] font-semibold uppercase tracking-wide">
                  Client Name
                </th>
                <th className="px-3 py-3.5 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Site No.
                </th>
                <th className="px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Sqft
                </th>
                <th className="px-3 py-3.5 text-[11px] font-semibold uppercase tracking-wide">
                  Realtors
                </th>
                <th className="px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  To AS
                  <br />
                  Booking
                </th>
                <th className="px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Total Cash
                </th>
                <th className="px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Mr. D Kantha (W)
                </th>
                <th className="px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  D KANTHA Cash
                </th>
                <th className="px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  BSP Excess Cash
                </th>
                <th className="px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Total without AS
                </th>
                <th className="px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Reg cash + W
                </th>
                {showActions ? (
                  <th className="px-3 py-3.5 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={showActions ? 14 : 13}
                    className="px-6 py-14 text-center"
                  >
                    <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
                      No bookings match
                    </p>
                    <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
                      Try a different search, or clear filters to see all sites.
                    </p>
                    {filtersActive || query.trim() ? (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          clearFilters();
                        }}
                        className="mt-4 inline-flex h-10 items-center rounded-lg border px-3 text-sm font-semibold"
                        style={{
                          borderColor: "var(--line)",
                          background: "var(--panel)",
                          color: "var(--accent)",
                        }}
                      >
                        Clear search and filters
                      </button>
                    ) : null}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const payPending = paymentSums.get(row.slNo)?.pendingCount ?? 0;
                  const agree = agreements.get(row.slNo);
                  const agreementDone = agree?.status === "approved";
                  const cancelled = agree?.status === "cancelled";
                  const kathaDone = Boolean(agree?.kathaReceived);
                  const regDone = Boolean(agree?.registeredOn);
                  const statusTitle = cancelled
                    ? "Cancelled"
                    : [
                        agreementDone ? "Agreement done" : "Agreement not done",
                        kathaDone ? "Katha received" : "Katha not received",
                        regDone ? "Reg done" : "Reg not done",
                      ].join(" · ");
                  const rowTitle =
                    payPending > 0
                      ? `${statusTitle} · ${payPending} payment line${payPending === 1 ? "" : "s"} awaiting Boss approval`
                      : statusTitle;
                  return (
                  <tr
                    key={`site-${row.siteNo || "x"}-${row.slNo}`}
                    className="border-t cursor-pointer"
                    style={{
                      borderColor: "var(--uk-line)",
                      background: payPending > 0
                        ? "var(--warn-soft)"
                        : cancelled
                          ? "var(--danger-soft)"
                          : regDone
                            ? "var(--uk-green-soft)"
                            : "var(--uk-card)",
                    }}
                    onClick={() => {
                      setMenuSlNo(null);
                      setDetail(row);
                    }}
                    title={rowTitle}
                  >
                    <td className="px-3 py-3.5 tabular-nums whitespace-nowrap">{row.slNo}</td>
                    <td className="px-3 py-3.5 whitespace-nowrap" style={{ color: "var(--uk-muted)" }}>
                      {row.dob || "—"}
                    </td>
                    <td
                      className="uk-square-sticky-client px-3 py-3.5 font-medium whitespace-pre-line"
                      title={rowTitle}
                    >
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          title="View customer info"
                          className="text-left underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                          style={{ color: "var(--accent)" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuSlNo(null);
                            setCustomerInfo(row);
                          }}
                        >
                          {row.clientName}
                        </button>
                        {row.status === "pending" ? (
                          <span
                            className="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                            style={{ color: "var(--warn)", background: "var(--warn-soft)" }}
                          >
                            Pending
                          </span>
                        ) : null}
                        {payPending > 0 ? (
                          <span
                            className="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                            style={{ color: "var(--warn)", background: "var(--panel)" }}
                          >
                            {payPending} to approve
                          </span>
                        ) : null}
                        {regDone && !cancelled ? (
                          <span
                            className="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                            style={{ color: "var(--accent)", background: "var(--panel)" }}
                          >
                            Reg
                          </span>
                        ) : null}
                        {cancelled ? (
                          <span
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ background: "var(--danger)" }}
                            title={statusTitle}
                            aria-label="Cancelled"
                          />
                        ) : (
                          <span
                            className="inline-flex items-center gap-1"
                            title={statusTitle}
                            aria-label={statusTitle}
                          >
                            {(
                              [
                                { done: agreementDone, short: "A" },
                                { done: kathaDone, short: "K" },
                                { done: regDone, short: "R" },
                              ] as const
                            ).map((step) => (
                              <span
                                key={step.short}
                                className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{
                                  background: step.done
                                    ? "var(--accent)"
                                    : "var(--line)",
                                  boxShadow: step.done
                                    ? "0 0 0 1px color-mix(in srgb, var(--accent) 35%, transparent)"
                                    : undefined,
                                }}
                              />
                            ))}
                          </span>
                        )}
                      </span>
                    </td>
                    <td
                      className="px-3 py-3.5 whitespace-nowrap font-semibold"
                      style={regDone && !cancelled ? { color: "var(--uk-green)" } : undefined}
                    >
                      {row.siteNo || "—"}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap">
                      {row.sqft == null
                        ? "—"
                        : new Intl.NumberFormat("en-IN", {
                            maximumFractionDigits: 0,
                          }).format(row.sqft)}
                    </td>
                    <td className="px-3 py-3.5">{row.realtors || "—"}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap">
                      {formatInr(row.toAsBooking)}
                    </td>
                    <td
                      className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap"
                      style={
                        isTotalCashUnallocated(row.others, row.dKantha, row.bsp, row.regAmount)
                          ? { color: "var(--danger)", fontWeight: 600 }
                          : undefined
                      }
                      title={
                        isTotalCashUnallocated(
                          row.others,
                          row.dKantha,
                          row.bsp,
                          row.regAmount,
                        )
                          ? "BSP Excess Cash must equal Total Cash − D KANTHA Cash"
                          : undefined
                      }
                    >
                      {formatInr(row.others)}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap">
                      {formatInr(row.mrDKantha)}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap">
                      {formatInr(row.dKantha)}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap">
                      {formatInr(row.bsp)}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums font-medium whitespace-nowrap">
                      {formatInr(row.total)}
                    </td>
                    <td
                      className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap"
                      style={row.regPending ? { color: "var(--warn)", fontWeight: 600 } : undefined}
                      title={
                        row.regPending
                          ? "Accounts entry awaiting Boss approval"
                          : undefined
                      }
                    >
                      {formatInr(
                        row.regAmount != null || row.regPending != null
                          ? (row.regAmount ?? 0) + (row.regPending ?? 0)
                          : null,
                      )}
                    </td>
                    {showActions ? (
                      <td
                        className="relative px-3 py-3.5 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div
                          className="relative inline-block"
                          ref={menuSlNo === row.slNo ? menuRef : undefined}
                        >
                          <button
                            type="button"
                            disabled={busy}
                            aria-label={`Actions for site ${row.siteNo || row.slNo}`}
                            aria-haspopup="menu"
                            aria-expanded={menuSlNo === row.slNo}
                            onClick={() =>
                              setMenuSlNo((prev) => (prev === row.slNo ? null : row.slNo))
                            }
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150 disabled:opacity-50 hover:bg-[var(--bg-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                            style={{
                              borderColor: "var(--line)",
                              background: "var(--panel)",
                              color: "var(--ink-muted)",
                            }}
                          >
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                            </svg>
                          </button>
                          {menuSlNo === row.slNo ? (
                            <div
                              role="menu"
                              className="absolute right-0 z-40 mt-1 min-w-[9rem] overflow-hidden rounded-lg border shadow-[var(--shadow)]"
                              style={{
                                borderColor: "var(--line)",
                                background: "var(--panel)",
                              }}
                            >
                              {row.status === "pending" && isBoss && row.dbId ? (
                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled={busy}
                                  onClick={() => void handleApproveBooking(row)}
                                  className="block w-full px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--accent-soft)] disabled:opacity-50"
                                  style={{ color: "var(--accent)" }}
                                >
                                  Approve
                                </button>
                              ) : null}
                              <button
                                type="button"
                                role="menuitem"
                                disabled={busy}
                                onClick={() => openEdit(row)}
                                className="block w-full px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--accent-soft)] disabled:opacity-50"
                              >
                                Edit
                              </button>
                              {canDelete ? (
                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled={busy}
                                  onClick={() => void handleDelete(row)}
                                  className="block w-full px-3 py-2 text-left text-sm font-semibold disabled:opacity-50"
                                  style={{ color: "var(--danger)" }}
                                >
                                  {deletingSlNo === row.slNo ? "Deleting…" : "Delete"}
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                  );
                })
              )}
            </tbody>
            {rows.length > 0 ? (
              <tfoot
                className="sticky bottom-0 z-20"
                style={{
                  background: "var(--uk-green-soft)",
                  color: "var(--uk-ink)",
                  boxShadow: "0 -6px 16px rgba(29,29,31,0.06)",
                }}
              >
                <tr className="border-t" style={{ borderColor: "var(--uk-line)" }}>
                  <td
                    colSpan={4}
                    className="uk-square-sticky-client px-3 py-3 text-right text-sm font-semibold whitespace-nowrap"
                    style={{ background: "var(--uk-green-soft)" }}
                  >
                    Total
                  </td>
                  <td className="px-3 py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                    {new Intl.NumberFormat("en-IN", {
                      maximumFractionDigits: 0,
                    }).format(sheetTotals.sqft)}
                  </td>
                  <td className="px-3 py-3" />
                  <td className="px-3 py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                    {formatInr(sheetTotals.booking)}
                  </td>
                  <td className="px-3 py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                    {formatInr(sheetTotals.others)}
                  </td>
                  <td className="px-3 py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                    {formatInr(sheetTotals.kantha)}
                  </td>
                  <td
                    className="px-3 py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap"
                    title="Sum of site D KANTHA Cash (excludes Advance)"
                  >
                    {formatInr(sheetTotals.dKanthaCash)}
                  </td>
                  <td className="px-3 py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                    {formatInr(sheetTotals.bsp)}
                  </td>
                  <td className="px-3 py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                    {formatInr(sheetTotals.total)}
                  </td>
                  <td className="px-3 py-3 text-right text-sm font-semibold tabular-nums whitespace-nowrap">
                    {formatInr(sheetTotals.reg)}
                  </td>
                  {showActions ? <td className="px-3 py-3" /> : null}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </div>
      ) : null}

      {customerInfo ? (
        <UkSquareCustomerModal
          key={`customer-${customerInfo.slNo}`}
          booking={customerInfo}
          canEdit={canAdd || isBoss}
          busy={busy}
          onClose={() => setCustomerInfo(null)}
          onSave={
            canAdd || isBoss
              ? async ({ phone, birthDate }) => {
                  setBusy(true);
                  try {
                    const {
                      data: { user },
                    } = await supabase.auth.getUser();
                    const status =
                      customerInfo.status === "pending" ? "pending" : "approved";
                    const next: BookingRow = {
                      ...customerInfo,
                      phone,
                      birthDate,
                    };
                    if (customerInfo.dbId) {
                      const { error } = await supabase
                        .from("uk_square_bookings")
                        .update({
                          phone,
                          birth_date: birthDate,
                        })
                        .eq("id", customerInfo.dbId);
                      if (error) throw new Error(error.message);
                    } else {
                      const payload = bookingPayload(
                        next,
                        user?.id ?? null,
                        status,
                      );
                      const { error } = await supabase
                        .from("uk_square_bookings")
                        .insert(payload);
                      if (error) throw new Error(error.message);
                    }
                    await loadBookings();
                    setCustomerInfo(null);
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
        />
      ) : null}

      {(showAdd && canAdd) || editing ? (
        <UkSquareAddModal
          key={editing ? `edit-${editing.slNo}` : "add"}
          nextSlNo={nextSlNo}
          initial={editing}
          busy={busy}
          isBoss={isBoss}
          cdrSites={cdrSites}
          onClose={() => {
            setShowAdd(false);
            setEditing(null);
          }}
          onSave={handleSave}
        />
      ) : null}

      {showAdvance && (canAdd || isBoss) ? (
        <UkSquareAdvanceModal
          bspTotal={sheetTotals.bsp}
          advances={advances}
          siteKanthaCashTotal={sheetTotals.dKanthaCash}
          busy={busy}
          readOnly={!isBoss}
          onClose={() => setShowAdvance(false)}
          onSave={
            isBoss
              ? async (input) => {
                  setBusy(true);
                  try {
                    const { error } = await supabase.rpc(
                      "post_uk_square_global_advance",
                      {
                        p_destination: input.destination,
                        p_entry_date: input.entryDate,
                        p_amount: input.amount,
                        p_note: input.remarks,
                        p_entry_kind: input.entryKind ?? "advance",
                      },
                    );
                    if (error) throw new Error(error.message);
                    await loadBookings();
                    setShowAdvance(false);
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onUpdate={
            isBoss
              ? async (input) => {
                  setBusy(true);
                  try {
                    const { error } = await supabase
                      .from("uk_square_advances")
                      .update({
                        destination:
                          input.entryKind === "refund"
                            ? "d_kantha_cash"
                            : input.destination,
                        entry_date: input.entryDate,
                        amount: input.amount,
                        note: input.remarks,
                        entry_kind: input.entryKind ?? "advance",
                      })
                      .eq("id", input.id);
                    if (error) throw new Error(error.message);
                    await loadBookings();
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
          onDelete={
            isBoss
              ? async (id) => {
                  if (!window.confirm("Delete this advance?")) return;
                  setBusy(true);
                  try {
                    const { error } = await supabase
                      .from("uk_square_advances")
                      .delete()
                      .eq("id", id);
                    if (error) throw new Error(error.message);
                    await loadBookings();
                  } catch (e) {
                    window.alert(
                      e instanceof Error
                        ? e.message
                        : "Could not delete advance.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }
              : undefined
          }
        />
      ) : null}
      </div>
      {detailDrawer}
    </div>
  );
}
