-- Katha done requires a received-on date.
-- Safe to re-run.

alter table public.uk_square_agreements
  add column if not exists katha_received_on date;

comment on column public.uk_square_agreements.katha_received_on is
  'Date Katha was received — required when katha_received is true.';

create or replace function public.set_uk_square_katha_received(
  p_booking_sl_no integer,
  p_received boolean,
  p_site_no text default '',
  p_agreement_date date default null,
  p_katha_date date default null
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

  if coalesce(p_received, false) and p_katha_date is null then
    raise exception 'Katha received date is required';
  end if;

  if not coalesce(p_received, false) and v_registered is not null then
    raise exception 'Reg is already recorded';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, katha_received, katha_received_on,
    agreement_date, marked_by, marked_at
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'not_done',
    coalesce(p_received, false),
    case when coalesce(p_received, false) then p_katha_date else null end,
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
    katha_received_on = case
      when excluded.katha_received then excluded.katha_received_on
      else null
    end,
    agreement_date = coalesce(excluded.agreement_date, public.uk_square_agreements.agreement_date),
    marked_by = coalesce(public.uk_square_agreements.marked_by, auth.uid()),
    marked_at = coalesce(public.uk_square_agreements.marked_at, now())
  returning * into a;

  return a;
end;
$$;

drop function if exists public.set_uk_square_katha_received(integer, boolean, text, date);

revoke all on function public.set_uk_square_katha_received(integer, boolean, text, date, date) from public;
grant execute on function public.set_uk_square_katha_received(integer, boolean, text, date, date) to authenticated;
