export type UkSquarePaymentCategory =
  | "as_booking"
  | "total_cash"
  | "d_kantha"
  | "d_kantha_cash"
  | "bsp"
  | "reg_cash"
  | "reg_w"
  /** Legacy — migrated to reg_cash. Still accepted when reading old rows. */
  | "reg_amount";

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
  /** Profile id of who added / last posted the line. */
  createdBy: string | null;
};

export const UK_SQUARE_PAYMENT_CATEGORIES: {
  key: UkSquarePaymentCategory;
  label: string;
  note: string;
  /** Derived heads are computed — not a place to post cash. */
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
    note: "Cash received on this site",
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
    note: "Total Cash − D KANTHA Cash",
    derived: true,
  },
  {
    key: "reg_cash",
    label: "Reg cash",
    note: "Registration cash",
  },
];

/** Heads that accept dated payment lines. */
export const UK_SQUARE_EDITABLE_PAYMENT_CATEGORIES = UK_SQUARE_PAYMENT_CATEGORIES.filter(
  (c) => !c.derived,
);

/** True when stored BSP does not equal Total Cash − D KANTHA Cash. */
export function isTotalCashUnallocated(
  others: number | null | undefined,
  dKanthaCash: number | null | undefined,
  bsp: number | null | undefined,
  _regAmount?: number | null,
): boolean {
  if (others == null && bsp == null) return false;
  const expected = (Number(others) || 0) - (Number(dKanthaCash) || 0);
  const actual = Number(bsp) || 0;
  return Math.abs(expected - actual) > 0.5;
}

/** BSP Excess Cash = Total Cash − D KANTHA Cash. */
export function derivedBsp(
  totalCash: number | null | undefined,
  dKanthaCash: number | null | undefined,
): number | null {
  if (totalCash == null && dKanthaCash == null) return null;
  return (Number(totalCash) || 0) - (Number(dKanthaCash) || 0);
}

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

export type AgreementAmountPath = "kantha_plus_cash_500";

/**
 * Agreement ready only when Mr. D Kantha (W) + D KANTHA Cash = ₹5,00,000.
 */
export function getAgreementAmountPath(
  _totalCash: number | null | undefined,
  mrDKantha: number | null | undefined,
  dKanthaCash?: number | null | undefined,
): AgreementAmountPath | null {
  const kantha = Number(mrDKantha) || 0;
  const kanthaCash = Number(dKanthaCash) || 0;
  if (Math.abs(kantha + kanthaCash - AGREEMENT_FULL) < 0.5 && kantha + kanthaCash > 0) {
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

/** @deprecated All agreement paths now share the same 5L Kantha rule. */
export function isBossOnlyAgreementPath(
  totalCash: number | null | undefined,
  mrDKantha: number | null | undefined,
  dKanthaCash?: number | null | undefined,
): boolean {
  return isAgreementReady(totalCash, mrDKantha, dKanthaCash);
}

export function isRegCategory(key: string): boolean {
  return key === "reg_cash" || key === "reg_w" || key === "reg_amount";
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

function todayInCashbookTz(todayIso?: string): string {
  if (todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)) return todayIso;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.NEXT_PUBLIC_CASHBOOK_TIMEZONE ?? "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Legacy 45-day window from booking DOB (used only before Agreement done). */
export function getAgreementWindow(
  dob: string,
  todayIso?: string,
): AgreementWindow | null {
  const bookingIso = dobToIsoDate(dob);
  if (!bookingIso) return null;
  const today = todayInCashbookTz(todayIso);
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
 * 45-day countdown from Agreement done date (falls back to booking DOB).
 * Progress is 0 at the start date and 1 at/after the deadline.
 * UI should hide this once Reg is marked done.
 */
export function getAgreementCountdown(
  startDate: string | null | undefined,
  bookingDob: string,
  todayIso?: string,
): AgreementWindow & { progress: number; startIso: string } | null {
  const startIso = dobToIsoDate(startDate || "") || dobToIsoDate(bookingDob);
  if (!startIso) return null;
  const today = todayInCashbookTz(todayIso);
  const deadlineIso = addCivilDays(startIso, AGREEMENT_LIFE_DAYS);
  const daysLeft = civilDiffDays(today, deadlineIso);
  const elapsed = civilDiffDays(startIso, today);
  const progress = Math.min(1, Math.max(0, elapsed / AGREEMENT_LIFE_DAYS));
  return {
    bookingIso: startIso,
    startIso,
    deadlineIso,
    daysLeft,
    overdue: daysLeft < 0,
    progress,
  };
}

/** Reg date must fall within 45 days of Agreement done (fallback: booking DOB). */
export function isValidAgreementRegistrationDate(
  agreementOrBookingStart: string,
  registeredOn: string,
): boolean {
  const startIso = dobToIsoDate(agreementOrBookingStart);
  if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(registeredOn.trim())) {
    return false;
  }
  const registered = registeredOn.trim();
  if (registered < startIso) return false;
  const deadlineIso = addCivilDays(startIso, AGREEMENT_LIFE_DAYS);
  return registered <= deadlineIso;
}

export function categoryMeta(key: UkSquarePaymentCategory) {
  if (key === "reg_amount") {
    return { key, label: "Reg amount", note: "Legacy registration amount" };
  }
  if (key === "reg_w") {
    return { key, label: "Reg W", note: "Legacy registration W" };
  }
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

/** Age in full years from a birth date (ISO or dd.mm.yyyy). */
export function ageFromBirthDate(
  birthDate: string,
  now = new Date(),
): number | null {
  const iso = dobToIsoDate(birthDate);
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  const birth = new Date(y, m - 1, d);
  if (Number.isNaN(birth.getTime())) return null;
  let age = now.getFullYear() - y;
  const month = now.getMonth() + 1;
  const day = now.getDate();
  if (month < m || (month === m && day < d)) age -= 1;
  if (age < 0 || age > 150) return null;
  return age;
}

/** Sheet seed lines (ensure_uk_square_seed_payment) use empty notes + booking DOB. */
export function isSeedPaymentEntry(
  entry: Pick<UkSquarePaymentEntry, "note" | "entryDate" | "status">,
  bookingDob: string,
): boolean {
  if (entry.status === "pending") return false;
  if (entry.note.trim()) return false;
  const dobIso = dobToIsoDate(bookingDob);
  if (!dobIso) return false;
  return entry.entryDate === dobIso;
}

export function sumPaymentAmounts(
  entries: Pick<UkSquarePaymentEntry, "amount" | "status">[],
  status?: "pending" | "approved",
): number {
  return entries.reduce((s, e) => {
    if (status && e.status !== status) return s;
    return s + (Number(e.amount) || 0);
  }, 0);
}

/**
 * Approved/seed total before pending Accounts lines, and total after Boss approves them.
 * Returns null when there is no pending change (or before === after).
 */
export function paymentApprovalChange(
  entries: UkSquarePaymentEntry[],
  seedAmount: number | null | undefined,
): { before: number; pending: number; after: number } | null {
  const pending = sumPaymentAmounts(entries, "pending");
  if (pending <= 0) return null;
  const approved = sumPaymentAmounts(entries, "approved");
  const seed = Number(seedAmount) > 0 ? Number(seedAmount) : 0;
  // Prefer approved dated total; fall back to sheet seed when none approved yet.
  const before = approved > 0 ? approved : seed;
  const after = before + pending;
  if (Math.abs(after - before) < 0.5) return null;
  return { before, pending, after };
}
