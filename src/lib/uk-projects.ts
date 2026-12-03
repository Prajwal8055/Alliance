export type UkProject = {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  stampDutyPercent: number;
  gstPercent: number;
};

export type UkProjectSite = {
  id: string;
  projectId: string;
  siteNo: string;
  facing: string;
  sqft: number | null;
  pricePerSqft: number | null;
  srValuePerSqft: number | null;
  amcPerSqft: number | null;
};

export type UkProjectRow = {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  stamp_duty_percent: number | string | null;
  gst_percent: number | string | null;
};

export type UkProjectSiteRow = {
  id: string;
  project_id: string;
  site_no: string;
  facing: string | null;
  sqft: number | string | null;
  price_per_sqft: number | string | null;
  sr_value_per_sqft: number | string | null;
  amc_per_sqft: number | string | null;
};

function num(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function mapProject(row: UkProjectRow): UkProject {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    active: Boolean(row.active),
    stampDutyPercent: num(row.stamp_duty_percent) ?? 7.65,
    gstPercent: num(row.gst_percent) ?? 18,
  };
}

export function mapProjectSite(row: UkProjectSiteRow): UkProjectSite {
  return {
    id: row.id,
    projectId: row.project_id,
    siteNo: String(row.site_no ?? ""),
    facing: String(row.facing ?? ""),
    sqft: num(row.sqft),
    pricePerSqft: num(row.price_per_sqft),
    srValuePerSqft: num(row.sr_value_per_sqft),
    amcPerSqft: num(row.amc_per_sqft),
  };
}

export const UK_PROJECT_SELECT =
  "id, name, slug, active, stamp_duty_percent, gst_percent";

export const UK_PROJECT_SITE_SELECT =
  "id, project_id, site_no, facing, sqft, price_per_sqft, sr_value_per_sqft, amc_per_sqft";
