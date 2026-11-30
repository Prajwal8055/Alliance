import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "realtor-test-"));

for (const rel of [
  "src/lib/uk-square-payments.ts",
  "src/lib/uk-square-data.ts",
  "src/lib/realtor-report.ts",
  "src/lib/realtor-report-xlsx.ts",
]) {
  const srcPath = path.join(root, rel);
  let code = ts.transpileModule(fs.readFileSync(srcPath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
    fileName: srcPath,
  }).outputText;
  code = code
    .replaceAll('from "@/lib/uk-square-payments"', 'from "./uk-square-payments.mjs"')
    .replaceAll('from "@/lib/realtor-report"', 'from "./realtor-report.mjs"');
  fs.writeFileSync(path.join(dir, path.basename(rel).replace(/\.ts$/, ".mjs")), code);
}

const reportMod = await import(pathToFileURL(path.join(dir, "realtor-report.mjs")).href);
const xlsxMod = await import(pathToFileURL(path.join(dir, "realtor-report-xlsx.mjs")).href);
const dataMod = await import(pathToFileURL(path.join(dir, "uk-square-data.mjs")).href);

const {
  REALTOR_ROSTER,
  uniqueRealtorNames,
  creditsForRealtors,
  canonicalRealtor,
  buildRealtorReport,
} = reportMod;

assert.equal(REALTOR_ROSTER.length, 20);
assert.equal(uniqueRealtorNames(["Ramya", " ramya ", "RAMYA"]).join("|"), "Ramya");
assert.deepEqual(
  creditsForRealtors("Akshay & Chethan").map((credit) => [credit.name, credit.share]),
  [
    ["Akshay", 0.5],
    ["Chethan", 0.5],
  ],
);
assert.deepEqual(
  creditsForRealtors("Akshay & akshay").map((credit) => [credit.name, credit.share]),
  [["Akshay", 1]],
);
assert.equal(canonicalRealtor("  prasanna  ").name, "Prasanna");
assert.equal(canonicalRealtor("Naveen J").name, "Naveen U K");
assert.equal(canonicalRealtor("Naveen UK").name, "Naveen U K");
assert.equal(canonicalRealtor("Chetan").name, "Chethan");
assert.equal(canonicalRealtor("Jayanth").onRoster, false);
assert.equal(canonicalRealtor("BSP").name, "BSP");
assert.equal(canonicalRealtor("Sanjay Kumar").onRoster, false);

const bookings = dataMod.UK_SQUARE_BOOKINGS;
const named = bookings.filter((booking) => String(booking.realtors ?? "").trim()).length;
const lifetime = buildRealtorReport(bookings, { kind: "lifetime" });
assert.equal(lifetime.siteCount, named);
const credited = lifetime.rows.reduce((sum, row) => sum + row.sites, 0);
assert.ok(Math.abs(credited - named) < 0.05, `${credited} vs ${named}`);
assert.equal(lifetime.rows.find((row) => row.name === "Jayanth")?.sites, 2);
assert.equal(lifetime.rows.find((row) => row.name === "Naveen J"), undefined);
assert.equal(lifetime.rows.find((row) => row.name === "BSP")?.sites, 7);
assert.equal(lifetime.rows.find((row) => row.name === "Bipin")?.sites, 1);
assert.equal(
  lifetime.details
    .find((detail) => detail.entered.includes("&"))
    .credits.reduce((sum, credit) => sum + credit.share, 0),
  1,
);

const may = buildRealtorReport(bookings, { kind: "month", month: "2026-05" });
assert.ok(may.siteCount > 0);
assert.deepEqual(may.months.map((month) => month.key), ["2026-05"]);
assert.ok(may.siteCount < lifetime.siteCount);

const swapped = buildRealtorReport(bookings, {
  kind: "custom",
  from: "2026-10-31",
  to: "2026-05-01",
});
assert.ok(swapped.siteCount >= may.siteCount);

const blank = buildRealtorReport(
  [{ dob: "01.01.2026", clientName: "A", siteNo: "1", realtors: "" }],
  { kind: "lifetime" },
);
assert.equal(blank.siteCount, 0);
assert.equal(blank.noRealtorCount, 1);

const undated = buildRealtorReport(
  [{ dob: "", clientName: "A", siteNo: "1", realtors: "Ramya" }],
  { kind: "month", month: "2026-05" },
);
assert.equal(undated.missingDateCount, 1);
assert.equal(undated.siteCount, 0);

const bytes = xlsxMod.buildRealtorWorkbook(may);
const out = path.join(dir, "report.xlsx");
fs.writeFileSync(out, bytes);
console.log(
  JSON.stringify({
    roster: REALTOR_ROSTER.length,
    lifetimeSites: lifetime.siteCount,
    maySites: may.siteCount,
    realtors: lifetime.rows.length,
    xlsx: out,
    bytes: bytes.length,
  }),
);
