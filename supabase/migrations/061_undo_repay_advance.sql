-- Undo a cash-book advance repay → back to approved (cash out again).

create or replace function public.undo_repay_advance(p_id uuid)
returns public.advances
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.advances;
  from_date date;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if not (public.is_accounts() or public.is_boss()) then
    raise exception 'Only Accounts or Boss can undo an advance repay';
  end if;

  select * into a from public.advances where id = p_id for update;
  if a.id is null or a.status is distinct from 'repaid' then
    raise exception 'Advance not found or not repaid';
  end if;

  from_date := least(a.book_date, coalesce(a.repaid_date, a.book_date));

  update public.advances
  set status = 'approved',
      repaid_amount = 0,
      repaid_date = null,
      repaid_by = null,
      repaid_via_receipt = false,
      updated_at = now()
  where id = p_id
  returning * into a;

  perform public.recompute_opening_balances_from(from_date);
  return a;
end;
$$;

grant execute on function public.undo_repay_advance(uuid) to authenticated;
