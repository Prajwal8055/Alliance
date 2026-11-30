-- Accounts (or Boss) can mark Reg done with a registration date.
-- Sets status to pending (awaits Boss Agreement done) unless already approved/cancelled.
-- Safe to re-run.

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

  select status into v_existing
  from public.uk_square_agreements
  where booking_sl_no = p_booking_sl_no;

  if v_existing = 'approved' then
    raise exception 'Agreement is already done — registration is locked';
  end if;

  if v_existing = 'cancelled' then
    raise exception 'Site is cancelled for replacement — registration cannot be set';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, marked_at,
    approved_by, approved_at, registered_on, booking_dob
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'pending',
    auth.uid(),
    now(),
    null,
    null,
    p_registered_on,
    v_dob
  )
  on conflict (booking_sl_no) do update set
    site_no = case
      when excluded.site_no <> '' then excluded.site_no
      else public.uk_square_agreements.site_no
    end,
    status = case
      when public.uk_square_agreements.status = 'approved' then 'approved'
      when public.uk_square_agreements.status = 'cancelled' then 'cancelled'
      else 'pending'
    end,
    registered_on = excluded.registered_on,
    booking_dob = excluded.booking_dob,
    marked_by = coalesce(public.uk_square_agreements.marked_by, auth.uid()),
    marked_at = now(),
    -- Clear approval if re-registering while pending/not_done
    approved_by = case
      when public.uk_square_agreements.status = 'approved'
        then public.uk_square_agreements.approved_by
      else null
    end,
    approved_at = case
      when public.uk_square_agreements.status = 'approved'
        then public.uk_square_agreements.approved_at
      else null
    end
  returning * into a;

  return a;
end;
$$;

revoke all on function public.set_uk_square_registration(integer, date, text, date) from public;
grant execute on function public.set_uk_square_registration(integer, date, text, date) to authenticated;
