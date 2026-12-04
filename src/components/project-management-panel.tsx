"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  mapProject,
  mapProjectSite,
  UK_PROJECT_SELECT,
  UK_PROJECT_SITE_SELECT,
  type UkProject,
  type UkProjectSite,
} from "@/lib/uk-projects";

function numOrNull(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function sortSites(rows: UkProjectSite[]): UkProjectSite[] {
  return [...rows].sort((a, b) => {
    const an = Number(a.siteNo);
    const bn = Number(b.siteNo);
    if (Number.isFinite(an) && Number.isFinite(bn) && an !== bn) return an - bn;
    return a.siteNo.localeCompare(b.siteNo, undefined, { numeric: true });
  });
}

type SiteDraft = {
  siteNo: string;
  facing: string;
  sqft: string;
  pricePerSqft: string;
  srValuePerSqft: string;
  amcPerSqft: string;
};

const emptySite: SiteDraft = {
  siteNo: "",
  facing: "",
  sqft: "",
  pricePerSqft: "",
  srValuePerSqft: "1200",
  amcPerSqft: "",
};

const SITES_PER_PAGE = 15;

export function ProjectManagementPanel() {
  const supabase = useMemo(() => createClient(), []);
  const formRef = useRef<HTMLDivElement | null>(null);
  const siteNoInputRef = useRef<HTMLInputElement | null>(null);
  const [projects, setProjects] = useState<UkProject[]>([]);
  const [sites, setSites] = useState<UkProjectSite[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState("");
  const [gstPercent, setGstPercent] = useState("18");
  const [stampPercent, setStampPercent] = useState("7.65");
  const [draft, setDraft] = useState<SiteDraft>(emptySite);
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null);
  const [addingSite, setAddingSite] = useState(false);
  const [page, setPage] = useState(0);
  const siteFormOpen = addingSite || Boolean(editingSiteId);

  const loadProjects = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("uk_projects")
      .select(UK_PROJECT_SELECT)
      .order("name");
    if (err) {
      setError(
        `${err.message} · Run supabase/migrations/056_uk_projects_cdr.sql in the Supabase SQL Editor.`,
      );
      return;
    }
    const mapped = (data ?? []).map(mapProject);
    setProjects(mapped);
    setSelectedId((prev) => prev || mapped[0]?.id || "");
  }, [supabase]);

  const loadSites = useCallback(
    async (projectId: string) => {
      if (!projectId) {
        setSites([]);
        return;
      }
      const { data, error: err } = await supabase
        .from("uk_project_sites")
        .select(UK_PROJECT_SITE_SELECT)
        .eq("project_id", projectId)
        .order("site_no");
      if (err) {
        setError(err.message);
        return;
      }
      setSites(sortSites((data ?? []).map(mapProjectSite)));
    },
    [supabase],
  );

  useEffect(() => {
    void (async () => {
      await loadProjects();
    })();
  }, [loadProjects]);

  useEffect(() => {
    void (async () => {
      const p = projects.find((x) => x.id === selectedId);
      if (p) {
        setGstPercent(String(p.gstPercent));
        setStampPercent(String(p.stampDutyPercent));
      }
      setPage(0);
      setAddingSite(false);
      setEditingSiteId(null);
      setDraft(emptySite);
      await loadSites(selectedId);
    })();
  }, [selectedId, projects, loadSites]);

  const pageCount = Math.max(1, Math.ceil(sites.length / SITES_PER_PAGE));
  const safePage = Math.min(page, pageCount - 1);
  const pageStart = safePage * SITES_PER_PAGE;
  const pageSites = sites.slice(pageStart, pageStart + SITES_PER_PAGE);
  const rangeFrom = sites.length === 0 ? 0 : pageStart + 1;
  const rangeTo = Math.min(pageStart + SITES_PER_PAGE, sites.length);

  async function addProject() {
    const name = newName.trim();
    if (!name || busy) return;
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("uk_projects")
      .insert({
        name,
        slug: slug || `project-${Date.now()}`,
        gst_percent: 18,
        stamp_duty_percent: 7.65,
        active: true,
      })
      .select(UK_PROJECT_SELECT)
      .single();
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setNewName("");
    const mapped = mapProject(data);
    setProjects((prev) => [...prev, mapped].sort((a, b) => a.name.localeCompare(b.name)));
    setSelectedId(mapped.id);
  }

  async function saveProjectSettings() {
    if (!selectedId || busy) return;
    const gst = numOrNull(gstPercent);
    const stamp = numOrNull(stampPercent);
    if (gst == null || stamp == null) {
      setError("Enter valid GST % and stamp duty %.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase
      .from("uk_projects")
      .update({
        gst_percent: gst,
        stamp_duty_percent: stamp,
        updated_at: new Date().toISOString(),
      })
      .eq("id", selectedId);
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === selectedId
          ? { ...p, gstPercent: gst, stampDutyPercent: stamp }
          : p,
      ),
    );
  }

  async function saveSite() {
    if (!selectedId || busy) return;
    const siteNo = draft.siteNo.trim();
    if (!siteNo) {
      setError("Site no is required.");
      return;
    }
    setBusy(true);
    setError(null);
    const payload = {
      project_id: selectedId,
      site_no: siteNo,
      facing: draft.facing.trim(),
      sqft: numOrNull(draft.sqft),
      price_per_sqft: numOrNull(draft.pricePerSqft),
      sr_value_per_sqft: numOrNull(draft.srValuePerSqft) ?? 1200,
      amc_per_sqft: numOrNull(draft.amcPerSqft),
      updated_at: new Date().toISOString(),
    };
    const query = editingSiteId
      ? supabase.from("uk_project_sites").update(payload).eq("id", editingSiteId)
      : supabase.from("uk_project_sites").insert(payload);
    const { error: err } = await query;
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setDraft(emptySite);
    setEditingSiteId(null);
    setAddingSite(false);
    await loadSites(selectedId);
  }

  function closeSiteForm() {
    setEditingSiteId(null);
    setAddingSite(false);
    setDraft(emptySite);
    setError(null);
  }

  function openAddSite() {
    setError(null);
    setEditingSiteId(null);
    setDraft(emptySite);
    setAddingSite(true);
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      siteNoInputRef.current?.focus({ preventScroll: true });
    });
  }

  function startEdit(site: UkProjectSite) {
    setError(null);
    setAddingSite(false);
    setEditingSiteId(site.id);
    setDraft({
      siteNo: site.siteNo,
      facing: site.facing,
      sqft: site.sqft != null ? String(site.sqft) : "",
      pricePerSqft: site.pricePerSqft != null ? String(site.pricePerSqft) : "",
      srValuePerSqft:
        site.srValuePerSqft != null ? String(site.srValuePerSqft) : "1200",
      amcPerSqft: site.amcPerSqft != null ? String(site.amcPerSqft) : "",
    });
    // Form sits above the long table — bring it into view so Edit feels responsive.
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      siteNoInputRef.current?.focus({ preventScroll: true });
    });
  }

  async function deleteSite(id: string) {
    if (busy || !window.confirm("Delete this CDR site row?")) return;
    setBusy(true);
    const { error: err } = await supabase
      .from("uk_project_sites")
      .delete()
      .eq("id", id);
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    if (editingSiteId === id) {
      closeSiteForm();
    }
    await loadSites(selectedId);
  }

  const fieldClass =
    "h-11 w-full rounded-[12px] border bg-white px-3 text-sm outline-none focus:border-[var(--uk-green)]";
  const fieldStyle = { borderColor: "var(--uk-line)" } as const;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-lg font-semibold" style={{ color: "var(--uk-ink)" }}>
          Project Management
        </h3>
      </div>

      {error ? (
        <p className="text-sm" style={{ color: "var(--danger)" }} role="alert">
          {error}
        </p>
      ) : null}

      <div className="uk-card grid gap-3 p-4 sm:grid-cols-[1fr_auto]">
        <label className="space-y-1.5">
          <span className="block text-sm font-medium">Add project</span>
          <input
            className={fieldClass}
            style={fieldStyle}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Project name"
          />
        </label>
        <div className="flex items-end">
          <button
            type="button"
            disabled={busy || !newName.trim()}
            onClick={() => void addProject()}
            className="inline-flex h-11 items-center rounded-[12px] px-4 text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: "var(--uk-green)" }}
          >
            Add project
          </button>
        </div>
      </div>

      <div className="uk-card space-y-4 p-4">
        <label className="block space-y-1.5">
          <span className="block text-sm font-medium">Project</span>
          <select
            className={fieldClass}
            style={fieldStyle}
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="space-y-1.5">
            <span className="block text-sm font-medium">GST % (CDR)</span>
            <input
              className={`${fieldClass} tabular-nums`}
              style={fieldStyle}
              value={gstPercent}
              onChange={(e) => setGstPercent(e.target.value)}
              inputMode="decimal"
            />
          </label>
          <label className="space-y-1.5">
            <span className="block text-sm font-medium">Stamp duty %</span>
            <input
              className={`${fieldClass} tabular-nums`}
              style={fieldStyle}
              value={stampPercent}
              onChange={(e) => setStampPercent(e.target.value)}
              inputMode="decimal"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              disabled={busy || !selectedId}
              onClick={() => void saveProjectSettings()}
              className="inline-flex h-11 w-full items-center justify-center rounded-[12px] border bg-white px-4 text-sm font-semibold disabled:opacity-50"
              style={{ borderColor: "var(--uk-line)", color: "var(--uk-green)" }}
            >
              Save CDR settings
            </button>
          </div>
        </div>
      </div>

      {siteFormOpen ? (
        <div
          ref={formRef}
          className={`uk-card space-y-4 p-4 ${editingSiteId ? "sticky top-3 z-30 shadow-[var(--shadow)]" : ""}`}
          style={
            editingSiteId
              ? {
                  borderColor: "color-mix(in srgb, var(--uk-green) 45%, var(--uk-line))",
                  background: "color-mix(in srgb, var(--uk-green-soft) 55%, white)",
                }
              : undefined
          }
        >
          <h4 className="text-sm font-semibold tracking-wide uppercase" style={{ color: "var(--uk-muted)" }}>
            {editingSiteId
              ? `Editing site ${draft.siteNo || "—"}`
              : "CDR sites · add"}
          </h4>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["siteNo", "Site no*"],
                ["facing", "Facing"],
                ["sqft", "Dimension (sq.ft)"],
                ["pricePerSqft", "Price / sq.ft"],
                ["srValuePerSqft", "SR / sq.ft"],
                ["amcPerSqft", "AMC / sq.ft"],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="space-y-1.5">
                <span className="block text-sm font-medium">{label}</span>
                <input
                  ref={key === "siteNo" ? siteNoInputRef : undefined}
                  className={`${fieldClass} tabular-nums`}
                  style={fieldStyle}
                  value={draft[key]}
                  onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy || !selectedId}
              onClick={() => void saveSite()}
              className="inline-flex h-11 items-center rounded-[12px] px-4 text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: "var(--uk-green)" }}
            >
              {editingSiteId ? "Save site changes" : "Add site to CDR"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={closeSiteForm}
              className="inline-flex h-11 items-center rounded-[12px] border bg-white px-4 text-sm font-medium"
              style={{ borderColor: "var(--uk-line)" }}
            >
              {editingSiteId ? "Cancel edit" : "Cancel"}
            </button>
            {editingSiteId ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void deleteSite(editingSiteId)}
                className="inline-flex h-11 items-center rounded-[12px] border bg-white px-4 text-sm font-semibold transition hover:bg-[var(--danger-soft)]"
                style={{ borderColor: "var(--uk-line)", color: "var(--danger)" }}
              >
                Delete
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div>
          <button
            type="button"
            disabled={!selectedId}
            onClick={openAddSite}
            className="inline-flex h-11 items-center rounded-[12px] px-4 text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: "var(--uk-green)" }}
          >
            Add site to CDR
          </button>
        </div>
      )}

      <div className="uk-card overflow-hidden p-0">
        <div className="max-h-[min(36rem,calc(15*3.35rem+2.75rem))] overflow-auto">
          <table className="uk-table w-full min-w-[48rem] text-left text-sm">
            <thead className="sticky top-0 z-10" style={{ background: "var(--uk-card)" }}>
              <tr className="border-b" style={{ borderColor: "var(--uk-line)" }}>
                <th className="px-4 py-3">Site</th>
                <th className="px-4 py-3">Facing</th>
                <th className="px-4 py-3 text-right">Sq.ft</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3 text-right">SR</th>
                <th className="px-4 py-3 text-right">AMC</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sites.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center" style={{ color: "var(--uk-muted)" }}>
                    No CDR sites for this project yet.
                  </td>
                </tr>
              ) : (
                pageSites.map((s) => {
                  const isEditing = editingSiteId === s.id;
                  return (
                  <tr
                    key={s.id}
                    className="border-b last:border-0"
                    style={{
                      borderColor: "var(--uk-line)",
                      background: isEditing
                        ? "color-mix(in srgb, var(--uk-green-soft) 70%, white)"
                        : undefined,
                    }}
                  >
                    <td className="px-4 py-3 font-medium tabular-nums">{s.siteNo}</td>
                    <td className="px-4 py-3">{s.facing || "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.sqft ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.pricePerSqft ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.srValuePerSqft ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.amcPerSqft ?? "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        className="inline-flex h-9 items-center rounded-lg px-2.5 text-sm font-semibold transition hover:bg-[var(--uk-green-soft)]"
                        style={{ color: "var(--uk-green)" }}
                        onClick={() => startEdit(s)}
                        aria-pressed={isEditing}
                      >
                        {isEditing ? "Editing" : "Edit"}
                      </button>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {sites.length > 0 ? (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3"
            style={{ borderColor: "var(--uk-line)" }}
          >
            <p className="text-sm tabular-nums" style={{ color: "var(--uk-muted)" }}>
              Showing {rangeFrom}–{rangeTo} of {sites.length}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex h-9 items-center rounded-lg border bg-white px-3 text-sm font-medium disabled:opacity-40"
                style={{ borderColor: "var(--uk-line)", color: "var(--uk-ink)" }}
              >
                Previous
              </button>
              <span className="min-w-[4.5rem] text-center text-sm tabular-nums" style={{ color: "var(--uk-muted)" }}>
                {safePage + 1} / {pageCount}
              </span>
              <button
                type="button"
                disabled={safePage >= pageCount - 1}
                onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                className="inline-flex h-9 items-center rounded-lg border bg-white px-3 text-sm font-medium disabled:opacity-40"
                style={{ borderColor: "var(--uk-line)", color: "var(--uk-ink)" }}
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
