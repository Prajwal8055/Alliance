"use client";

import { useMemo } from "react";
import type { UkProjectSite } from "@/lib/uk-projects";
import type { UkSquareBooking } from "@/lib/uk-square-data";

type BookingLite = Pick<
  UkSquareBooking,
  "slNo" | "siteNo" | "clientName" | "facing" | "sqft" | "price" | "status" | "realtors"
>;

type AgreementLite = {
  status: string;
  registeredOn: string | null;
};

type Props = {
  sites: UkProjectSite[];
  bookings: BookingLite[];
  agreements: Map<number, AgreementLite>;
};

type SiteStatus =
  | "available"
  | "pending"
  | "booked"
  | "agreement_done"
  | "reg_done";

/** Match CDR ↔ booking site numbers (trim + drop leading zeros on pure digits). */
function normalizeSiteNo(raw: string | null | undefined): string {
  const t = String(raw ?? "").trim();
  if (!t) return "";
  if (/^\d+$/.test(t)) {
    const n = String(Number(t));
    return n === "NaN" ? t : n;
  }
  return t.toLowerCase();
}

const PIE_COLORS: Record<SiteStatus, string> = {
  available: "#9CA3AF",
  pending: "#E5A84B",
  booked: "#5B8DEF",
  agreement_done: "#2F6B4F",
  reg_done: "#1D4ED8",
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeSlice(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const large = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${large} 0 ${end.x} ${end.y} Z`;
}

export function UkSquareDashboardPanel({ sites, bookings, agreements }: Props) {
  const bookingBySite = useMemo(() => {
    const map = new Map<string, BookingLite>();
    for (const b of bookings) {
      const key = normalizeSiteNo(b.siteNo);
      if (!key) continue;
      const prev = map.get(key);
      // Prefer approved over pending when multiple rows share a site.
      if (!prev || (prev.status === "pending" && b.status !== "pending")) {
        map.set(key, b);
      }
    }
    return map;
  }, [bookings]);

  const counts = useMemo(() => {
    // CDR is the full inventory — never invent sites from bookings alone.
    // Booked funnel is exclusive: booked → agreement done → reg done.
    let available = 0;
    let pending = 0;
    let booked = 0;
    let agreementDone = 0;
    let regDone = 0;

    for (const s of sites) {
      const booking = bookingBySite.get(normalizeSiteNo(s.siteNo));
      if (!booking) {
        available += 1;
        continue;
      }
      if (booking.status === "pending") {
        pending += 1;
        continue;
      }
      const agree = agreements.get(booking.slNo);
      if (agree?.registeredOn) regDone += 1;
      else if (agree?.status === "approved") agreementDone += 1;
      else booked += 1;
    }

    return {
      total: sites.length,
      available,
      pending,
      booked,
      agreementDone,
      regDone,
    };
  }, [sites, bookingBySite, agreements]);

  const pieSlices = useMemo(() => {
    const parts: { key: SiteStatus; label: string; value: number; color: string }[] = [
      {
        key: "available",
        label: "Available",
        value: counts.available,
        color: PIE_COLORS.available,
      },
      {
        key: "pending",
        label: "Pending",
        value: counts.pending,
        color: PIE_COLORS.pending,
      },
      {
        key: "booked",
        label: "Booked",
        value: counts.booked,
        color: PIE_COLORS.booked,
      },
      {
        key: "agreement_done",
        label: "Agreement done",
        value: counts.agreementDone,
        color: PIE_COLORS.agreement_done,
      },
      {
        key: "reg_done",
        label: "Reg done",
        value: counts.regDone,
        color: PIE_COLORS.reg_done,
      },
    ];
    const total = parts.reduce((s, p) => s + p.value, 0);
    let angle = 0;
    return parts.map((p) => {
      const sweep = total > 0 ? (p.value / total) * 360 : 0;
      const start = angle;
      const end = angle + sweep;
      angle = end;
      const pct = total > 0 ? Math.round((p.value / total) * 100) : 0;
      return { ...p, start, end, pct };
    });
  }, [counts]);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-stretch">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(
            [
              { label: "Total layouts", value: counts.total, hint: "All sites in CDR" },
              { label: "Available", value: counts.available, hint: "In CDR, not booked" },
              { label: "Pending", value: counts.pending, hint: "Awaiting approval" },
              { label: "Booked", value: counts.booked, hint: "Approved, agreement pending" },
              { label: "Agreement done", value: counts.agreementDone, hint: "Agreement approved" },
              { label: "Reg done", value: counts.regDone, hint: "Registration completed" },
            ] as const
          ).map((m) => (
            <div key={m.label} className="uk-card rounded-[14px] px-3.5 py-3">
              <p className="text-xs font-medium" style={{ color: "var(--uk-muted)" }}>
                {m.label}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{m.value}</p>
              <p className="mt-0.5 text-[11px]" style={{ color: "var(--uk-muted)" }}>
                {m.hint}
              </p>
            </div>
          ))}
        </div>

        <div
          className="uk-card flex flex-col items-center justify-center gap-3 rounded-[14px] px-4 py-4"
          role="img"
          aria-label={`Layout mix: ${counts.available} available, ${counts.pending} pending, ${counts.booked} booked, ${counts.agreementDone} agreement done, ${counts.regDone} reg done`}
        >
          <p
            className="w-full text-xs font-semibold uppercase tracking-wide"
            style={{ color: "var(--uk-muted)" }}
          >
            Layout mix
          </p>
          <div className="relative">
            <svg width="168" height="168" viewBox="0 0 168 168" aria-hidden>
              {counts.total === 0 ? (
                <circle cx="84" cy="84" r="72" fill="var(--uk-line)" />
              ) : (
                pieSlices.map((slice) => {
                  if (slice.value <= 0) return null;
                  const fullCircle = slice.end - slice.start >= 359.99;
                  return fullCircle ? (
                    <circle
                      key={slice.key}
                      cx="84"
                      cy="84"
                      r="72"
                      fill={slice.color}
                    />
                  ) : (
                    <path
                      key={slice.key}
                      d={describeSlice(84, 84, 72, slice.start, slice.end)}
                      fill={slice.color}
                    />
                  );
                })
              )}
              <circle cx="84" cy="84" r="42" fill="var(--uk-card, #fff)" />
              <text
                x="84"
                y="80"
                textAnchor="middle"
                style={{ fontSize: "22px", fontWeight: 600, fill: "var(--uk-ink)" }}
              >
                {counts.total}
              </text>
              <text
                x="84"
                y="98"
                textAnchor="middle"
                style={{ fontSize: "11px", fill: "var(--uk-muted)" }}
              >
                sites
              </text>
            </svg>
          </div>
          <ul className="flex w-full flex-col gap-1.5">
            {pieSlices.map((slice) => (
              <li
                key={slice.key}
                className="flex w-full items-center gap-2 px-1.5 py-1 text-sm"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ background: slice.color }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate" style={{ color: "var(--uk-ink)" }}>
                  {slice.label}
                </span>
                <span className="tabular-nums font-semibold" style={{ color: "var(--uk-ink)" }}>
                  {slice.value}
                </span>
                <span
                  className="w-9 text-right tabular-nums text-xs"
                  style={{ color: "var(--uk-muted)" }}
                >
                  {slice.pct}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {counts.total === 0 ? (
        <div
          className="rounded-[14px] border px-4 py-10 text-center text-sm"
          style={{
            borderColor: "var(--uk-line)",
            color: "var(--uk-muted)",
            background: "var(--uk-card)",
          }}
        >
          No CDR sites yet. Add sites in Project Management to see layout totals.
        </div>
      ) : null}
    </div>
  );
}
