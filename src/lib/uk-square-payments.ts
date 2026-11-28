export type UkSquarePaymentCategory =
  | "as_booking"
  | "total_cash"
  | "d_kantha"
  | "d_kantha_cash"
  | "bsp";

export type UkSquarePaymentEntry = {
  id: string;
  bookingSlNo: number;
  siteNo: string;
  category: UkSquarePaymentCategory;
  entrySlNo: number;
  entryDate: string; // yyyy-mm-dd
  amount: number;
  note: string;
  status: "pending" | "approved";
};

export const UK_SQUARE_PAYMENT_CATEGORIES: {
  key: UkSquarePaymentCategory;
  label: string;
  note: string;
  /** Total Cash is D KANTHA Cash + BSP — not a place to post cash. */
  derived?: boolean;
}[] = [
  {
    key: "as_booking",
    label: "To AS Booking",
    note: "Amount to Alliance Square booking",
  },
  {
    key: "total_cash",
    label: "Total Cash",
    note: "D KANTHA Cash + BSP Excess Cash (derived)",
    derived: true,
  },
  {
    key: "d_kantha",
    label: "Mr. D Kantha (W)",
    note: "Amount to Mr. D Kantha",
  },
  {
    key: "d_kantha_cash",
    label: "D KANTHA Cash",
    note: "D Kantha cash on this site",
  },
  {
    key: "bsp",
    label: "BSP Excess Cash",
    note: "BSP excess cash",
  },
];

/** Heads that accept dated payment lines. */
export const UK_SQUARE_EDITABLE_PAYMENT_CATEGORIES = UK_SQUARE_PAYMENT_CATEGORIES.filter(
  (c) => !c.derived,
);

/** True when Total Cash is not fully sitting in D KANTHA Cash and/or BSP. */
export function isTotalCashUnallocated(
  others: number | null | undefined,
  dKanthaCash: number | null | undefined,
  bsp: number | null | undefined,
): boolean {
  const cash = Number(others) || 0;
  if (cash <= 0) return false;
  const allocated = (Number(dKanthaCash) || 0) + (Number(bsp) || 0);
  return Math.abs(cash - allocated) > 0.5;
}

const AGREEMENT_PART = 250_000;
const AGREEMENT_FULL = 500_000;

/** Registration must happen within this many days of the booking date. */
export const AGREEMENT_LIFE_DAYS = 45;

export type UkSquareAgreementStatus =
  | "pending"
  | "approved"
  | "not_done"
  | "cancelled";

export type AgreementWindow = {
  bookingIso: string;
  deadlineIso: string;
  /** Whole days from today until deadline (negative if past). */
  daysLeft: number;
  overdue: boolean;
};

export type AgreementAmountPath =
  | "split_250"
  | "kantha_500"
  | "kantha_plus_cash_500";

/**
 * Amounts ready for agreement:
 * - Total Cash + Mr. D Kantha (W) ₹2,50,000 each, or
 * - full ₹5,00,000 on Mr. D Kantha (W) alone, or
 * - Mr. D Kantha (W) + D KANTHA Cash together ₹5,00,000
 *   (Kantha may be under ₹2,50,000) — Boss must approve this path.
 */
export function getAgreementAmountPath(
  totalCash: number | null | undefined,
  mrDKantha: number | null | undefined,
  dKanthaCash?: number | null | undefined,
): AgreementAmountPath | null {
  const cash = Number(totalCash) || 0;
  const kantha = Number(mrDKantha) || 0;
  const kanthaCash = Number(dKanthaCash) || 0;

  if (
    Math.abs(cash - AGREEMENT_PART) < 0.5 &&
    Math.abs(kantha - AGREEMENT_PART) < 0.5
  ) {
    return "split_250";
  }
  if (Math.abs(kantha - AGREEMENT_FULL) < 0.5) {
    return "kantha_500";
  }
  // Uneven split: Kantha (W) can be under 2.5L if Cash + Kantha (W) = 5L.
  if (
    Math.abs(kantha + kanthaCash - AGREEMENT_FULL) < 0.5 &&
    kantha + kanthaCash > 0
  ) {
    return "kantha_plus_cash_500";
  }
  return null;
}

export function isAgreementReady(
  totalCash: number | null | undefined,
  mrDKantha: number | null | undefined,
  dKanthaCash?: number | null | undefined,
): boolean {
  return getAgreementAmountPath(totalCash, mrDKantha, dKanthaCash) != null;
}

/** True when readiness comes from Kantha (W) + D KANTHA Cash = 5L (Boss-only). */
export function isBossOnlyAgreementPath(
  totalCash: number | null | undefined,
  mrDKantha: number | null | undefined,
  dKanthaCash?: number | null | undefined,
): boolean {
  return (
    getAgreementAmountPath(totalCash, mrDKantha, dKanthaCash) ===
    "kantha_plus_cash_500"
  );
}

function civilDiffDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  const from = Date.UTC(fy, fm - 1, fd);
  const to = Date.UTC(ty, tm - 1, td);
  return Math.round((to - from) / 86_400_000);
}

function addCivilDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** 45-day registration window starting on the booking DOB. */
export function getAgreementWindow(
  dob: string,
  todayIso?: string,
): AgreementWindow | null {
  const bookingIso = dobToIsoDate(dob);
  if (!bookingIso) return null;
  const today =
    todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
      ? todayIso
      : new Intl.DateTimeFormat("en-CA", {
          timeZone: process.env.NEXT_PUBLIC_CASHBOOK_TIMEZONE ?? "Asia/Kolkata",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());
  const deadlineIso = addCivilDays(bookingIso, AGREEMENT_LIFE_DAYS);
  const daysLeft = civilDiffDays(today, deadlineIso);
  return {
    bookingIso,
    deadlineIso,
    daysLeft,
    overdue: daysLeft < 0,
  };
}

/**
 * Registration date must fall on/after booking DOB and within 45 days.
 * Marking Agreement done is only allowed with a valid registration date
 * (i.e. after the agreement has actually been registered).
 */
export function isValidAgreementRegistrationDate(
  dob: string,
  registeredOn: string,
): boolean {
  const bookingIso = dobToIsoDate(dob);
  if (!bookingIso || !/^\d{4}-\d{2}-\d{2}$/.test(registeredOn.trim())) {
    return false;
  }
  const registered = registeredOn.trim();
  if (registered < bookingIso) return false;
  const deadlineIso = addCivilDays(bookingIso, AGREEMENT_LIFE_DAYS);
  return registered <= deadlineIso;
}

export function categoryMeta(key: UkSquarePaymentCategory) {
  return (
    UK_SQUARE_PAYMENT_CATEGORIES.find((c) => c.key === key) ?? {
      key,
      label: key,
      note: "",
    }
  );
}

/** dd.mm.yyyy / dd/mm/yyyy → yyyy-mm-dd */
export function dobToIsoDate(dob: string): string | null {
  const t = dob.trim();
  if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

export function formatEntryDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "—";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}
