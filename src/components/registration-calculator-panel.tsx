"use client";

import { useEffect, useMemo, useState } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import { createClient } from "@/lib/supabase/client";
import { computeRegistrationCalc } from "@/lib/registration-calc";
import {
  mapProject,
  mapProjectSite,
  UK_PROJECT_SELECT,
  UK_PROJECT_SITE_SELECT,
  type UkProject,
  type UkProjectSite,
} from "@/lib/uk-projects";

function formatInr(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

function moneyInput(v: string) {
  const n = Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

type BookingLite = {
  siteNo: string;
  clientName: string;
  facing?: string;
  sqft?: number | null;
  price?: number | null;
  srValue?: number | null;
};

type Props = {
  bookings: BookingLite[];
  /** Boss may fill empty CDR gaps; Accounts cannot edit CDR / AMC once a site is selected. */
  isBoss?: boolean;
};

const FALLBACK_PROJECT: UkProject = {
  id: "local-uk-square",
  name: "UK Square",
  slug: "uk-square",
  active: true,
  stampDutyPercent: 7.65,
  gstPercent: 18,
};

export function RegistrationCalculatorPanel({ bookings, isBoss = false }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [projects, setProjects] = useState<UkProject[]>([FALLBACK_PROJECT]);
  const [remoteSites, setRemoteSites] = useState<UkProjectSite[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(true);
  const [projectId, setProjectId] = useState(FALLBACK_PROJECT.id);
  const [siteNo, setSiteNo] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [facing, setFacing] = useState("");
  const [dimension, setDimension] = useState("");
  const [pricePerSqft, setPricePerSqft] = useState("");
  const [srPerSqft, setSrPerSqft] = useState("");
  const [amcPerSqft, setAmcPerSqft] = useState("");
  const [amcYears, setAmcYears] = useState("3");
  const [khata, setKhata] = useState("");
  const [regExpenses, setRegExpenses] = useState("");
  const [otherCharges, setOtherCharges] = useState("");
  const [bookedLocked, setBookedLocked] = useState(false);
  /** CDR-backed fields: locked once the site has a value in Project Management. */
  const [cdrLocks, setCdrLocks] = useState({
    facing: false,
    dimension: false,
    pricePerSqft: false,
    srPerSqft: false,
    amcPerSqft: false,
  });

  /** Accounts: once a site is picked, AMC fields are view-only (edit in Project Management). */
  const accountsAmcLocked = !isBoss && Boolean(siteNo.trim());
  const amcPerSqftLocked = cdrLocks.amcPerSqft || accountsAmcLocked;
  const amcYearsLocked = cdrLocks.amcPerSqft || accountsAmcLocked;

  const bookingSites: UkProjectSite[] = useMemo(() => {
    const seen = new Set<string>();
    return bookings
      .filter((b) => {
        const s = String(b.siteNo ?? "").trim();
        if (!s || seen.has(s)) return false;
        seen.add(s);
        return true;
      })
      .map((b) => ({
        id: `local-${b.siteNo}`,
        projectId: FALLBACK_PROJECT.id,
        siteNo: String(b.siteNo),
        facing: b.facing ?? "",
        sqft: b.sqft ?? null,
        pricePerSqft: b.price ?? null,
        srValuePerSqft: b.srValue ?? 1200,
        amcPerSqft: null,
      }));
  }, [bookings]);

  const sites =
    usingFallback || projectId === FALLBACK_PROJECT.id || remoteSites == null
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
        setUsingFallback(true);
        setLoadError(null);
        setProjects([FALLBACK_PROJECT]);
        setProjectId(FALLBACK_PROJECT.id);
        return;
      }
      const mapped = (data ?? []).map(mapProject);
      if (mapped.length === 0) {
        setUsingFallback(true);
        setLoadError(null);
        setProjects([FALLBACK_PROJECT]);
        setProjectId(FALLBACK_PROJECT.id);
        return;
      }
      setUsingFallback(false);
      setLoadError(null);
      setProjects(mapped);
      setProjectId((prev) =>
        mapped.some((p) => p.id === prev) ? prev : mapped[0].id,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  useEffect(() => {
    if (!projectId || usingFallback || projectId === FALLBACK_PROJECT.id) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase
        .from("uk_project_sites")
        .select(UK_PROJECT_SITE_SELECT)
        .eq("project_id", projectId)
        .order("site_no");
      if (cancelled) return;
      if (error) {
        setLoadError(error.message);
        setRemoteSites(null);
        return;
      }
      const mapped = (data ?? []).map(mapProjectSite);
      setRemoteSites(mapped.length > 0 ? mapped : null);
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, projectId, usingFallback]);

  const project = projects.find((p) => p.id === projectId) ?? null;

  function applySite(nextSiteNo: string) {
    setSiteNo(nextSiteNo);
    const site = sites.find((s) => s.siteNo === nextSiteNo);
    if (!site) {
      setCdrLocks({
        facing: false,
        dimension: false,
        pricePerSqft: false,
        srPerSqft: false,
        amcPerSqft: false,
      });
      return;
    }
    const lockFacing = Boolean(site.facing?.trim());
    const lockDimension = site.sqft != null;
    const lockPrice = site.pricePerSqft != null;
    const lockSr = site.srValuePerSqft != null;
    const lockAmc = site.amcPerSqft != null;
    setCdrLocks({
      facing: lockFacing,
      dimension: lockDimension,
      pricePerSqft: lockPrice,
      srPerSqft: lockSr,
      amcPerSqft: lockAmc,
    });
    setFacing(site.facing || "");
    setDimension(site.sqft != null ? String(site.sqft) : "");
    setPricePerSqft(site.pricePerSqft != null ? String(site.pricePerSqft) : "");
    setSrPerSqft(
      site.srValuePerSqft != null ? String(site.srValuePerSqft) : "1200",
    );
    setAmcPerSqft(site.amcPerSqft != null ? String(site.amcPerSqft) : "");
    const booked = bookings.find(
      (b) => String(b.siteNo) === String(site.siteNo) && b.clientName.trim(),
    );
    if (booked) {
      setCustomerName(booked.clientName);
      setBookedLocked(true);
    } else {
      setCustomerName("");
      setBookedLocked(false);
    }
  }

  const calc = useMemo(
    () =>
      computeRegistrationCalc({
        dimensionSqft: moneyInput(dimension),
        pricePerSqft: moneyInput(pricePerSqft),
        srPerSqft: moneyInput(srPerSqft),
        amcPerSqft: moneyInput(amcPerSqft),
        amcYears: moneyInput(amcYears),
        gstPercent: project?.gstPercent ?? 18,
        stampDutyPercent: project?.stampDutyPercent ?? 7.65,
        khataTransfer: moneyInput(khata),
        registrationExpenses: moneyInput(regExpenses),
        otherCharges: moneyInput(otherCharges),
      }),
    [
      dimension,
      pricePerSqft,
      srPerSqft,
      amcPerSqft,
      amcYears,
      project,
      khata,
      regExpenses,
      otherCharges,
    ],
  );

  const fieldClass =
    "h-11 w-full rounded-[12px] border bg-white px-3 text-sm outline-none focus:border-[var(--uk-green)]";
  const fieldStyle = {
    borderColor: "var(--uk-line)",
    color: "var(--uk-ink)",
  } as const;
  const lockedFieldStyle = {
    ...fieldStyle,
    background: "var(--bg-deep, #f5f5f7)",
    cursor: "default",
  } as const;
  const cdrLockTitle = "Edit this value in Project Management";

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-semibold" style={{ color: "var(--uk-ink)" }}>
          Site Cost & Registration Calculation
        </h3>
        <p className="mt-1 text-sm" style={{ color: "var(--uk-muted)" }}>
          CDR values are read-only here — edit them in Project Management.
          Customer name autofills when the site is booked.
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
            setCdrLocks({
              facing: false,
              dimension: false,
              pricePerSqft: false,
              srPerSqft: false,
              amcPerSqft: false,
            });
          }}
          placeholder="Select project"
        />
        <SearchableSelect
          label="Site no"
          required
          value={siteNo}
          options={sites.map((s) => ({
            value: s.siteNo,
            label: s.siteNo,
            keywords: s.facing,
          }))}
          onChange={applySite}
          disabled={!projectId}
          placeholder="Select site"
          emptyText={projectId ? "No sites" : "Pick a project first"}
        />
        <label className="space-y-1.5 sm:col-span-2">
          <span className="block text-sm font-medium">
            Customer name<span style={{ color: "var(--danger)" }}> *</span>
          </span>
          <input
            className={fieldClass}
            style={bookedLocked ? lockedFieldStyle : fieldStyle}
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            readOnly={bookedLocked}
            title={bookedLocked ? "Filled from booking" : undefined}
            placeholder="Auto-fills when booked"
          />
        </label>
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">
            Facing<span style={{ color: "var(--danger)" }}> *</span>
          </span>
          <input
            className={fieldClass}
            style={cdrLocks.facing ? lockedFieldStyle : fieldStyle}
            value={facing}
            onChange={(e) => setFacing(e.target.value)}
            readOnly={cdrLocks.facing}
            title={cdrLocks.facing ? cdrLockTitle : undefined}
          />
        </label>
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">Dimension (Sq.ft.)</span>
          <input
            className={`${fieldClass} tabular-nums`}
            style={cdrLocks.dimension ? lockedFieldStyle : fieldStyle}
            value={dimension}
            onChange={(e) => setDimension(e.target.value)}
            inputMode="decimal"
            readOnly={cdrLocks.dimension}
            title={cdrLocks.dimension ? cdrLockTitle : undefined}
          />
        </label>
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">Total site cost / Sq.ft.</span>
          <input
            className={`${fieldClass} tabular-nums`}
            style={cdrLocks.pricePerSqft ? lockedFieldStyle : fieldStyle}
            value={pricePerSqft}
            onChange={(e) => setPricePerSqft(e.target.value)}
            inputMode="decimal"
            readOnly={cdrLocks.pricePerSqft}
            title={cdrLocks.pricePerSqft ? cdrLockTitle : undefined}
          />
        </label>
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">SR Value / Sq.ft.</span>
          <input
            className={`${fieldClass} tabular-nums`}
            style={cdrLocks.srPerSqft ? lockedFieldStyle : fieldStyle}
            value={srPerSqft}
            onChange={(e) => setSrPerSqft(e.target.value)}
            inputMode="decimal"
            readOnly={cdrLocks.srPerSqft}
            title={cdrLocks.srPerSqft ? cdrLockTitle : undefined}
          />
        </label>
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">AMC / Sq.ft. (CDR)</span>
          <input
            className={`${fieldClass} tabular-nums`}
            style={amcPerSqftLocked ? lockedFieldStyle : fieldStyle}
            value={amcPerSqft}
            onChange={(e) => setAmcPerSqft(e.target.value)}
            inputMode="decimal"
            readOnly={amcPerSqftLocked}
            title={amcPerSqftLocked ? cdrLockTitle : undefined}
          />
        </label>
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">AMC years</span>
          <input
            className={`${fieldClass} tabular-nums`}
            style={amcYearsLocked ? lockedFieldStyle : fieldStyle}
            value={amcYears}
            onChange={(e) => setAmcYears(e.target.value)}
            inputMode="decimal"
            readOnly={amcYearsLocked}
            title={amcYearsLocked ? cdrLockTitle : undefined}
          />
        </label>
      </div>

      <div className="uk-card space-y-4 p-4">
        <h4
          className="text-sm font-semibold tracking-wide uppercase"
          style={{ color: "var(--uk-muted)" }}
        >
          Registration Details
        </h4>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="space-y-1.5">
            <span className="block text-sm font-medium">Khata transfer fee</span>
            <input
              className={`${fieldClass} tabular-nums`}
              style={fieldStyle}
              value={khata}
              onChange={(e) => setKhata(e.target.value)}
              inputMode="decimal"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-sm font-medium">Registration expenses</span>
            <input
              className={`${fieldClass} tabular-nums`}
              style={fieldStyle}
              value={regExpenses}
              onChange={(e) => setRegExpenses(e.target.value)}
              inputMode="decimal"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-sm font-medium">Other charges</span>
            <input
              className={`${fieldClass} tabular-nums`}
              style={fieldStyle}
              value={otherCharges}
              onChange={(e) => setOtherCharges(e.target.value)}
              inputMode="decimal"
            />
          </label>
        </div>
      </div>

      <div className="space-y-4">
        <div
          className="rounded-[16px] px-5 py-5 sm:px-6"
          style={{
            background: "var(--uk-green)",
            color: "#fff",
          }}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/75">
            Overall total
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
            {formatInr(calc.overallTotalCost)}
          </p>
          <p className="mt-2 text-sm text-white/80">
            Property {formatInr(calc.totalPropertyCost)}
            <span className="mx-1.5 text-white/50">+</span>
            Registration {formatInr(calc.totalRegistrationCharges)}
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section
            className="uk-card flex flex-col rounded-[14px] p-4 sm:p-5"
            style={{ borderColor: "var(--uk-line)" }}
          >
            <h4 className="mb-3 text-sm font-semibold" style={{ color: "var(--uk-ink)" }}>
              Property cost
            </h4>
            <ul className="flex flex-1 flex-col gap-3">
              {(
                [
                  { label: "Bank", value: calc.bank },
                  { label: "Payment", value: calc.payment },
                ] as const
              ).map((row) => (
                <li
                  key={row.label}
                  className="flex items-center justify-between gap-3 border-t pt-3 first:border-t-0 first:pt-0"
                  style={{ borderColor: "var(--uk-line)" }}
                >
                  <p className="text-sm font-medium" style={{ color: "var(--uk-ink)" }}>
                    {row.label}
                  </p>
                  <p
                    className="shrink-0 text-sm font-semibold tabular-nums"
                    style={{ color: "var(--uk-ink)" }}
                  >
                    {formatInr(row.value)}
                  </p>
                </li>
              ))}
              <li
                className="flex items-center justify-between gap-3 border-t pt-3"
                style={{ borderColor: "var(--uk-line)" }}
              >
                <p className="text-sm font-semibold" style={{ color: "var(--uk-ink)" }}>
                  Property cost
                </p>
                <p
                  className="shrink-0 text-sm font-semibold tabular-nums"
                  style={{ color: "var(--uk-green)" }}
                >
                  {formatInr(calc.totalPropertyCost)}
                </p>
              </li>
            </ul>
          </section>

          <section
            className="uk-card flex flex-col rounded-[14px] p-4 sm:p-5"
            style={{ borderColor: "var(--uk-line)" }}
          >
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h4 className="text-sm font-semibold" style={{ color: "var(--uk-ink)" }}>
                Registration charges
              </h4>
              <span
                className="text-sm font-semibold tabular-nums"
                style={{ color: "var(--uk-green)" }}
              >
                {formatInr(calc.totalRegistrationCharges)}
              </span>
            </div>
            <ul className="flex flex-1 flex-col gap-3">
              {(
                [
                  {
                    label: "Stamp duty",
                    hint: `${project?.stampDutyPercent ?? 7.65}% of SR × dimension`,
                    value: calc.stampDuty,
                  },
                  {
                    label: "AMC",
                    hint: `${amcYears || "0"} yrs + GST ${project?.gstPercent ?? 18}%`,
                    value: calc.amcTotal,
                  },
                  {
                    label: "Khata transfer",
                    hint: "Fee entered above",
                    value: calc.khataTransfer,
                  },
                  {
                    label: "Registration expenses",
                    hint: "Fee entered above",
                    value: calc.registrationExpenses,
                  },
                  {
                    label: "Other charges",
                    hint: "Fee entered above",
                    value: calc.otherCharges,
                  },
                ] as const
              ).map((row) => (
                <li
                  key={row.label}
                  className="flex items-start justify-between gap-3 border-t pt-3 first:border-t-0 first:pt-0"
                  style={{ borderColor: "var(--uk-line)" }}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium" style={{ color: "var(--uk-ink)" }}>
                      {row.label}
                    </p>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--uk-muted)" }}>
                      {row.hint}
                    </p>
                  </div>
                  <p
                    className="shrink-0 text-sm font-semibold tabular-nums"
                    style={{ color: "var(--uk-ink)" }}
                  >
                    {formatInr(row.value)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
