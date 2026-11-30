-- Registration amount: dated payment lines, separate from Total Cash / BSP.
-- Safe to re-run.

alter table public.uk_square_payment_entries
  drop constraint if exists uk_square_payment_entries_category_check;

alter table public.uk_square_payment_entries
  add constraint uk_square_payment_entries_category_check
  check (
    category in (
      'as_booking',
      'total_cash',
      'd_kantha',
      'd_kantha_cash',
      'bsp',
      'reg_amount'
    )
  );

create or replace function public.ensure_uk_square_seed_payment(
  p_booking_sl_no integer,
  p_site_no text,
  p_category text,
  p_entry_date date,
  p_amount numeric
)
returns public.uk_square_payment_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.uk_square_payment_entries;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Seed amount must be positive';
  end if;
  if p_category not in (
    'as_booking',
    'total_cash',
    'd_kantha',
    'd_kantha_cash',
    'bsp',
    'reg_amount'
  ) then
    raise exception 'Invalid payment category';
  end if;

  select * into e
  from public.uk_square_payment_entries
  where booking_sl_no = p_booking_sl_no
    and category = p_category
  order by entry_sl_no
  limit 1;

  if e.id is not null then
    return e;
  end if;

  perform set_config('app.uk_square_seed_insert', '1', true);

  insert into public.uk_square_payment_entries (
    booking_sl_no,
    site_no,
    category,
    entry_sl_no,
    entry_date,
    amount,
    note,
    status,
    created_by
  ) values (
    p_booking_sl_no,
    coalesce(p_site_no, ''),
    p_category,
    1,
    p_entry_date,
    p_amount,
    '',
    'approved',
    auth.uid()
  )
  returning * into e;

  perform public.sync_uk_square_booking_totals(p_booking_sl_no);
  return e;
end;
$$;

revoke all on function public.ensure_uk_square_seed_payment(integer, text, text, date, numeric) from public;
grant execute on function public.ensure_uk_square_seed_payment(integer, text, text, date, numeric) to authenticated;
