/** Lightweight Lucide-style icons for UK Square (no extra dependency). */

import type { ReactNode } from "react";

type IconProps = { size?: number; className?: string };

function base(
  { size = 18, className }: IconProps,
  paths: ReactNode,
) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {paths}
    </svg>
  );
}

export function IconBookings(p: IconProps) {
  return base(
    p,
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </>,
  );
}

export function IconUsers(p: IconProps) {
  return base(
    p,
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>,
  );
}

export function IconMapPin(p: IconProps) {
  return base(
    p,
    <>
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </>,
  );
}

export function IconHandshake(p: IconProps) {
  return base(
    p,
    <>
      <path d="m11 17 2 2a1 1 0 1 0 3-3" />
      <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
      <path d="m21 3 1 11h-2" />
      <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
      <path d="M3 4h8" />
    </>,
  );
}

export function IconChart(p: IconProps) {
  return base(
    p,
    <>
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </>,
  );
}

export function IconSettings(p: IconProps) {
  return base(
    p,
    <>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  );
}

export function IconLayers(p: IconProps) {
  return base(
    p,
    <>
      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" />
      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
    </>,
  );
}

export function IconLayoutGrid(p: IconProps) {
  return base(
    p,
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </>,
  );
}

export function IconWallet(p: IconProps) {
  return base(
    p,
    <>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
      <circle cx="18" cy="14" r="1.5" />
    </>,
  );
}

export function IconBell(p: IconProps) {
  return base(
    p,
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </>,
  );
}

export function IconSearch(p: IconProps) {
  return base(
    p,
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3-3" />
    </>,
  );
}

export function IconEye(p: IconProps) {
  return base(
    p,
    <>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </>,
  );
}

export function IconFilter(p: IconProps) {
  return base(
    p,
    <>
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </>,
  );
}

export function IconPlus(p: IconProps) {
  return base(
    p,
    <>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </>,
  );
}

export function IconChevronLeft(p: IconProps) {
  return base(p, <path d="m15 18-6-6 6-6" />);
}

export function IconChevronRight(p: IconProps) {
  return base(p, <path d="m9 18 6-6-6-6" />);
}

export function IconCalculator(p: IconProps) {
  return base(
    p,
    <>
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path d="M8 6h8" />
      <path d="M8 10h2" />
      <path d="M14 10h2" />
      <path d="M8 14h2" />
      <path d="M14 14h2" />
      <path d="M8 18h2" />
      <path d="M14 18h2" />
    </>,
  );
}

export function IconShield(p: IconProps) {
  return base(
    p,
    <>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </>,
  );
}

export function IconWifi(p: IconProps) {
  return base(
    p,
    <>
      <path d="M5 12.55a11 11 0 0 1 14.08 0" />
      <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
      <path d="M12 20h.01" />
    </>,
  );
}

export function IconTrash(p: IconProps) {
  return base(
    p,
    <>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </>,
  );
}

export function IconCopy(p: IconProps) {
  return base(
    p,
    <>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </>,
  );
}

export function IconLock(p: IconProps) {
  return base(
    p,
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>,
  );
}

export function IconCheck(p: IconProps) {
  return base(p, <path d="M20 6 9 17l-5-5" />);
}

/**
 * Banking-style credit icon: soft green circle, arrow at 240° (down-left).
 * 0° = up; base shaft points up, then rotated to 240°.
 */
export function IconArrowInward(p: IconProps) {
  const size = p.size ?? 20;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={p.className}
      aria-hidden
    >
      <circle cx="12" cy="12" r="11" fill="var(--accent-soft)" />
      <g
        stroke="var(--accent)"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="rotate(240 12 12)"
      >
        <path d="M12 17.5V7" />
        <path d="m8.25 10.75 3.75-3.75 3.75 3.75" />
      </g>
    </svg>
  );
}

/**
 * Banking-style debit icon: soft red circle, arrow at 60° (up-right) — opposite of inward.
 */
export function IconArrowOutward(p: IconProps) {
  const size = p.size ?? 20;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={p.className}
      aria-hidden
    >
      <circle cx="12" cy="12" r="11" fill="var(--danger-soft)" />
      <g
        stroke="var(--danger)"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="rotate(60 12 12)"
      >
        <path d="M12 17.5V7" />
        <path d="m8.25 10.75 3.75-3.75 3.75 3.75" />
      </g>
    </svg>
  );
}
