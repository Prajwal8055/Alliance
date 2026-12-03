import { NextResponse } from "next/server";
import { getClientIp, normalizeIp } from "@/lib/auth/client-ip";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";

type AllowRow = {
  id: string;
  ip_address: string;
  label: string;
  created_at: string;
};

type BossGate =
  | { ok: true; supabase: SupabaseClient; user: User }
  | { ok: false; response: NextResponse };

async function requireBoss(): Promise<BossGate> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.role !== "boss") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Boss only" }, { status: 403 }),
    };
  }
  return { ok: true, supabase, user };
}

/** Current public IP (+ allowlist for Boss). */
export async function GET(request: Request) {
  const ip = getClientIp(request);
  const gate = await requireBoss();
  if (!gate.ok) {
    if (gate.response.status === 401) return gate.response;
    return NextResponse.json({ ip });
  }

  const { data, error } = await gate.supabase
    .from("network_allowlist")
    .select("id, ip_address, label, created_at")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ip,
    entries: (data ?? []) as AllowRow[],
    active: (data?.length ?? 0) > 0,
  });
}

/** Add an approved office IP (Boss). Body: { ip?, label? }. Defaults to current IP. */
export async function POST(request: Request) {
  const gate = await requireBoss();
  if (!gate.ok) return gate.response;

  let body: { ip?: string; label?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const current = getClientIp(request);
  const ip = normalizeIp((body.ip ?? current).trim());
  if (!ip) {
    return NextResponse.json(
      { error: "Could not detect your public IP. Enter it manually." },
      { status: 400 },
    );
  }

  const label = (body.label ?? "").trim().slice(0, 80);

  const { data, error } = await gate.supabase
    .from("network_allowlist")
    .insert({
      ip_address: ip,
      label,
      created_by: gate.user.id,
    })
    .select("id, ip_address, label, created_at")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "This IP is already on the allowlist." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, entry: data as AllowRow, ip: current });
}

/** Remove an allowlisted IP. Query: ?id= */
export async function DELETE(request: Request) {
  const gate = await requireBoss();
  if (!gate.ok) return gate.response;

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const { error } = await gate.supabase
    .from("network_allowlist")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
