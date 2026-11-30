"use client";

import { useMemo, useState } from "react";
import { todayBookDate } from "@/lib/dates";
import {
  buildRealtorReport,
  formatSiteCount,
  type RealtorBookingInput,
  type RealtorRange,
} from "@/lib/realtor-report";
import {
  buildRealtorWorkbook,
  realtorExportFilename,
} from "@/lib/realtor-report-xlsx";

type Props = {
  bookings: readonly RealtorBookingInput[];
};

type Mode = RealtorRange["kind"];

type ChartKind = "bar" | "line";

function RealtorLineChart({
  rows,
}: {
  rows: { name: string; sites: number }[];
}) {
  const max = Math.max(1, ...rows.map((row) => row.sites));
  const width = Math.max(520, rows.length * 76);
  const height = 248;
  const padL = 40;
  const padR = 16;
  const padT = 18;
  const padB = 72;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const xAt = (index: number) =>
    rows.length === 1 ? padL + innerW / 2 : padL + (index / (rows.length - 1)) * innerW;
  const yAt = (value: number) => padT + innerH - (value / max) * innerH;
  const path = rows
    .map((row, index) => `${index === 0 ? "M" : "L"} ${xAt(index).toFixed(1)} ${yAt(row.sites).toFixed(1)}`)
    .join(" ");
  const ticks = [0, max / 2, max];

  return (
    <div className="overflow-x-auto" aria-label="Sites by realtor line chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label="Line chart of sites credited to each realtor"
        className="max-w-none"
      >
        {ticks.map((tick) => {
          const y = yAt(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fill="var(--ink-muted)"
                fontSize="11"
                fontFamily="Arial, sans-serif"
              >
                {formatSiteCount(tick)}
              </text>
            </g>
          );
        })}
        <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        {rows.map((row, index) => {
          const x = xAt(index);
          const y = yAt(row.sites);
          return (
            <g key={row.name}>
              <circle cx={x} cy={y} r="4.5" fill="var(--accent)">
                <title>{`${row.name}: ${formatSiteCount(row.sites)} sites`}</title>
              </circle>
              <text
                x={x}
                y={height - padB + 14}
                textAnchor="end"
                fill="var(--ink)"
                fontSize="11"
                fontFamily="Arial, sans-serif"
                transform={`rotate(-55 ${x} ${height - padB + 14})`}
              >
                {row.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function BarRow({
  label,
  value,
  max,
  display,
}: {
  label: string;
  value: number;
  max: number;
  display: string;
}) {
  const width = max > 0 ? Math.max(value > 0 ? 2 : 0, (value / max) * 100) : 0;
  return (
    <div className="grid grid-cols-[minmax(5.5rem,8.5rem)_minmax(0,1fr)_2.75rem] items-center gap-2 sm:grid-cols-[9.5rem_minmax(0,1fr)_3rem]">
      <span className="truncate text-sm" title={label} style={{ color: "var(--ink)" }}>
        {label}
      </span>
      <div
        className="h-2.5 overflow-hidden rounded-full"
        style={{ background: "var(--bg-deep)" }}
        role="presentation"
      >
        <div
          className="h-full rounded-full"
          style={{ width: `${width}%`, background: "var(--accent)" }}
        />
      </div>
      <span className="text-right text-sm font-semibold tabular-nums" style={{ color: "var(--ink)" }}>
        {display}
      </span>
    </div>
  );
}

export function RealtorReportPanel({ bookings }: Props) {
  const today = todayBookDate();
  const [mode, setMode] = useState<Mode>("month");
  const [chartKind, setChartKind] = useState<ChartKind>("bar");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);

  const range: RealtorRange = useMemo(() => {
    if (mode === "lifetime") return { kind: "lifetime" };
    if (mode === "custom") return { kind: "custom", from, to };
    return { kind: "month", month };
  }, [mode, month, from, to]);

  const report = useMemo(() => buildRealtorReport(bookings, range), [bookings, range]);
  const maxSites = Math.max(1, ...report.rows.map((row) => row.sites));
  const maxMonth = Math.max(1, ...report.months.map((row) => row.sites));
  const offList = report.rows.filter((row) => !row.onRoster);

  function exportExcel() {
    const bytes = buildRealtorWorkbook(report);
    const blob = new Blob([Uint8Array.from(bytes)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = realtorExportFilename(report.periodLabel);
    link.click();
    URL.revokeObjectURL(url);
  }

  const fieldClass = "h-10 rounded-lg border px-3 text-sm";
  const fieldStyle = {
    borderColor: "var(--line)",
    background: "#fff",
    color: "var(--ink)",
  };

  return (
    <div
      className="space-y-4 rounded-xl border p-4"
      style={{ borderColor: "var(--line)", background: "var(--panel)" }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            className="text-lg font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-display)", color: "var(--ink)" }}
          >
            Sites by realtor
          </h3>
          <p className="mt-1 max-w-xl text-sm" style={{ color: "var(--ink-muted)" }}>
            {formatSiteCount(report.siteCount)} site{report.siteCount === 1 ? "" : "s"} in{" "}
            {report.periodLabel}. A site with two names counts as 0.5 for each. Names follow the
            official list.
          </p>
        </div>
        <button
          type="button"
          onClick={exportExcel}
          className="inline-flex h-10 items-center justify-center rounded-lg px-3.5 text-sm font-semibold text-white"
          style={{ background: "var(--accent)" }}
        >
          Export Excel
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div
          className="inline-flex rounded-lg border p-0.5 text-sm font-semibold"
          style={{ borderColor: "var(--line)" }}
          role="group"
          aria-label="Report period"
        >
          {(
            [
              ["month", "Month"],
              ["lifetime", "Lifetime"],
              ["custom", "Date range"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className="rounded-md px-3 py-1.5"
              style={{
                background: mode === id ? "var(--accent)" : "transparent",
                color: mode === id ? "#fff" : "var(--ink-muted)",
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "month" ? (
          <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
            Month
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className={fieldClass}
              style={fieldStyle}
            />
          </label>
        ) : null}
        {mode === "custom" ? (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
              From
              <input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className={fieldClass}
                style={fieldStyle}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--ink-muted)" }}>
              To
              <input
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className={fieldClass}
                style={fieldStyle}
              />
            </label>
          </>
        ) : null}
      </div>

      {report.rows.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
          No sites with a realtor in this period.
        </p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold" style={{ color: "var(--ink)" }}>
                Sites credited
              </h4>
              <div
                className="inline-flex rounded-lg border p-0.5 text-xs font-semibold"
                style={{ borderColor: "var(--line)" }}
                role="group"
                aria-label="Chart type"
              >
                {(
                  [
                    ["bar", "Bars"],
                    ["line", "Line"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={chartKind === id}
                    onClick={() => setChartKind(id)}
                    className="rounded-md px-2.5 py-1"
                    style={{
                      background: chartKind === id ? "var(--accent)" : "transparent",
                      color: chartKind === id ? "#fff" : "var(--ink-muted)",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {chartKind === "line" ? (
              <RealtorLineChart rows={report.rows} />
            ) : (
              <div className="max-h-[28rem] space-y-2 overflow-y-auto pr-1" aria-label="Sites by realtor chart">
                {report.rows.map((row) => (
                  <BarRow
                    key={row.name}
                    label={row.name}
                    value={row.sites}
                    max={maxSites}
                    display={formatSiteCount(row.sites)}
                  />
                ))}
              </div>
            )}
          </div>
          {report.months.length > 1 ? (
            <div>
              <h4 className="mb-3 text-sm font-semibold" style={{ color: "var(--ink)" }}>
                Sites by month
              </h4>
              <div className="overflow-x-auto" aria-label="Sites by month chart">
                <div className="flex h-44 min-w-full items-end gap-2">
                  {report.months.map((point) => (
                    <div
                      key={point.key}
                      className="flex h-full min-w-12 flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span className="text-[11px] font-semibold tabular-nums" style={{ color: "var(--ink)" }}>
                        {point.sites}
                      </span>
                      <div
                        className="w-full max-w-8 rounded-t-md"
                        style={{
                          height: `${Math.max(6, (point.sites / maxMonth) * 68)}%`,
                          background: "var(--accent)",
                        }}
                        title={`${point.label}: ${point.sites} sites`}
                      />
                      <span
                        className="text-center text-[10px] leading-tight"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {point.label.slice(0, 3)}
                        <br />
                        {point.label.slice(-4)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {offList.length > 0 ? (
        <p className="text-sm" style={{ color: "var(--warn)" }}>
          Not on the official list, counted as written:{" "}
          {offList.map((row) => `${row.name} (${formatSiteCount(row.sites)})`).join(", ")}.
        </p>
      ) : null}
      {report.missingDateCount > 0 && mode !== "lifetime" ? (
        <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
          {report.missingDateCount} site{report.missingDateCount === 1 ? "" : "s"} with no booking
          date {report.missingDateCount === 1 ? "is" : "are"} left out of this range. Lifetime
          includes them.
        </p>
      ) : null}
      {report.noRealtorCount > 0 ? (
        <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
          {report.noRealtorCount} site{report.noRealtorCount === 1 ? "" : "s"} in this period{" "}
          {report.noRealtorCount === 1 ? "has" : "have"} no realtor name.
        </p>
      ) : null}

      {report.rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <caption className="sr-only">
              Sites booked by realtor for {report.periodLabel}
            </caption>
            <thead>
              <tr style={{ color: "var(--ink-muted)" }}>
                <th className="py-2 pr-3 font-medium" scope="col">
                  Realtor
                </th>
                <th className="py-2 pr-3 text-right font-medium" scope="col">
                  Sites
                </th>
                <th className="py-2 text-right font-medium" scope="col">
                  Bookings
                </th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <tr key={row.name} className="border-t" style={{ borderColor: "var(--line)" }}>
                  <th className="py-2 pr-3 font-medium" scope="row" style={{ color: "var(--ink)" }}>
                    {row.name}
                  </th>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatSiteCount(row.sites)}</td>
                  <td className="py-2 text-right tabular-nums">{row.bookings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
