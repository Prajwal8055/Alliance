-- Agreement done (approved) is Boss-only.
-- Accounts may only request (pending). Mark never auto-approves.
-- Safe to re-run.

-- Accounts may insert pending rows only; Boss can insert either status.
drop policy if exists "uk_square_agreements_insert" on public.uk_square_agreements;
create policy "uk_square_agreements_insert"
  on public.uk_square_agreements for insert to authenticated
  with check (
    public.is_boss()
    or (public.is_accounts() and status = 'pending')
  );

-- Mark always creates/keeps pending. Never sets approved.
create or replace function public.mark_uk_square_agreement(
  p_booking_sl_no integer,
  p_site_no text default ''
)
returns public.uk_square_agreements
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.uk_square_agreements;
begin
  if not (public.is_accounts() or public.is_boss()) then
    raise exception 'Not allowed to mark UK Square agreement';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, approved_by, approved_at
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'pending',
    auth.uid(),
    null,
    null
  )
  on conflict (booking_sl_no) do update set
    site_no = excluded.site_no,
    -- Never downgrade an approved agreement.
    status = case
      when public.uk_square_agreements.status = 'approved' then 'approved'
      else 'pending'
    end,
    marked_by = coalesce(public.uk_square_agreements.marked_by, excluded.marked_by),
    marked_at = case
      when public.uk_square_agreements.status = 'approved'
        then public.uk_square_agreements.marked_at
      else now()
    end
  returning * into a;

  return a;
end;
$$;

-- Only Boss can set Agreement done. Works from ready (no row) or pending.
create or replace function public.approve_uk_square_agreement(
  p_booking_sl_no integer,
  p_site_no text default ''
)
returns public.uk_square_agreements
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.uk_square_agreements;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can approve UK Square agreements';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, approved_by, marked_at, approved_at
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'approved',
    auth.uid(),
    auth.uid(),
    now(),
    now()
  )
  on conflict (booking_sl_no) do update set
    site_no = case
      when excluded.site_no <> '' then excluded.site_no
      else public.uk_square_agreements.site_no
    end,
    status = 'approved',
    approved_by = auth.uid(),
    approved_at = now(),
    marked_by = coalesce(public.uk_square_agreements.marked_by, auth.uid()),
    marked_at = coalesce(public.uk_square_agreements.marked_at, now())
  returning * into a;

  return a;
end;
$$;

revoke all on function public.mark_uk_square_agreement(integer, text) from public;
grant execute on function public.mark_uk_square_agreement(integer, text) to authenticated;

revoke all on function public.approve_uk_square_agreement(integer) from public;
revoke all on function public.approve_uk_square_agreement(integer, text) from public;
grant execute on function public.approve_uk_square_agreement(integer, text) to authenticated;

-- Keep single-arg overload for older clients.
create or replace function public.approve_uk_square_agreement(p_booking_sl_no integer)
returns public.uk_square_agreements
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.approve_uk_square_agreement(p_booking_sl_no, '');
end;
$$;

revoke all on function public.approve_uk_square_agreement(integer) from public;
grant execute on function public.approve_uk_square_agreement(integer) to authenticated;
