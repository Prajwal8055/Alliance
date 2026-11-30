import { dobToIsoDate, formatEntryDate } from "@/lib/uk-square-payments";

/**
 * Official realtor names from REALTOR DETAILS.xlsx (column Realtors).
 * Repeated names are kept once, compared after trimming and ignoring case.
 */
const REALTOR_ROSTER_RAW = [
  "Abhishek",
  "Chaithra",
  "Akshay",
  "Anjali",
  "Chethan",
  "Arjun",
  "Suresh",
  "Dhatri",
  "Hemanth",
  "Aravind",
  "Dhanush",
  "Sanjay",
  "Vasanth",
  "Hrithik",
  "Krishna Murthy",
  "Naveen U K",
  "Prakash",
  "Prasanna  ",
  "Ramya",
  "Yathish",
] as const;

export type RealtorRange =
  | { kind: "lifetime" }
  | { kind: "month"; month: string }
  | { kind: "custom"; from: string; to: string };

export type RealtorCredit = {
  name: string;
  share: number;
  onRoster: boolean;
};

export type RealtorReportRow = {
  name: string;
  sites: number;
  bookings: number;
  onRoster: boolean;
};

export type RealtorReportDetail = {
  isoDate: string | null;
  displayDate: string;
  siteNo: string;
  clientName: string;
  entered: string;
  credits: RealtorCredit[];
};

export type RealtorMonthPoint = {
  key: string;
  label: string;
  sites: number;
};

export type RealtorReport = {
  periodLabel: string;
  rows: RealtorReportRow[];
  months: RealtorMonthPoint[];
  details: RealtorReportDetail[];
  /** Sites in range that named at least one realtor. Shares sum to this. */
  siteCount: number;
  /** In-range sites with a blank realtor cell. */
  noRealtorCount: number;
  /** Sites skipped because the booking date is missing (not used for Lifetime). */
  missingDateCount: number;
};

export type RealtorBookingInput = {
  dob: string;
  clientName: string;
  siteNo: string;
  realtors: string;
};

export function normalizeRealtorName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function compactRealtorName(raw: string): string {
  return normalizeRealtorName(raw).replace(/ /g, "");
}

/** One row per realtor. Later repeats of the same name are dropped. */
export function uniqueRealtorNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    const display = name.trim().replace(/\s+/g, " ");
    const key = normalizeRealtorName(display);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(display);
  }
  return out;
}

export const REALTOR_ROSTER: readonly string[] = uniqueRealtorNames(REALTOR_ROSTER_RAW);

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

/** Map a booking name onto the official list when it is the same person. */
export function canonicalRealtor(raw: string): { name: string; onRoster: boolean } {
  const display = raw.trim().replace(/\s+/g, " ");
  const normalized = normalizeRealtorName(display);
  if (!normalized) return { name: "", onRoster: false };

  for (const rosterName of REALTOR_ROSTER) {
    if (
      normalizeRealtorName(rosterName) === normalized ||
      compactRealtorName(rosterName) === compactRealtorName(display)
    ) {
      return { name: rosterName, onRoster: true };
    }
  }

  const parts = normalized.split(" ");
  const first = parts[0] ?? "";
  if (first.length >= 4) {
    const byFirst = REALTOR_ROSTER.filter(
      (rosterName) => normalizeRealtorName(rosterName).split(" ")[0] === first,
    );
    if (byFirst.length === 1) {
      const rest = parts.slice(1).join("");
      const rosterRest = normalizeRealtorName(byFirst[0]).split(" ").slice(1).join("");
      if (rest.length <= 2 || levenshtein(rest, rosterRest) <= 1) {
        return { name: byFirst[0], onRoster: true };
      }
    }
  }

  const compact = compactRealtorName(display);
  if (compact.length >= 5) {
    const close = REALTOR_ROSTER.filter(
      (rosterName) => levenshtein(compact, compactRealtorName(rosterName)) === 1,
    );
    if (close.length === 1) return { name: close[0], onRoster: true };
  }

  return { name: display, onRoster: false };
}

/** Split "A & B", "A, B", or "A / B" into names. */
export function splitRealtors(raw: string): string[] {
  return raw
    .split(/&|,|\//)
    .map((part) => part.trim())
    .filter(Boolean);
}

function sharesFor(count: number): number[] {
  if (count <= 1) return [1];
  if (count === 2) return [0.5, 0.5];
  const each = Math.round((1 / count) * 1000) / 1000;
  const out = Array<number>(count).fill(each);
  out[count - 1] = Math.round((1 - each * (count - 1)) * 1000) / 1000;
  return out;
}

/**
 * Credit for one site. Two different names get 0.5 each.
 * The same name written twice counts once, as a full site.
 */
export function creditsForRealtors(raw: string): RealtorCredit[] {
  const seen = new Set<string>();
  const names: { name: string; onRoster: boolean }[] = [];
  for (const part of splitRealtors(raw)) {
    const canon = canonicalRealtor(part);
    if (!canon.name) continue;
    const key = normalizeRealtorName(canon.name);
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(canon);
  }
  const shares = sharesFor(names.length);
  return names.map((entry, index) => ({
    name: entry.name,
    onRoster: entry.onRoster,
    share: shares[index] ?? 0,
  }));
}

function roundSites(n: number): number {
  return Math.round(n * 10) / 10;
}

export function formatSiteCount(n: number): string {
  const v = roundSites(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function periodLabel(range: RealtorRange): string {
  if (range.kind === "lifetime") return "Lifetime";
  if (range.kind === "month") return monthLabel(range.month);
  const from = range.from <= range.to ? range.from : range.to;
  const to = range.from <= range.to ? range.to : range.from;
  if (!from || !to) return "Custom range";
  return `${formatEntryDate(from)} – ${formatEntryDate(to)}`;
}

function included(
  iso: string | null,
  range: RealtorRange,
): "in" | "out" | "undated" {
  if (range.kind === "lifetime") return "in";
  if (!iso) return "undated";
  if (range.kind === "month") {
    return iso.slice(0, 7) === range.month ? "in" : "out";
  }
  const from = range.from <= range.to ? range.from : range.to;
  const to = range.from <= range.to ? range.to : range.from;
  if (!from || !to) return "out";
  return iso >= from && iso <= to ? "in" : "out";
}

export function buildRealtorReport(
  bookings: readonly RealtorBookingInput[],
  range: RealtorRange,
): RealtorReport {
  const details: RealtorReportDetail[] = [];
  const totals = new Map<string, RealtorReportRow>();
  const monthTotals = new Map<string, number>();
  let siteCount = 0;
  let noRealtorCount = 0;
  let missingDateCount = 0;

  for (const booking of bookings) {
    const isoDate = dobToIsoDate(booking.dob || "");
    const where = included(isoDate, range);
    if (where === "undated") {
      missingDateCount += 1;
      continue;
    }
    if (where === "out") continue;

    const credits = creditsForRealtors(booking.realtors || "");
    if (credits.length === 0) {
      noRealtorCount += 1;
      continue;
    }

    siteCount += 1;
    details.push({
      isoDate,
      displayDate: isoDate ? formatEntryDate(isoDate) : booking.dob.trim() || "—",
      siteNo: booking.siteNo.trim(),
      clientName: booking.clientName.replace(/\s+/g, " ").trim(),
      entered: booking.realtors.trim(),
      credits,
    });

    if (isoDate) {
      const key = isoDate.slice(0, 7);
      monthTotals.set(key, (monthTotals.get(key) ?? 0) + 1);
    }

    for (const credit of credits) {
      const key = normalizeRealtorName(credit.name);
      const prev = totals.get(key);
      if (!prev) {
        totals.set(key, {
          name: credit.name,
          sites: credit.share,
          bookings: 1,
          onRoster: credit.onRoster,
        });
      } else {
        prev.sites += credit.share;
        prev.bookings += 1;
      }
    }
  }

  const rows = [...totals.values()]
    .map((row) => ({ ...row, sites: roundSites(row.sites) }))
    .sort((a, b) => b.sites - a.sites || a.name.localeCompare(b.name));

  const months = [...monthTotals.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, sites]) => ({ key, label: monthLabel(key), sites }));

  details.sort((a, b) => {
    const ad = a.isoDate ?? "";
    const bd = b.isoDate ?? "";
    if (ad !== bd) return ad.localeCompare(bd);
    return a.siteNo.localeCompare(b.siteNo, undefined, { numeric: true });
  });

  return {
    periodLabel: periodLabel(range),
    rows,
    months,
    details,
    siteCount,
    noRealtorCount,
    missingDateCount,
  };
}
