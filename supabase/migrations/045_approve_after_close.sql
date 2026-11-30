-- Boss cannot lock today's cash book before 6:30 PM India time.
-- Accounts keep adding receipts and vouchers until close.

create or replace function public.approve_cash_book_day(p_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  local_now timestamp without time zone := timezone('Asia/Kolkata', now());
begin
  if not public.is_boss() then
    raise exception 'Only boss can approve';
  end if;

  if p_date = local_now::date and local_now::time < time '18:30' then
    raise exception 'Today stays open for Accounts until 6:30 PM';
  end if;

  update public.cash_book_days
  set status = 'approved',
      approved_at = now(),
      approved_by = auth.uid(),
      closed_at = coalesce(closed_at, now())
  where book_date = p_date
    and status in ('open', 'pending_approval');
end;
$$;
