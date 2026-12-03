import { createAdminClient } from "@/lib/supabase/admin";
import { isRestrictedRole } from "@/lib/auth/client-ip";

export const NETWORK_DENY_MESSAGE =
  "Sign-in is only allowed from the approved office network.";

/** Empty allowlist = firewall off. Boss always allowed. */
export async function isNetworkLoginAllowed(
  role: string | null | undefined,
  ip: string,
): Promise<boolean> {
  if (!isRestrictedRole(role)) return true;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("network_login_allowed", {
    p_role: String(role ?? ""),
    p_ip: ip,
  });

  if (error) {
    // Fail closed for restricted roles if the check cannot run.
    throw new Error(`Network firewall check failed: ${error.message}`);
  }

  return Boolean(data);
}
