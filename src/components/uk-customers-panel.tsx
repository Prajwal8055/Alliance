"use client";

import { useMemo, useState } from "react";
import { UK_SQUARE_TITLE } from "@/lib/uk-square-data";

function formatInr(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

export type CustomerLayoutRow = {
  projectName: string;
  siteNo: string;
  clientName: string;
  phone?: string;
  facing: string;
  sqft: number | null;
  price: number | null;
  status?: string;
};

type Props = {
  rows: CustomerLayoutRow[];
};

export function UkCustomersPanel({ rows }: Props) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...rows].sort((a, b) => {
      const byName = a.clientName.localeCompare(b.clientName);
      if (byName) return byName;
      return a.siteNo.localeCompare(b.siteNo, undefined, { numeric: true });
    });
    if (!q) return sorted;
    return sorted.filter((r) => {
      const hay = [r.projectName, r.clientName, r.siteNo, r.phone, r.facing]
        .map((v) => String(v ?? "").toLowerCase())
        .join(" ");
      return hay.includes(q);
    });
  }, [rows, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold" style={{ color: "var(--uk-ink)" }}>
            Customers
          </h3>
          <p className="mt-1 text-sm" style={{ color: "var(--uk-muted)" }}>
            All customers across layouts · {filtered.length} shown
          </p>
        </div>
        <label className="block min-w-[16rem] flex-1 sm:max-w-xs">
          <span className="sr-only">Search customers</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, site, phone…"
            className="h-11 w-full rounded-[12px] border bg-white px-3 text-sm outline-none focus:border-[var(--uk-green)]"
            style={{ borderColor: "var(--uk-line)" }}
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="uk-card px-4 py-10 text-center text-sm" style={{ color: "var(--uk-muted)" }}>
          {rows.length === 0
            ? "No customers yet."
            : "No customers match this search."}
        </div>
      ) : (
        <div className="uk-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="uk-table w-full min-w-[48rem] text-left text-sm">
              <thead>
                <tr className="border-b" style={{ borderColor: "var(--uk-line)" }}>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Layout</th>
                  <th className="px-4 py-3">Site</th>
                  <th className="px-4 py-3">Facing</th>
                  <th className="px-4 py-3 text-right">Sq.ft</th>
                  <th className="px-4 py-3 text-right">Price/sqft</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr
                    key={`${row.projectName}-${row.siteNo}-${row.clientName}`}
                    className="border-b last:border-0"
                    style={{ borderColor: "var(--uk-line)" }}
                  >
                    <td className="px-4 py-3 font-medium">{row.clientName || "—"}</td>
                    <td className="px-4 py-3">{row.projectName || UK_SQUARE_TITLE}</td>
                    <td className="px-4 py-3 tabular-nums">{row.siteNo}</td>
                    <td className="px-4 py-3">{row.facing || "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.sqft ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatInr(row.price)}
                    </td>
                    <td className="px-4 py-3 tabular-nums">{row.phone || "—"}</td>
                    <td className="px-4 py-3 capitalize">{row.status || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
