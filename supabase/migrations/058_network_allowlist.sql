-- Office network allowlist for Accounts/HR sign-in.
-- Empty table = firewall off. Boss always bypasses in app logic.
-- Safe to re-run.

create table if not exists public.network_allowlist (
  id uuid primary key default gen_random_uuid(),
  ip_address text not null,
  label text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint network_allowlist_ip_unique unique (ip_address)
);

create index if not exists network_allowlist_ip_idx
  on public.network_allowlist (ip_address);

alter table public.network_allowlist enable row level security;

drop policy if exists "network_allowlist_select_boss" on public.network_allowlist;
create policy "network_allowlist_select_boss"
  on public.network_allowlist for select to authenticated
  using (public.is_boss());

drop policy if exists "network_allowlist_insert_boss" on public.network_allowlist;
create policy "network_allowlist_insert_boss"
  on public.network_allowlist for insert to authenticated
  with check (public.is_boss());

drop policy if exists "network_allowlist_delete_boss" on public.network_allowlist;
create policy "network_allowlist_delete_boss"
  on public.network_allowlist for delete to authenticated
  using (public.is_boss());

-- Role + IP gate for login/middleware (bypasses RLS).
create or replace function public.network_login_allowed(p_role text, p_ip text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := lower(trim(coalesce(p_role, '')));
  v_ip text := trim(coalesce(p_ip, ''));
  v_count int;
begin
  if v_role = 'boss' then
    return true;
  end if;

  select count(*)::int into v_count from public.network_allowlist;
  if v_count = 0 then
    return true; -- firewall off
  end if;

  if v_ip = '' then
    return false;
  end if;

  if v_role in ('accounts', 'hr') then
    return exists (
      select 1
      from public.network_allowlist
      where ip_address = v_ip
    );
  end if;

  -- Unknown roles: allow (do not lock out unexpectedly).
  return true;
end;
$$;

revoke all on function public.network_login_allowed(text, text) from public;
grant execute on function public.network_login_allowed(text, text) to authenticated;
grant execute on function public.network_login_allowed(text, text) to service_role;
