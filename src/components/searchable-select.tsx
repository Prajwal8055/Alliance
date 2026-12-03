"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export type SearchableOption = {
  value: string;
  label: string;
  keywords?: string;
};

type Props = {
  label: string;
  required?: boolean;
  value: string;
  options: SearchableOption[];
  placeholder?: string;
  disabled?: boolean;
  emptyText?: string;
  /** Allow values that are not in the options list. */
  allowCustom?: boolean;
  /** Visual tone: uk (green project UI) or app (cash-book modal). */
  tone?: "uk" | "app";
  onChange: (value: string) => void;
};

/** Compact searchable dropdown used by Project / Site pickers. */
export function SearchableSelect({
  label,
  required,
  value,
  options,
  placeholder = "Search…",
  disabled,
  emptyText = "No matches",
  allowCustom = false,
  tone = "uk",
  onChange,
}: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);

  const selected = options.find((o) => o.value === value) ?? null;
  const displayValue = open
    ? query
    : selected?.label ?? (allowCustom ? value : "");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const hay = `${o.label} ${o.keywords ?? ""} ${o.value}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query]);

  const isUk = tone === "uk";
  const accent = isUk ? "var(--uk-green)" : "var(--accent)";
  const accentSoft = isUk ? "var(--uk-green-soft)" : "color-mix(in srgb, var(--accent) 14%, white)";
  const ink = isUk ? "var(--uk-ink)" : "var(--ink)";
  const muted = isUk ? "var(--uk-muted)" : "var(--ink-muted)";
  const line = isUk ? "var(--uk-line)" : "var(--line)";

  function close() {
    setOpen(false);
    setQuery("");
  }

  function openList() {
    if (disabled) return;
    setOpen(true);
    setQuery(allowCustom ? value : "");
  }

  function commitCustom(raw: string) {
    const next = raw.trim();
    if (!next) return;
    onChange(next);
  }

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) {
        if (open && allowCustom && query.trim()) {
          onChange(query.trim());
        }
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open, allowCustom, query, onChange]);

  useEffect(() => {
    if (!open) return;
    const selectedIdx = filtered.findIndex((o) => o.value === value);
    setHighlight(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, query, filtered, value]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const list = listRef.current;
    const el = list.querySelector<HTMLElement>(`[data-opt-index="${highlight}"]`);
    if (!el) return;
    const elTop = el.offsetTop;
    const elBottom = elTop + el.offsetHeight;
    if (elTop < list.scrollTop) {
      list.scrollTop = elTop;
    } else if (elBottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = elBottom - list.clientHeight;
    }
  }, [highlight, open]);

  function pick(optionValue: string) {
    onChange(optionValue);
    close();
  }

  return (
    <div
      ref={rootRef}
      className="relative space-y-1.5"
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node)) {
          if (open && allowCustom && query.trim()) {
            commitCustom(query);
          }
          close();
        }
      }}
    >
      <label
        htmlFor={id}
        className={isUk ? "block text-sm font-medium" : "block text-xs"}
        style={{ color: isUk ? ink : muted }}
      >
        {label}
        {required ? <span style={{ color: "var(--danger)" }}> *</span> : null}
      </label>
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && filtered[highlight] ? `${id}-opt-${highlight}` : undefined
          }
          disabled={disabled}
          value={displayValue}
          placeholder={placeholder}
          autoComplete="off"
          onClick={() => openList()}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            if (allowCustom) onChange(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              close();
              (e.target as HTMLInputElement).blur();
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!open) {
                openList();
                return;
              }
              if (filtered.length === 0) return;
              setHighlight((i) => (i + 1) % filtered.length);
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              if (!open) {
                openList();
                return;
              }
              if (filtered.length === 0) return;
              setHighlight((i) => (i - 1 + filtered.length) % filtered.length);
              return;
            }
            if (e.key === "Home" && open && filtered.length > 0) {
              e.preventDefault();
              setHighlight(0);
              return;
            }
            if (e.key === "End" && open && filtered.length > 0) {
              e.preventDefault();
              setHighlight(filtered.length - 1);
              return;
            }
            if (e.key === "Enter" && open) {
              e.preventDefault();
              const opt = filtered[highlight] ?? filtered[0];
              if (opt) {
                pick(opt.value);
                return;
              }
              if (allowCustom && query.trim()) {
                commitCustom(query);
                close();
              }
            }
          }}
          className={
            isUk
              ? "h-11 w-full rounded-[12px] border bg-white py-2 pr-10 pl-3 text-sm outline-none transition focus:border-[var(--uk-green)]"
              : "w-full rounded-md border bg-white py-2 pr-9 pl-3 text-sm outline-none"
          }
          style={{ borderColor: line, color: ink }}
        />
        <span
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
          style={{ color: muted }}
          aria-hidden
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path
              d="m6 9 6 6 6-6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
      {open && !disabled ? (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className={
            isUk
              ? "absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-[12px] border bg-white py-1 shadow-sm"
              : "absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-white py-1 shadow-[var(--shadow)]"
          }
          style={{ borderColor: line }}
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-sm" style={{ color: muted }}>
              {allowCustom && query.trim()
                ? `Use “${query.trim()}”`
                : emptyText}
            </li>
          ) : (
            filtered.map((o, index) => {
              const selectedOpt = o.value === value;
              const highlighted = index === highlight;
              return (
                <li
                  key={o.value}
                  id={`${id}-opt-${index}`}
                  role="option"
                  aria-selected={selectedOpt}
                  data-opt-index={index}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    className="flex w-full px-3 py-2.5 text-left text-sm transition"
                    style={{
                      background: highlighted ? accentSoft : "transparent",
                      color: highlighted || selectedOpt ? accent : ink,
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlight(index)}
                    onClick={() => pick(o.value)}
                  >
                    {o.label}
                  </button>
                </li>
              );
            })
          )}
          {allowCustom &&
          query.trim() &&
          !filtered.some(
            (o) => o.label.toLowerCase() === query.trim().toLowerCase(),
          ) ? (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                tabIndex={-1}
                className="flex w-full border-t px-3 py-2.5 text-left text-sm font-medium transition"
                style={{ borderColor: line, color: accent }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  commitCustom(query);
                  close();
                }}
              >
                Use “{query.trim()}”
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
