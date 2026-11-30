-- When Boss approves an Accounts payment line, drop superseded sheet-seed
-- placeholders in the same head so the dated update replaces them.
-- Seed rows: approved, empty remarks, typically Sl 1 from ensure_uk_square_seed_payment.
-- Safe to re-run.

create or replace function public.approve_uk_square_payment_entry(p_id uuid)
returns public.uk_square_payment_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.uk_square_payment_entries;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can approve UK Square payment entries';
  end if;

  update public.uk_square_payment_entries
  set status = 'approved'
  where id = p_id
    and status = 'pending'
  returning * into e;

  if e.id is null then
    raise exception 'Pending payment entry not found';
  end if;

  -- Remove prior sheet-seed placeholders for this head (empty remarks).
  -- Keep any earlier approved lines that have remarks (real dated history).
  delete from public.uk_square_payment_entries
  where booking_sl_no = e.booking_sl_no
    and category = e.category
    and id is distinct from e.id
    and status = 'approved'
    and coalesce(trim(note), '') = ''
    and entry_sl_no <= e.entry_sl_no;

  perform public.sync_uk_square_booking_totals(e.booking_sl_no);
  return e;
end;
$$;

revoke all on function public.approve_uk_square_payment_entry(uuid) from public;
grant execute on function public.approve_uk_square_payment_entry(uuid) to authenticated;
