/** Extract the client public IP from proxy headers / request. */

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim() ?? "";
    if (first) return normalizeIp(first);
  }

  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return normalizeIp(real);

  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return normalizeIp(cf);

  return "";
}

export function normalizeIp(raw: string): string {
  let ip = raw.trim();
  if (!ip) return "";

  // [IPv6]:port
  if (ip.startsWith("[")) {
    const end = ip.indexOf("]");
    if (end > 0) ip = ip.slice(1, end);
  } else if (ip.includes(".") && ip.includes(":")) {
    // IPv4:port
    ip = ip.split(":")[0] ?? ip;
  }

  // Strip zone id
  const zone = ip.indexOf("%");
  if (zone >= 0) ip = ip.slice(0, zone);

  return ip.trim();
}

export function isRestrictedRole(role: string | null | undefined): boolean {
  const r = String(role ?? "").toLowerCase();
  return r === "accounts" || r === "hr";
}
