-- Stages run in order: Agreement done, then Katha, then Reg.
-- Safe to re-run.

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
  v_status text;
  v_registered date;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can set Katha received';
  end if;

  select status, registered_on
    into v_status, v_registered
  from public.uk_square_agreements
  where booking_sl_no = p_booking_sl_no;

  if coalesce(p_received, false) and v_status is distinct from 'approved' then
    raise exception 'Mark Agreement done before Katha';
  end if;

  if not coalesce(p_received, false) and v_registered is not null then
    raise exception 'Reg is already recorded';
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

create or replace function public.set_uk_square_registration(
  p_booking_sl_no integer,
  p_registered_on date,
  p_site_no text default '',
  p_booking_dob date default null
)
returns public.uk_square_agreements
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.uk_square_agreements;
  v_dob date := p_booking_dob;
  v_deadline date;
  v_existing text;
  v_katha boolean;
begin
  if not (public.is_accounts() or public.is_boss()) then
    raise exception 'Not allowed to set UK Square registration';
  end if;

  if p_registered_on is null then
    raise exception 'Registration date is required';
  end if;

  if v_dob is null then
    raise exception 'Booking date is required to check the 45-day registration window';
  end if;

  if p_registered_on < v_dob then
    raise exception 'Registration date cannot be before the booking date';
  end if;

  v_deadline := v_dob + 45;
  if p_registered_on > v_deadline then
    raise exception 'Registration must be within 45 days of booking (by %)', to_char(v_deadline, 'DD-MM-YYYY');
  end if;

  select status, katha_received
    into v_existing, v_katha
  from public.uk_square_agreements
  where booking_sl_no = p_booking_sl_no;

  if v_existing = 'cancelled' then
    raise exception 'Site is cancelled for replacement — registration cannot be set';
  end if;

  if v_existing is distinct from 'approved' then
    raise exception 'Mark Agreement done before Reg';
  end if;

  if not coalesce(v_katha, false) then
    raise exception 'Mark Katha received before Reg';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, marked_at,
    approved_by, approved_at, registered_on, booking_dob, katha_received
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'approved',
    auth.uid(),
    now(),
    null,
    null,
    p_registered_on,
    v_dob,
    true
  )
  on conflict (booking_sl_no) do update set
    site_no = case
      when excluded.site_no <> '' then excluded.site_no
      else public.uk_square_agreements.site_no
    end,
    status = 'approved',
    registered_on = excluded.registered_on,
    booking_dob = excluded.booking_dob,
    marked_by = coalesce(public.uk_square_agreements.marked_by, auth.uid()),
    marked_at = now()
  returning * into a;

  return a;
end;
$$;

revoke all on function public.set_uk_square_katha_received(integer, boolean, text, date) from public;
grant execute on function public.set_uk_square_katha_received(integer, boolean, text, date) to authenticated;

revoke all on function public.set_uk_square_registration(integer, date, text, date) from public;
grant execute on function public.set_uk_square_registration(integer, date, text, date) to authenticated;
