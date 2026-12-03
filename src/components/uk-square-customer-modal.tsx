"use client";

import { useMemo, useState } from "react";
import type { UkSquareBooking } from "@/lib/uk-square-data";
import {
  ageFromBirthDate,
  dobToIsoDate,
  formatEntryDate,
} from "@/lib/uk-square-payments";

type Props = {
  booking: UkSquareBooking;
  canEdit?: boolean;
  busy?: boolean;
  onClose: () => void;
  onSave?: (info: { phone: string; birthDate: string }) => Promise<void>;
};

const fieldClass = "rounded-md border px-3 py-2 text-sm";
const fieldStyle = {
  borderColor: "var(--line)",
  background: "#fff",
  color: "var(--ink)",
} as const;

export function UkSquareCustomerModal({
  booking,
  canEdit = false,
  busy,
  onClose,
  onSave,
}: Props) {
  const [phone, setPhone] = useState(booking.phone ?? "");
  const [birthDate, setBirthDate] = useState(
    () => dobToIsoDate(booking.birthDate ?? "") ?? "",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const age = useMemo(() => ageFromBirthDate(birthDate), [birthDate]);
  const displayDob = birthDate
    ? formatEntryDate(birthDate)
    : booking.birthDate
      ? formatEntryDate(dobToIsoDate(booking.birthDate) ?? "")
      : "";

  async function submit() {
    if (!onSave || !canEdit) return;
    setError(null);
    setSaving(true);
    try {
      await onSave({
        phone: phone.trim(),
        birthDate: birthDate.trim(),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save customer info.");
      setSaving(false);
    }
  }

  const disabled = busy || saving;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="uk-square-customer-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-2xl border p-6 shadow-[var(--shadow)]"
        style={{ background: "var(--panel)", borderColor: "var(--line)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <p
          className="text-xs uppercase tracking-[0.16em]"
          style={{ color: "var(--accent)", fontFamily: "var(--font-body)" }}
        >
          Customer info
        </p>
        <h2
          id="uk-square-customer-title"
          className="mt-1 text-2xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-display)", color: "var(--ink)" }}
        >
          {booking.clientName || "Customer"}
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>
          Site {booking.siteNo || "—"}
          {booking.slNo ? ` · Sl ${booking.slNo}` : ""}
        </p>

        <div
          className="mt-5 flex flex-col gap-3"
          style={{ fontFamily: "var(--font-body)" }}
        >
          {canEdit ? (
            <>
              <label
                className="flex flex-col gap-1 text-xs"
                style={{ color: "var(--ink-muted)" }}
              >
                Phone number
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  placeholder="e.g. 9876543210"
                  autoFocus
                  disabled={disabled}
                />
              </label>
              <label
                className="flex flex-col gap-1 text-xs"
                style={{ color: "var(--ink-muted)" }}
              >
                Date of birth
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className={fieldClass}
                  style={fieldStyle}
                  disabled={disabled}
                  max={new Date().toISOString().slice(0, 10)}
                />
              </label>
            </>
          ) : (
            <dl className="space-y-3 text-sm">
              <div>
                <dt
                  className="text-xs font-semibold uppercase tracking-wide"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Phone
                </dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {phone.trim() || "—"}
                </dd>
              </div>
              <div>
                <dt
                  className="text-xs font-semibold uppercase tracking-wide"
                  style={{ color: "var(--ink-muted)" }}
                >
                  DOB
                </dt>
                <dd className="mt-0.5 font-medium">
                  {displayDob || "—"}
                </dd>
              </div>
            </dl>
          )}

          <div
            className="rounded-xl border px-3 py-2.5"
            style={{ borderColor: "var(--line)", background: "var(--bg-deep)" }}
          >
            <p
              className="text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: "var(--ink-muted)" }}
            >
              Age
            </p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums">
              {age != null ? `${age} years` : "—"}
            </p>
          </div>

          {error ? (
            <p className="text-sm" style={{ color: "var(--danger)" }}>
              {error}
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50"
            style={{ borderColor: "var(--line)", color: "var(--ink)" }}
          >
            {canEdit ? "Cancel" : "Close"}
          </button>
          {canEdit && onSave ? (
            <button
              type="button"
              onClick={() => void submit()}
              disabled={disabled}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: "var(--accent)" }}
            >
              {saving ? "Saving…" : "Save"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
