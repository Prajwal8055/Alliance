import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getClientIp, isRestrictedRole } from "@/lib/auth/client-ip";
import { isNetworkLoginAllowed } from "@/lib/auth/network-firewall";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(getSupabaseUrl(), getSupabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isLogin = path.startsWith("/login");
  const isApi = path.startsWith("/api");

  // Never redirect API routes — /api/auth/login must stay reachable while signed out.
  if (!user && !isLogin && !isApi) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // Accounts/HR: kick session when off the allowlisted office network.
  if (user && !isLogin) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (isRestrictedRole(profile?.role)) {
      const ip = getClientIp(request);
      let allowed = true;
      try {
        allowed = await isNetworkLoginAllowed(profile?.role, ip);
      } catch {
        // If the check fails, do not force logout on transient DB errors.
        allowed = true;
      }

      if (!allowed) {
        await supabase.auth.signOut();
        if (isApi) {
          return NextResponse.json(
            {
              error: "Sign-in is only allowed from the approved office network.",
              code: "network_denied",
            },
            { status: 403 },
          );
        }
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        url.searchParams.set("network", "denied");
        return NextResponse.redirect(url);
      }
    }
  }

  return supabaseResponse;
}
