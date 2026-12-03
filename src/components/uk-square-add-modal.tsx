"use client";

import { useEffect, useMemo, useState } from "react";
import { SearchableSelect } from "@/components/searchable-select";
import {
  UK_SQUARE_BOOKINGS,
  UK_SQUARE_REFERENCE_OPTIONS,
  type UkSquareBooking,
} from "@/lib/uk-square-data";
import type { UkProjectSite } from "@/lib/uk-projects";
import { ageFromBirthDate, dobToIsoDate } from "@/lib/uk-square-payments";

type Props = {
  nextSlNo: number;
  /** When set, modal edits this booking (keeps slNo). */
  initial?: UkSquareBooking | null;
  busy?: boolean;
  isBoss?: boolean;
  /** CDR sites for autofill (facing / sqft / price / SR). */
  cdrSites?: UkProjectSite[];
  onClose: () => void;
  onSave: (booking: UkSquareBooking) => Promise<void>;
};

type Draft = {
  dob: string;
  clientName: string;
  phone: string;
  reference: string;
  address: string;
  birthDate: string;
  siteNo: string;
  facing: string;
  realtors: string;
  realtorCommission: string;
  commissionRemarks: string;
  price: string;
  sqft: string;
  srValue: string;
  toAsBooking: string;
  totalCash: string;
  mrDKantha: string;
  dKanthaCash: string;
  remarks: string;
};

type Step = 1 | 2 | 3 | 4;

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const emptyDraft = (): Draft => ({
  dob: todayIso(),
  clientName: "",
  phone: "",
  reference: "",
  address: "",
  birthDate: "",
  siteNo: "",
  facing: "",
  realtors: "",
  realtorCommission: "",
  commissionRemarks: "",
  price: "",
  sqft: "",
  srValue: "1200",
  toAsBooking: "",
  totalCash: "",
  mrDKantha: "",
  dKanthaCash: "",
  remarks: "",
});

function moneyStr(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "";
  return String(n);
}

function bookingToDraft(b: UkSquareBooking): Draft {
  return {
    dob: dobToIsoDate(b.dob) ?? "",
    clientName: b.clientName ?? "",
    phone: b.phone ?? "",
    reference: b.reference ?? "",
    address: b.address ?? "",
    birthDate: dobToIsoDate(b.birthDate ?? "") ?? "",
    siteNo: b.siteNo ?? "",
    facing: b.facing ?? "",
    realtors: b.realtors ?? "",
    realtorCommission: moneyStr(b.realtorCommission),
    commissionRemarks: b.commissionRemarks ?? "",
    price: moneyStr(b.price),
    sqft: moneyStr(b.sqft),
    srValue: moneyStr(b.srValue ?? 1200),
    toAsBooking: moneyStr(b.toAsBooking),
    totalCash: moneyStr(b.others),
    mrDKantha: moneyStr(b.mrDKantha),
    dKanthaCash: moneyStr(b.dKantha),
    remarks: b.remarks ?? "",
  };
}

function parseMoney(raw: string): number | null {
  const t = raw.trim().replace(/,/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** ISO yyyy-mm-dd → dd.mm.yyyy (matches existing UK Square rows). */
function isoToDob(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso.trim();
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

const fieldClass = "rounded-md border px-3 py-2 text-sm";
const fieldStyle = {
  borderColor: "var(--line)",
  background: "#fff",
  color: "var(--ink)",
} as const;

const STEP_META: Record<Step, { title: string; blurb: string }> = {
  1: {
    title: "Client",
    blurb: "Who booked, lead reference, and contact details.",
  },
  2: {
    title: "Site (CDR)",
    blurb: "Pick a site number — facing, size, and rates fill from CDR.",
  },
  3: {
    title: "Realtor",
    blurb: "Realtor name and commission details.",
  },
  4: {
    title: "Payments",
    blurb:
      "Enter booking amounts. BSP Excess Cash = Total Cash − D KANTHA Cash. Total without AS = Total Cash + Mr. D Kantha (W).",
  },
};

export function UkSquareAddModal({
  nextSlNo,
  initial = null,
  busy,
  isBoss = false,
  cdrSites = [],
  onClose,
  onSave,
}: Props) {
  const isEdit = Boolean(initial);
  const [step, setStep] = useState<Step>(1);
  const [draft, setDraft] = useState<Draft>(() =>
    initial ? bookingToDraft(initial) : emptyDraft(),
  );
  const [error, setError] = useState<string | null>(null);
  const [filledFromCdr, setFilledFromCdr] = useState(false);

  const slNo = initial?.slNo ?? nextSlNo;
  const commissionLocked =
    !isBoss && initial?.realtorCommission != null;

  const siteOptions = useMemo(() => {
    const fromCdr = cdrSites.map((s) => ({
      value: s.siteNo,
      label: s.siteNo,
      keywords: s.facing,
    }));
    if (fromCdr.length > 0) return fromCdr;
    if (draft.siteNo.trim()) {
      return [{ value: draft.siteNo.trim(), label: draft.siteNo.trim() }];
    }
    return [];
  }, [cdrSites, draft.siteNo]);

  const autoBsp = useMemo(() => {
    return (parseMoney(draft.totalCash) ?? 0) - (parseMoney(draft.dKanthaCash) ?? 0);
  }, [draft.totalCash, draft.dKanthaCash]);

  const autoTotal = useMemo(() => {
    const cash = parseMoney(draft.totalCash) ?? 0;
    const kantha = parseMoney(draft.mrDKantha) ?? 0;
    return cash + kantha;
  }, [draft.totalCash, draft.mrDKantha]);

  const autoAge = useMemo(
    () => ageFromBirthDate(draft.birthDate),
    [draft.birthDate],
  );

  function setField<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function applyCdrSite(siteNo: string) {
    setField("siteNo", siteNo);
    const site = cdrSites.find((s) => s.siteNo === siteNo);
    const seed = UK_SQUARE_BOOKINGS.find(
      (b) => String(b.siteNo).trim() === String(siteNo).trim(),
    );
    if (!site) {
      if (seed?.reference && !isEdit) {
        setDraft((prev) => ({
          ...prev,
          siteNo,
          reference: prev.reference || seed.reference || "",
        }));
      }
      setFilledFromCdr(false);
      return;
    }
    setDraft((prev) => ({
      ...prev,
      siteNo,
      facing: site.facing || prev.facing,
      sqft: site.sqft != null ? String(site.sqft) : prev.sqft,
      price: site.pricePerSqft != null ? String(site.pricePerSqft) : prev.price,
      srValue:
        site.srValuePerSqft != null ? String(site.srValuePerSqft) : prev.srValue || "1200",
      reference:
        prev.reference ||
        seed?.reference ||
        "",
    }));
    setFilledFromCdr(true);
  }

  function validateStep(s: Step): string | null {
    if (s === 1) {
      if (!draft.dob.trim()) return "Date of booking is required.";
      if (!draft.clientName.trim()) return "Client name is required.";
      return null;
    }
    if (s === 2) {
      if (!draft.siteNo.trim()) return "Site number is required.";
      if (!draft.facing.trim()) return "Facing is required.";
      if (draft.price.trim() && parseMoney(draft.price) == null) {
        return "Enter a valid price.";
      }
      if (draft.sqft.trim() && parseMoney(draft.sqft) == null) {
        return "Enter a valid sqft.";
      }
      if (draft.srValue.trim() && parseMoney(draft.srValue) == null) {
        return "Enter a valid SR value.";
      }
      return null;
    }
    if (s === 3) {
      if (!draft.realtors.trim()) return "Realtors is required.";
      if (
        draft.realtorCommission.trim() &&
        parseMoney(draft.realtorCommission) == null
      ) {
        return "Enter a valid commission amount.";
      }
      return null;
    }
    for (const [label, raw] of [
      ["To AS Booking", draft.toAsBooking],
      ["Total Cash", draft.totalCash],
      ["Mr. D Kantha (W)", draft.mrDKantha],
      ["D KANTHA Cash", draft.dKanthaCash],
    ] as const) {
      if (raw.trim() && parseMoney(raw) == null) {
        return `Enter a valid amount for ${label}.`;
      }
    }
    return null;
  }

  function goNext() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((step + 1) as Step);
  }

  function goBack() {
    setError(null);
    setStep((step - 1) as Step);
  }

  async function submit() {
    const err = validateStep(4);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    const kantha = parseMoney(draft.mrDKantha);
    const dKanthaCash = parseMoney(draft.dKanthaCash);
    const others = parseMoney(draft.totalCash);
    const bsp =
      others != null || dKanthaCash != null
        ? (others ?? 0) - (dKanthaCash ?? 0)
        : null;
    const total = (others ?? 0) + (kantha ?? 0);
    const booking: UkSquareBooking = {
      slNo,
      dob: isoToDob(draft.dob),
      clientName: draft.clientName.trim(),
      phone: draft.phone.trim(),
      reference: draft.reference.trim(),
      address: draft.address.trim(),
      birthDate: draft.birthDate.trim(),
      siteNo: draft.siteNo.trim(),
      price: parseMoney(draft.price),
      sqft: parseMoney(draft.sqft),
      srValue: parseMoney(draft.srValue) ?? 1200,
      facing: draft.facing.trim(),
      realtors: draft.realtors.trim(),
      realtorCommission: parseMoney(draft.realtorCommission),
      commissionRemarks: draft.commissionRemarks.trim(),
      commissionStatus: initial?.commissionStatus ?? "unpaid",
      toAsBooking: parseMoney(draft.toAsBooking),
      others,
      mrDKantha: kantha,
      total: total || null,
      dKantha: dKanthaCash,
      bsp,
      remarks: draft.remarks.trim(),
    };
    try {
      await onSave(booking);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save booking.");
    }
  }

  const pricingReadOnly = !isBoss && filledFromCdr;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uk-square-add-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border p-6 shadow-[var(--shadow)]"
        style={{ background: "var(--panel)", borderColor: "var(--line)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full border transition hover:bg-[var(--bg-deep)] disabled:opacity-60"
          style={{ borderColor: "var(--line)", color: "var(--ink-muted)" }}
          aria-label="Close"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M18 6 6 18M6 6l12 12"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <p
          className="pr-10 text-xs uppercase tracking-[0.16em]"
          style={{ color: "var(--accent)", fontFamily: "var(--font-body)" }}
        >
          Step {step} of 4{isEdit ? " · Edit" : ""}
        </p>
        <h2 id="uk-square-add-title" className="mt-1 pr-10 text-2xl font-semibold">
          {STEP_META[step].title}
        </h2>
        <p
          className="mt-2 text-sm"
          style={{ color: "var(--ink-muted)", fontFamily: "var(--font-body)" }}
        >
          {STEP_META[step].blurb}
        </p>

        <div className="mt-4 flex gap-1.5" aria-hidden="true">
          {([1, 2, 3, 4] as const).map((n) => (
            <div
              key={n}
              className="h-1.5 flex-1 rounded-full"
              style={{
                background: n <= step ? "var(--accent)" : "var(--line)",
              }}
            />
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-3" style={{ fontFamily: "var(--font-body)" }}>
          {step === 1 ? (
            <>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                <span>
                  Date of booking <span style={{ color: "var(--danger)" }}>*</span>
                </span>
                <input
                  type="date"
                  required
                  value={draft.dob}
                  onChange={(e) => setField("dob", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                <span>
                  Client Name <span style={{ color: "var(--danger)" }}>*</span>
                </span>
                <input
                  type="text"
                  required
                  value={draft.clientName}
                  onChange={(e) => setField("clientName", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="Client Name"
                  autoFocus
                />
              </label>
              <SearchableSelect
                label="Reference"
                tone="app"
                allowCustom
                value={draft.reference}
                options={UK_SQUARE_REFERENCE_OPTIONS.map((opt) => ({
                  value: opt,
                  label: opt,
                }))}
                onChange={(v) => setField("reference", v)}
                placeholder="Search or type reference…"
                emptyText="No matches — type to add your own"
              />
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Address
                <textarea
                  value={draft.address}
                  onChange={(e) => setField("address", e.target.value)}
                  className={`${fieldClass} min-h-[4rem] resize-y`}
                  style={fieldStyle}
                  placeholder="Customer address"
                  rows={2}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Date of birth
                <input
                  type="date"
                  value={draft.birthDate}
                  onChange={(e) => setField("birthDate", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  max={todayIso()}
                />
              </label>
              {autoAge != null ? (
                <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                  Age:{" "}
                  <span className="font-semibold tabular-nums" style={{ color: "var(--ink)" }}>
                    {autoAge} years
                  </span>
                </p>
              ) : null}
            </>
          ) : null}

          {step === 2 ? (
            <>
              {siteOptions.length > 0 ? (
                <SearchableSelect
                  label="Site no"
                  required
                  value={draft.siteNo}
                  options={siteOptions}
                  onChange={applyCdrSite}
                  placeholder="Search site…"
                />
              ) : (
                <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                  <span>
                    Site No. <span style={{ color: "var(--danger)" }}>*</span>
                  </span>
                  <input
                    type="text"
                    required
                    value={draft.siteNo}
                    onChange={(e) => {
                      setFilledFromCdr(false);
                      setField("siteNo", e.target.value);
                    }}
                    className={fieldClass}
                    style={fieldStyle}
                    placeholder="e.g. 10"
                    autoFocus
                  />
                </label>
              )}
              {filledFromCdr ? (
                <p className="text-xs font-medium" style={{ color: "var(--accent)" }}>
                  Filled from CDR
                </p>
              ) : null}
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                <span>
                  Facing <span style={{ color: "var(--danger)" }}>*</span>
                </span>
                <input
                  type="text"
                  required
                  value={draft.facing}
                  onChange={(e) => setField("facing", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="e.g. West"
                  readOnly={pricingReadOnly}
                  title={
                    pricingReadOnly ? "Edit this value in Project Management" : undefined
                  }
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Sqft
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.sqft}
                  onChange={(e) => setField("sqft", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="1499"
                  readOnly={pricingReadOnly}
                  title={
                    pricingReadOnly ? "Edit this value in Project Management" : undefined
                  }
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Price (₹ / sqft)
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.price}
                  onChange={(e) => setField("price", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="3100"
                  readOnly={pricingReadOnly}
                  title={
                    pricingReadOnly ? "Edit this value in Project Management" : undefined
                  }
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                SR value
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.srValue}
                  onChange={(e) => setField("srValue", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="1200"
                  readOnly={pricingReadOnly}
                  title={
                    pricingReadOnly ? "Edit this value in Project Management" : undefined
                  }
                />
              </label>
              <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                Sl No.{" "}
                <span className="font-semibold tabular-nums">{slNo}</span>
                {isEdit ? " (unchanged)" : null}
                {!isBoss && filledFromCdr
                  ? " · CDR values locked for Accounts"
                  : null}
              </p>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                <span>
                  Realtors <span style={{ color: "var(--danger)" }}>*</span>
                </span>
                <input
                  type="text"
                  required
                  value={draft.realtors}
                  onChange={(e) => setField("realtors", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="Realtor name"
                  autoFocus
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Commission amount (₹)
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.realtorCommission}
                  onChange={(e) => setField("realtorCommission", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="e.g. 50000"
                  readOnly={commissionLocked}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Commission remarks
                <textarea
                  value={draft.commissionRemarks}
                  onChange={(e) => setField("commissionRemarks", e.target.value)}
                  className={`${fieldClass} min-h-[4rem] resize-y`}
                  style={fieldStyle}
                  placeholder="Notes about this commission"
                  rows={2}
                  readOnly={commissionLocked}
                />
              </label>
              {commissionLocked ? (
                <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                  Only Boss can change commission after it is set. You can mark it paid from the site page.
                </p>
              ) : null}
            </>
          ) : null}

          {step === 4 ? (
            <>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                To AS Booking
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.toAsBooking}
                  onChange={(e) => setField("toAsBooking", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="50000"
                  autoFocus
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Total Cash
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.totalCash}
                  onChange={(e) => setField("totalCash", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="0"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Mr. D Kantha (W)
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.mrDKantha}
                  onChange={(e) => setField("mrDKantha", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="0"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                D KANTHA Cash
                <input
                  type="text"
                  inputMode="decimal"
                  value={draft.dKanthaCash}
                  onChange={(e) => setField("dKanthaCash", e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="0"
                />
              </label>
              <div
                className="rounded-md border px-3 py-2 text-sm"
                style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
              >
                <span style={{ color: "var(--ink-muted)" }}>BSP Excess Cash (auto)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {new Intl.NumberFormat("en-IN", {
                    style: "currency",
                    currency: "INR",
                    maximumFractionDigits: 0,
                  }).format(autoBsp)}
                </p>
                <p className="mt-0.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  Total Cash − D KANTHA Cash
                </p>
              </div>
              <div
                className="rounded-md border px-3 py-2 text-sm"
                style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
              >
                <span style={{ color: "var(--ink-muted)" }}>Total without AS (auto)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {new Intl.NumberFormat("en-IN", {
                    style: "currency",
                    currency: "INR",
                    maximumFractionDigits: 0,
                  }).format(autoTotal)}
                </p>
              </div>
              <label className="flex flex-col gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                Remarks
                <textarea
                  value={draft.remarks}
                  onChange={(e) => setField("remarks", e.target.value)}
                  className={`${fieldClass} min-h-[4.5rem] resize-y`}
                  style={fieldStyle}
                  placeholder="Optional notes"
                  rows={3}
                />
              </label>
            </>
          ) : null}

          {error ? (
            <p className="text-sm font-medium" style={{ color: "var(--danger)" }} role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex flex-wrap gap-3" style={{ fontFamily: "var(--font-body)" }}>
          {step > 1 ? (
            <button
              type="button"
              disabled={busy}
              onClick={goBack}
              className="rounded-md border px-4 py-2.5 font-semibold disabled:opacity-60"
              style={{ borderColor: "var(--line)", background: "#fff" }}
            >
              Back
            </button>
          ) : null}
          {step < 4 ? (
            <button
              type="button"
              disabled={busy}
              onClick={goNext}
              className="rounded-md px-4 py-2.5 font-semibold text-white disabled:opacity-60"
              style={{ background: "var(--accent)" }}
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void submit()}
              className="rounded-md px-4 py-2.5 font-semibold text-white disabled:opacity-60"
              style={{ background: "var(--accent)" }}
            >
              {busy ? "Saving…" : isEdit ? "Save changes" : "Add booking"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
