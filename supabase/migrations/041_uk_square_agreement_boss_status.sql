-- Boss manual agreement statuses: not_done, approved, cancelled.
-- Planned agreement_date + katha_received. Safe to re-run.

alter table public.uk_square_agreements
  add column if not exists agreement_date date;

alter table public.uk_square_agreements
  add column if not exists katha_received boolean not null default false;

alter table public.uk_square_agreements
  add column if not exists replaced_site_no text;

comment on column public.uk_square_agreements.agreement_date is
  'Planned agreement date; shown until registration (Agreement done).';

comment on column public.uk_square_agreements.katha_received is
  'Whether Katha has been received for this site.';

-- Relax status check to include not_done + cancelled.
alter table public.uk_square_agreements drop constraint if exists uk_square_agreements_status_check;
alter table public.uk_square_agreements
  add constraint uk_square_agreements_status_check
  check (status in ('pending', 'approved', 'not_done', 'cancelled'));

-- Boss: mark Agreement not done.
create or replace function public.set_uk_square_agreement_not_done(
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
    raise exception 'Only Boss can set UK Square agreement not done';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, marked_at,
    approved_by, approved_at, registered_on
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'not_done',
    auth.uid(),
    now(),
    null,
    null,
    null
  )
  on conflict (booking_sl_no) do update set
    site_no = case
      when excluded.site_no <> '' then excluded.site_no
      else public.uk_square_agreements.site_no
    end,
    status = 'not_done',
    registered_on = null,
    approved_by = null,
    approved_at = null,
    marked_by = auth.uid(),
    marked_at = now()
  returning * into a;

  return a;
end;
$$;

-- Boss: cancel for replacement (keeps row; UI updates booking site/price/sqft).
create or replace function public.cancel_uk_square_agreement_for_replacement(
  p_booking_sl_no integer,
  p_site_no text default '',
  p_replaced_site_no text default null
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
    raise exception 'Only Boss can cancel UK Square agreement for replacement';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, marked_at,
    approved_by, approved_at, registered_on, replaced_site_no
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'cancelled',
    auth.uid(),
    now(),
    null,
    null,
    null,
    p_replaced_site_no
  )
  on conflict (booking_sl_no) do update set
    site_no = case
      when excluded.site_no <> '' then excluded.site_no
      else public.uk_square_agreements.site_no
    end,
    status = 'cancelled',
    registered_on = null,
    approved_by = null,
    approved_at = null,
    replaced_site_no = coalesce(excluded.replaced_site_no, public.uk_square_agreements.replaced_site_no),
    marked_by = auth.uid(),
    marked_at = now()
  returning * into a;

  return a;
end;
$$;

-- Boss: toggle Katha received.
create or replace function public.set_uk_square_katha_received(
  p_booking_sl_no integer,
  p_received boolean,
  p_site_no text default '',
  p_agreement_date date default null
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
    raise exception 'Only Boss can set Katha received';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, katha_received, agreement_date,
    marked_by, marked_at
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'not_done',
    coalesce(p_received, false),
    p_agreement_date,
    auth.uid(),
    now()
  )
  on conflict (booking_sl_no) do update set
    site_no = case
      when excluded.site_no <> '' then excluded.site_no
      else public.uk_square_agreements.site_no
    end,
    katha_received = excluded.katha_received,
    agreement_date = coalesce(excluded.agreement_date, public.uk_square_agreements.agreement_date),
    marked_by = coalesce(public.uk_square_agreements.marked_by, auth.uid()),
    marked_at = coalesce(public.uk_square_agreements.marked_at, now())
  returning * into a;

  return a;
end;
$$;

-- Upsert planned agreement date / katha from seed (Boss or Accounts).
create or replace function public.upsert_uk_square_agreement_seed(
  p_booking_sl_no integer,
  p_site_no text default '',
  p_agreement_date date default null,
  p_katha_received boolean default false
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
    raise exception 'Not allowed to upsert UK Square agreement seed';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, agreement_date, katha_received,
    marked_by, marked_at
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'not_done',
    p_agreement_date,
    coalesce(p_katha_received, false),
    auth.uid(),
    now()
  )
  on conflict (booking_sl_no) do update set
    site_no = case
      when excluded.site_no <> '' then excluded.site_no
      else public.uk_square_agreements.site_no
    end,
    -- Never overwrite an approved registration from seed.
    agreement_date = case
      when public.uk_square_agreements.status = 'approved'
        then public.uk_square_agreements.agreement_date
      else coalesce(excluded.agreement_date, public.uk_square_agreements.agreement_date)
    end,
    katha_received = case
      when public.uk_square_agreements.status = 'approved'
        then public.uk_square_agreements.katha_received
      else excluded.katha_received
    end
  returning * into a;

  return a;
end;
$$;

revoke all on function public.set_uk_square_agreement_not_done(integer, text) from public;
grant execute on function public.set_uk_square_agreement_not_done(integer, text) to authenticated;

revoke all on function public.cancel_uk_square_agreement_for_replacement(integer, text, text) from public;
grant execute on function public.cancel_uk_square_agreement_for_replacement(integer, text, text) to authenticated;

revoke all on function public.set_uk_square_katha_received(integer, boolean, text, date) from public;
grant execute on function public.set_uk_square_katha_received(integer, boolean, text, date) to authenticated;

revoke all on function public.upsert_uk_square_agreement_seed(integer, text, date, boolean) from public;
grant execute on function public.upsert_uk_square_agreement_seed(integer, text, date, boolean) to authenticated;
