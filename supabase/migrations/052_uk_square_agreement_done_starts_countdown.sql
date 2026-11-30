-- When Agreement is marked done, store agreement_date (countdown start).
-- Reg window is 45 days from that date. Safe to re-run.

create or replace function public.approve_uk_square_agreement(
  p_booking_sl_no integer,
  p_site_no text default '',
  p_registered_on date default null,
  p_booking_dob date default null,
  p_agreement_date date default null
)
returns public.uk_square_agreements
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.uk_square_agreements;
  v_dob date := p_booking_dob;
  v_agree date := coalesce(p_agreement_date, (timezone('Asia/Kolkata', now()))::date);
begin
  if not (public.is_accounts() or public.is_boss()) then
    raise exception 'Not allowed to mark UK Square agreement done';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, approved_by,
    marked_at, approved_at, registered_on, booking_dob, agreement_date
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'approved',
    auth.uid(),
    case when public.is_boss() then auth.uid() else null end,
    now(),
    case when public.is_boss() then now() else null end,
    null,
    v_dob,
    v_agree
  )
  on conflict (booking_sl_no) do update set
    site_no = case
      when excluded.site_no <> '' then excluded.site_no
      else public.uk_square_agreements.site_no
    end,
    status = 'approved',
    approved_by = coalesce(public.uk_square_agreements.approved_by, excluded.approved_by),
    approved_at = coalesce(public.uk_square_agreements.approved_at, excluded.approved_at),
    marked_by = coalesce(public.uk_square_agreements.marked_by, auth.uid()),
    marked_at = coalesce(public.uk_square_agreements.marked_at, now()),
    booking_dob = coalesce(excluded.booking_dob, public.uk_square_agreements.booking_dob),
    agreement_date = coalesce(public.uk_square_agreements.agreement_date, excluded.agreement_date)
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
  v_agree date;
  v_start date;
  v_deadline date;
  v_existing text;
  v_katha boolean;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can approve Reg';
  end if;

  if p_registered_on is null then
    raise exception 'Registration date is required';
  end if;

  select status, katha_received, agreement_date, booking_dob
    into v_existing, v_katha, v_agree, v_dob
  from public.uk_square_agreements
  where booking_sl_no = p_booking_sl_no;

  if v_dob is null then
    v_dob := p_booking_dob;
  end if;

  if v_dob is null then
    raise exception 'Booking date is required to check the 45-day registration window';
  end if;

  -- Countdown starts on Agreement done date (falls back to booking date).
  v_start := coalesce(v_agree, v_dob);

  if p_registered_on < v_start then
    raise exception 'Registration date cannot be before the agreement done date';
  end if;

  v_deadline := v_start + 45;
  if p_registered_on > v_deadline then
    raise exception 'Registration must be within 45 days of agreement done (by %)', to_char(v_deadline, 'DD-MM-YYYY');
  end if;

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
    auth.uid(),
    now(),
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
    booking_dob = coalesce(excluded.booking_dob, public.uk_square_agreements.booking_dob),
    approved_by = auth.uid(),
    approved_at = now(),
    marked_by = coalesce(public.uk_square_agreements.marked_by, auth.uid()),
    marked_at = now()
  returning * into a;

  return a;
end;
$$;

drop function if exists public.approve_uk_square_agreement(integer, text, date, date);

revoke all on function public.approve_uk_square_agreement(integer, text, date, date, date) from public;
grant execute on function public.approve_uk_square_agreement(integer, text, date, date, date) to authenticated;

revoke all on function public.set_uk_square_registration(integer, date, text, date) from public;
grant execute on function public.set_uk_square_registration(integer, date, text, date) to authenticated;
