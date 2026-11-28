-- Agreement life: registration within 45 days of booking DOB.
-- Agreement done may only be marked after registration (registered_on required).
-- Safe to re-run.

alter table public.uk_square_agreements
  add column if not exists registered_on date;

alter table public.uk_square_agreements
  add column if not exists booking_dob date;

comment on column public.uk_square_agreements.registered_on is
  'Date the agreement was registered; must fall within booking_dob .. booking_dob+45.';

comment on column public.uk_square_agreements.booking_dob is
  'Booking date used for the 45-day registration window.';

-- Mark still only creates pending (Accounts request). No registered_on yet.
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

-- Boss-only: mark Agreement done after registration within the 45-day window.
create or replace function public.approve_uk_square_agreement(
  p_booking_sl_no integer,
  p_site_no text default '',
  p_registered_on date default null,
  p_booking_dob date default null
)
returns public.uk_square_agreements
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.uk_square_agreements;
  v_reg date := p_registered_on;
  v_dob date := p_booking_dob;
  v_deadline date;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can approve UK Square agreements';
  end if;

  if v_reg is null then
    raise exception 'Registration date is required — mark Agreement done only after it is registered';
  end if;

  if v_dob is null then
    raise exception 'Booking date is required to check the 45-day agreement window';
  end if;

  if v_reg < v_dob then
    raise exception 'Registration date cannot be before the booking date';
  end if;

  v_deadline := v_dob + 45;
  if v_reg > v_deadline then
    raise exception 'Registration must be within 45 days of booking (by %)', to_char(v_deadline, 'DD-MM-YYYY');
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, approved_by,
    marked_at, approved_at, registered_on, booking_dob
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'approved',
    auth.uid(),
    auth.uid(),
    now(),
    now(),
    v_reg,
    v_dob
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
    marked_at = coalesce(public.uk_square_agreements.marked_at, now()),
    registered_on = excluded.registered_on,
    booking_dob = excluded.booking_dob
  returning * into a;

  return a;
end;
$$;

-- Drop old overloads so clients use the full signature.
drop function if exists public.approve_uk_square_agreement(integer);
drop function if exists public.approve_uk_square_agreement(integer, text);

revoke all on function public.mark_uk_square_agreement(integer, text) from public;
grant execute on function public.mark_uk_square_agreement(integer, text) to authenticated;

revoke all on function public.approve_uk_square_agreement(integer, text, date, date) from public;
grant execute on function public.approve_uk_square_agreement(integer, text, date, date) to authenticated;
