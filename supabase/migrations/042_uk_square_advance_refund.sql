-- Allow Boss to post refunds of global advances from D KANTHA Cash back to BSP.
-- Safe to re-run.

alter table public.uk_square_advances
  add column if not exists entry_kind text not null default 'advance';

alter table public.uk_square_advances drop constraint if exists uk_square_advances_entry_kind_check;
alter table public.uk_square_advances
  add constraint uk_square_advances_entry_kind_check
  check (entry_kind in ('advance', 'refund'));

comment on column public.uk_square_advances.entry_kind is
  'advance = take from BSP into destination; refund = return from D KANTHA Cash to BSP.';

-- Refunds must use D KANTHA Cash destination.
alter table public.uk_square_advances drop constraint if exists uk_square_advances_refund_destination_check;
alter table public.uk_square_advances
  add constraint uk_square_advances_refund_destination_check
  check (
    entry_kind <> 'refund'
    or destination = 'd_kantha_cash'
  );

create or replace function public.post_uk_square_global_advance(
  p_destination text,
  p_entry_date date,
  p_amount numeric,
  p_note text default '',
  p_entry_kind text default 'advance'
)
returns public.uk_square_advances
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.uk_square_advances;
  v_kind text := coalesce(nullif(trim(p_entry_kind), ''), 'advance');
  v_dest text := p_destination;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can post UK Square advances';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;
  if v_kind not in ('advance', 'refund') then
    raise exception 'Entry kind must be advance or refund';
  end if;
  if v_kind = 'refund' then
    v_dest := 'd_kantha_cash';
  elsif v_dest not in ('d_kantha', 'd_kantha_cash') then
    raise exception 'Advance destination must be Mr. D Kantha (W) or D KANTHA Cash';
  end if;
  if p_entry_date is null then
    raise exception 'Date is required';
  end if;

  insert into public.uk_square_advances (
    destination, entry_date, amount, note, status, created_by, entry_kind
  ) values (
    v_dest,
    p_entry_date,
    p_amount,
    coalesce(p_note, ''),
    'approved',
    auth.uid(),
    v_kind
  )
  returning * into a;

  return a;
end;
$$;

-- Drop older 4-arg overload if present so clients use the 5-arg form.
drop function if exists public.post_uk_square_global_advance(text, date, numeric, text);

revoke all on function public.post_uk_square_global_advance(text, date, numeric, text, text) from public;
grant execute on function public.post_uk_square_global_advance(text, date, numeric, text, text) to authenticated;
