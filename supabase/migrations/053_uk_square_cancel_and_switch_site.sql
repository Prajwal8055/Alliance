-- Boss cancel site (with remarks) and switch site (move payment lines).
-- Safe to re-run.

alter table public.uk_square_agreements
  add column if not exists cancel_remarks text not null default '';

create or replace function public.cancel_uk_square_site(
  p_booking_sl_no integer,
  p_site_no text default '',
  p_remarks text default ''
)
returns public.uk_square_agreements
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.uk_square_agreements;
  v_remarks text := trim(coalesce(p_remarks, ''));
begin
  if not public.is_boss() then
    raise exception 'Only Boss can cancel a UK Square site';
  end if;
  if v_remarks = '' then
    raise exception 'Remarks are required to cancel a site';
  end if;

  insert into public.uk_square_agreements (
    booking_sl_no, site_no, status, marked_by, marked_at,
    approved_by, approved_at, registered_on, replaced_site_no, cancel_remarks
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    'cancelled',
    auth.uid(),
    now(),
    null,
    null,
    null,
    coalesce(nullif(trim(coalesce(p_site_no, '')), ''), null),
    v_remarks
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
    replaced_site_no = coalesce(
      excluded.replaced_site_no,
      public.uk_square_agreements.replaced_site_no
    ),
    cancel_remarks = excluded.cancel_remarks,
    marked_by = auth.uid(),
    marked_at = now()
  returning * into a;

  update public.uk_square_bookings
  set remarks = case
    when coalesce(trim(remarks), '') = '' then v_remarks
    else trim(remarks) || E'\n' || 'Cancelled: ' || v_remarks
  end
  where sl_no = p_booking_sl_no;

  return a;
end;
$$;

revoke all on function public.cancel_uk_square_site(integer, text, text) from public;
grant execute on function public.cancel_uk_square_site(integer, text, text) to authenticated;

create or replace function public.switch_uk_square_site(
  p_booking_sl_no integer,
  p_new_site_no text,
  p_remarks text default ''
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new text := trim(coalesce(p_new_site_no, ''));
  v_remarks text := trim(coalesce(p_remarks, ''));
  v_old text;
  v_conflict integer;
  v_updated integer;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can switch a UK Square site';
  end if;
  if v_new = '' then
    raise exception 'New site number is required';
  end if;

  select site_no into v_old
  from public.uk_square_bookings
  where sl_no = p_booking_sl_no
  limit 1;

  if v_old is null then
    select site_no into v_old
    from public.uk_square_payment_entries
    where booking_sl_no = p_booking_sl_no
    order by entry_sl_no
    limit 1;
  end if;

  if v_old is not null and v_old = v_new then
    raise exception 'New site number is the same as the current site';
  end if;

  select sl_no into v_conflict
  from public.uk_square_bookings
  where site_no = v_new
    and sl_no <> p_booking_sl_no
  limit 1;
  if v_conflict is not null then
    raise exception 'Site % already belongs to Sl %', v_new, v_conflict;
  end if;

  update public.uk_square_payment_entries
  set site_no = v_new
  where booking_sl_no = p_booking_sl_no;

  update public.uk_square_agreements
  set site_no = v_new,
      replaced_site_no = coalesce(replaced_site_no, v_old)
  where booking_sl_no = p_booking_sl_no;

  update public.uk_square_bookings
  set site_no = v_new,
      remarks = case
        when v_remarks = '' then remarks
        when coalesce(trim(remarks), '') = '' then v_remarks
        else trim(remarks) || E'\n' || 'Switched site: ' || v_remarks
      end
  where sl_no = p_booking_sl_no;
  get diagnostics v_updated = row_count;

  if v_updated = 0 then
    return 'needs_booking';
  end if;
  return 'ok';
end;
$$;

revoke all on function public.switch_uk_square_site(integer, text, text) from public;
grant execute on function public.switch_uk_square_site(integer, text, text) to authenticated;
