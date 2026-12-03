"use client";

import { useEffect, useMemo, useState } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import {
  IconLayers,
  IconMapPin,
  IconUsers,
  IconWallet,
} from "@/components/uk-square-icons";
import { createClient } from "@/lib/supabase/client";
import {
  srTotalCost,
  totalPending,
  totalSitePrice,
} from "@/lib/registration-calc";
import {
  mapProject,
  mapProjectSite,
  UK_PROJECT_SELECT,
  UK_PROJECT_SITE_SELECT,
  type UkProject,
  type UkProjectSite,
} from "@/lib/uk-projects";
import {
  dobToIsoDate,
  UK_SQUARE_PAYMENT_CATEGORIES,
  type UkSquarePaymentCategory,
  type UkSquarePaymentEntry,
} from "@/lib/uk-square-payments";

function formatInr(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

function categoryLabel(key: string) {
  return (
    UK_SQUARE_PAYMENT_CATEGORIES.find((c) => c.key === key)?.label ?? key
  );
}

/** Payment mode shown in history — Cash vs Bank. */
function paymentModeForCategory(key: string): string {
  if (key === "d_kantha_cash" || key === "reg_cash") return "Cash";
  if (key === "d_kantha" || key === "reg_w" || key === "as_booking") return "Bank";
  return "—";
}

type BookingLite = {
  slNo: number;
  siteNo: string;
  clientName: string;
  dob?: string;
  sqft: number | null;
  price: number | null;
  srValue?: number | null;
  toAsBooking?: number | null;
  /** Total Cash on the booking sheet. */
  others?: number | null;
  mrDKantha?: number | null;
  dKantha?: number | null;
};

type Props = {
  bookings: BookingLite[];
};

export function CustomerPaymentSearchPanel({ bookings }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const fallbackProject: UkProject = useMemo(
    () => ({
      id: "local-uk-square",
      name: "UK Square",
      slug: "uk-square",
      active: true,
      stampDutyPercent: 7.65,
      gstPercent: 18,
    }),
    [],
  );
  const bookingSites = useMemo(() => {
    const seen = new Set<string>();
    return bookings
      .filter((b) => {
        const s = String(b.siteNo ?? "").trim();
        if (!s || seen.has(s)) return false;
        seen.add(s);
        return true;
      })
      .map((b) => ({
        id: `booking-${b.siteNo}`,
        projectId: fallbackProject.id,
        siteNo: String(b.siteNo),
        facing: "",
        sqft: b.sqft,
        pricePerSqft: b.price,
        srValuePerSqft: b.srValue ?? 1200,
        amcPerSqft: null,
      }));
  }, [bookings, fallbackProject.id]);

  const [projects, setProjects] = useState<UkProject[]>([fallbackProject]);
  const [remoteSites, setRemoteSites] = useState<UkProjectSite[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [projectId, setProjectId] = useState(fallbackProject.id);
  const [siteNo, setSiteNo] = useState("");
  const [payments, setPayments] = useState<UkSquarePaymentEntry[]>([]);
  const [payError, setPayError] = useState<string | null>(null);
  const [loadingPay, setLoadingPay] = useState(false);

  const sites =
    !projectId || projectId.startsWith("local-") || remoteSites == null
      ? bookingSites
      : remoteSites;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("uk_projects")
        .select(UK_PROJECT_SELECT)
        .eq("active", true)
        .order("name");
      if (cancelled) return;
      if (error) {
        setLoadError(null);
        setProjects([fallbackProject]);
        setProjectId(fallbackProject.id);
        return;
      }
      const mapped = (data ?? []).map(mapProject);
      if (mapped.length === 0) {
        setProjects([fallbackProject]);
        setProjectId(fallbackProject.id);
        return;
      }
      setLoadError(null);
      setProjects(mapped);
      setProjectId((prev) =>
        prev && mapped.some((p) => p.id === prev) ? prev : mapped[0].id,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, fallbackProject]);

  useEffect(() => {
    if (!projectId || projectId.startsWith("local-")) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("uk_project_sites")
        .select(UK_PROJECT_SITE_SELECT)
        .eq("project_id", projectId)
        .order("site_no");
      if (cancelled) return;
      if (error) {
        setLoadError(null);
        setRemoteSites(null);
        return;
      }
      const mapped = (data ?? []).map(mapProjectSite);
      setRemoteSites(mapped.length > 0 ? mapped : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, projectId]);

  const project = projects.find((p) => p.id === projectId) ?? null;
  const cdrSite = sites.find((s) => s.siteNo === siteNo) ?? null;
  const booking = bookings.find((b) => String(b.siteNo) === String(siteNo)) ?? null;
  const matched = Boolean(project && siteNo && (cdrSite || booking));

  const dimension = cdrSite?.sqft ?? booking?.sqft ?? null;
  const pricePerSqft = cdrSite?.pricePerSqft ?? booking?.price ?? null;
  const srPerSqft = cdrSite?.srValuePerSqft ?? booking?.srValue ?? 1200;
  const sitePrice = totalSitePrice(pricePerSqft ?? 0, dimension ?? 0);
  const srCost = srTotalCost(srPerSqft ?? 0, dimension ?? 0);

  useEffect(() => {
    if (!matched || !booking) return;
    const bookingSlNo = booking.slNo;
    const site = String(booking.siteNo ?? "").trim();
    let cancelled = false;
    void (async () => {
      setLoadingPay(true);
      setPayError(null);
      let query = supabase
        .from("uk_square_payment_entries")
        .select(
          "id, booking_sl_no, site_no, category, entry_sl_no, entry_date, amount, note, status, created_by",
        )
        .order("entry_date", { ascending: false })
        .order("entry_sl_no", { ascending: false });
      query = site
        ? query.or(`booking_sl_no.eq.${bookingSlNo},site_no.eq.${site}`)
        : query.eq("booking_sl_no", bookingSlNo);
      const { data, error } = await query;
      if (cancelled) return;
      setLoadingPay(false);
      if (error) {
        setPayError(error.message);
        setPayments([]);
        return;
      }
      setPayments(
        (data ?? []).map((row) => ({
          id: row.id as string,
          bookingSlNo: Number(row.booking_sl_no),
          siteNo: String(row.site_no ?? ""),
          category: row.category as UkSquarePaymentCategory,
          entrySlNo: Number(row.entry_sl_no),
          entryDate: String(row.entry_date).slice(0, 10),
          amount: Number(row.amount) || 0,
          note: String(row.note ?? ""),
          status: (row.status as "pending" | "approved") ?? "approved",
          createdBy: (row.created_by as string | null) ?? null,
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
    // booking.slNo / siteNo are the stable fetch keys
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matched, booking?.slNo, booking?.siteNo, supabase]);

  /**
   * Real posting heads for history (not sheet totals / derived).
   * Total Cash is a booking total, not a payment line — keep it out of the list.
   */
  const historyCategories = useMemo(
    () =>
      new Set<UkSquarePaymentCategory>([
        "as_booking",
        "d_kantha",
        "d_kantha_cash",
        "reg_cash",
        "reg_w",
        "reg_amount",
      ]),
    [],
  );

  /** Booking-sheet amounts when no dated lines exist yet for that head. */
  const bookingCashLines = useMemo((): UkSquarePaymentEntry[] => {
    if (!booking) return [];
    const entryDate =
      dobToIsoDate(booking.dob ?? "") ??
      new Date().toISOString().slice(0, 10);
    const heads: { category: UkSquarePaymentCategory; amount: number | null | undefined }[] =
      [
        { category: "as_booking", amount: booking.toAsBooking },
        { category: "d_kantha", amount: booking.mrDKantha },
        { category: "d_kantha_cash", amount: booking.dKantha },
      ];
    return heads
      .filter((h) => h.amount != null && Number(h.amount) > 0)
      .map((h, i) => ({
        id: `booking-cash-${booking.slNo}-${h.category}`,
        bookingSlNo: booking.slNo,
        siteNo: String(booking.siteNo ?? ""),
        category: h.category,
        entrySlNo: i + 1,
        entryDate,
        amount: Number(h.amount) || 0,
        note: "From booking",
        status: "approved" as const,
        createdBy: null,
      }));
  }, [booking]);

  const paidLines = useMemo(() => {
    if (!matched) return [];
    const fromDb = payments.filter(
      (p) =>
        p.status === "approved" &&
        p.category !== "bsp" &&
        p.category !== "total_cash" &&
        historyCategories.has(p.category),
    );
    const categoriesWithDb = new Set(fromDb.map((p) => p.category));
    const fromBooking = bookingCashLines.filter(
      (p) => !categoriesWithDb.has(p.category),
    );
    return [...fromDb, ...fromBooking].sort((a, b) => {
      const byDate = b.entryDate.localeCompare(a.entryDate);
      if (byDate !== 0) return byDate;
      return b.entrySlNo - a.entrySlNo;
    });
  }, [matched, payments, bookingCashLines, historyCategories]);

  /** Same as site drawer “Total received”: AS + Total Cash + Mr. D Kantha (W). */
  const totalPaid = useMemo(() => {
    if (!matched || !booking) return 0;
    function headAmount(
      category: UkSquarePaymentCategory,
      seed: number | null | undefined,
    ) {
      const lines = payments.filter(
        (p) => p.status === "approved" && p.category === category,
      );
      if (lines.length > 0) {
        return lines.reduce((s, p) => s + (Number(p.amount) || 0), 0);
      }
      return seed != null && Number.isFinite(Number(seed)) ? Number(seed) : 0;
    }
    return (
      headAmount("as_booking", booking.toAsBooking) +
      headAmount("total_cash", booking.others) +
      headAmount("d_kantha", booking.mrDKantha)
    );
  }, [matched, booking, payments]);
  const pending = totalPending(sitePrice, totalPaid);
  const paidPct =
    sitePrice > 0 ? Math.min(100, Math.round((totalPaid / sitePrice) * 100)) : 0;
  const customerName = booking?.clientName?.trim() || "Not booked";

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-semibold" style={{ color: "var(--uk-ink)" }}>
          Customer Payment Search
        </h3>
        <p className="mt-1 text-sm" style={{ color: "var(--uk-muted)" }}>
          Choose a project and site to view site, customer, and payment history.
        </p>
      </div>

      {loadError ? (
        <p className="text-sm" style={{ color: "var(--danger)" }} role="alert">
          {loadError}
        </p>
      ) : null}

      <div className="uk-card grid gap-4 p-4 sm:grid-cols-2">
        <SearchableSelect
          label="Project"
          required
          value={projectId}
          options={projects.map((p) => ({ value: p.id, label: p.name }))}
          onChange={(v) => {
            setProjectId(v);
            setSiteNo("");
          }}
          placeholder="Select project"
        />
        <SearchableSelect
          label="Site no"
          required
          value={siteNo}
          options={sites.map((s) => ({ value: s.siteNo, label: s.siteNo }))}
          onChange={setSiteNo}
          disabled={!projectId}
          placeholder="Select site"
        />
      </div>

      {!matched ? (
        <div className="uk-card px-4 py-10 text-center">
          <span
            className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full"
            style={{ background: "var(--uk-green-soft)", color: "var(--uk-green)" }}
          >
            <IconMapPin size={20} />
          </span>
          <p className="text-sm font-medium" style={{ color: "var(--uk-ink)" }}>
            Select a project and site
          </p>
          <p className="mt-1 text-sm" style={{ color: "var(--uk-muted)" }}>
            Site value, customer balance, and payment history will appear here.
          </p>
        </div>
      ) : (
        <>
          <section className="uk-card overflow-hidden p-0">
            <div
              className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5"
              style={{ borderColor: "var(--uk-line)" }}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{ background: "var(--uk-green-soft)", color: "var(--uk-green)" }}
                  >
                    <IconMapPin size={15} />
                  </span>
                  <div className="min-w-0">
                    <p
                      className="text-lg font-semibold tracking-tight tabular-nums"
                      style={{ color: "var(--uk-ink)" }}
                    >
                      Site {siteNo}
                    </p>
                    <p className="text-sm" style={{ color: "var(--uk-muted)" }}>
                      {project?.name ?? "—"}
                      {dimension != null ? ` · ${dimension.toLocaleString("en-IN")} sq.ft` : ""}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: "var(--bg-deep)", color: "var(--uk-muted)" }}
                >
                  <IconUsers size={15} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--uk-muted)" }}>
                    Customer
                  </p>
                  <p className="truncate text-sm font-semibold" style={{ color: "var(--uk-ink)" }}>
                    {customerName}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-0 sm:grid-cols-3">
              {(
                [
                  {
                    label: "Site value",
                    value: formatInr(sitePrice),
                    hint:
                      pricePerSqft != null
                        ? `${formatInr(pricePerSqft)} / sq.ft`
                        : "From CDR price",
                    tone: "ink" as const,
                  },
                  {
                    label: "Paid so far",
                    value: formatInr(totalPaid),
                    hint:
                      paidLines.length > 0
                        ? `${paidLines.length} payment${paidLines.length === 1 ? "" : "s"}`
                        : "No payments yet",
                    tone: "green" as const,
                  },
                  {
                    label: "Pending",
                    value: formatInr(pending),
                    hint: sitePrice > 0 ? `${Math.max(0, 100 - paidPct)}% remaining` : "—",
                    tone: "warn" as const,
                  },
                ] as const
              ).map((m, i) => (
                <div
                  key={m.label}
                  className={`px-4 py-4 sm:px-5 ${i < 2 ? "border-b sm:border-b-0 sm:border-r" : ""}`}
                  style={{ borderColor: "var(--uk-line)" }}
                >
                  <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--uk-muted)" }}>
                    {m.label}
                  </p>
                  <p
                    className="mt-1 text-xl font-semibold tabular-nums tracking-tight sm:text-2xl"
                    style={{
                      color:
                        m.tone === "green"
                          ? "var(--uk-green)"
                          : m.tone === "warn"
                            ? "var(--warn)"
                            : "var(--uk-ink)",
                    }}
                  >
                    {m.value}
                  </p>
                  <p className="mt-1 text-xs" style={{ color: "var(--uk-muted)" }}>
                    {m.hint}
                  </p>
                </div>
              ))}
            </div>

            <div className="border-t px-4 py-3.5 sm:px-5" style={{ borderColor: "var(--uk-line)" }}>
              <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: "var(--uk-muted)" }}>
                  <IconWallet size={13} />
                  Collection progress
                </span>
                <span className="tabular-nums font-semibold" style={{ color: "var(--uk-ink)" }}>
                  {paidPct}%
                </span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full"
                style={{ background: "var(--bg-deep)" }}
                role="progressbar"
                aria-valuenow={paidPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Payment collection progress"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${paidPct}%`,
                    background: "var(--uk-green)",
                  }}
                />
              </div>
            </div>

            <div
              className="grid gap-3 border-t px-4 py-3.5 sm:grid-cols-4 sm:px-5"
              style={{ borderColor: "var(--uk-line)", background: "var(--bg-deep)" }}
            >
              {(
                [
                  {
                    icon: IconLayers,
                    label: "Dimension",
                    value: dimension != null ? `${dimension.toLocaleString("en-IN")} sq.ft` : "—",
                  },
                  {
                    icon: IconWallet,
                    label: "Price / sq.ft",
                    value: formatInr(pricePerSqft),
                  },
                  {
                    icon: IconLayers,
                    label: "SR / sq.ft",
                    value: formatInr(srPerSqft),
                  },
                  {
                    icon: IconWallet,
                    label: "SR total",
                    value: formatInr(srCost),
                  },
                ] as const
              ).map((row) => (
                <div key={row.label} className="min-w-0">
                  <p className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--uk-muted)" }}>
                    <row.icon size={12} />
                    {row.label}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold tabular-nums" style={{ color: "var(--uk-ink)" }}>
                    {row.value}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="uk-card overflow-hidden p-0">
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3" style={{ borderColor: "var(--uk-line)" }}>
              <h4 className="text-sm font-semibold tracking-wide uppercase" style={{ color: "var(--uk-muted)" }}>
                Payment history
              </h4>
              <span className="text-xs tabular-nums" style={{ color: "var(--uk-muted)" }}>
                {loadingPay ? "…" : `${paidLines.length} record${paidLines.length === 1 ? "" : "s"}`}
              </span>
            </div>
            {payError ? (
              <p className="px-4 py-3 text-sm" style={{ color: "var(--danger)" }}>
                {payError}
              </p>
            ) : null}
            {loadingPay ? (
              <p className="px-4 py-6 text-sm" style={{ color: "var(--uk-muted)" }}>
                Loading payments…
              </p>
            ) : paidLines.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium" style={{ color: "var(--uk-ink)" }}>
                  No payments yet
                </p>
                <p className="mt-1 text-sm" style={{ color: "var(--uk-muted)" }}>
                  AS, Kantha, and dated payments for this site will list here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="uk-table w-full min-w-[40rem] text-left text-sm">
                  <thead>
                    <tr className="border-b" style={{ borderColor: "var(--uk-line)" }}>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Amount paid</th>
                      <th className="px-4 py-3">Paid to</th>
                      <th className="px-4 py-3">Payment mode</th>
                      <th className="px-4 py-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paidLines.map((row) => (
                      <tr key={row.id} className="border-b last:border-0" style={{ borderColor: "var(--uk-line)" }}>
                        <td className="px-4 py-3 tabular-nums">{row.entryDate}</td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {formatInr(row.amount)}
                        </td>
                        <td className="px-4 py-3">{categoryLabel(row.category)}</td>
                        <td className="px-4 py-3" style={{ color: "var(--uk-ink)" }}>
                          {paymentModeForCategory(row.category)}
                        </td>
                        <td className="px-4 py-3">{row.note || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
