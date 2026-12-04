-- Pending repay requests from Accounts — Boss must approve before cash-in + advance reduction.

create table if not exists public.advance_repay_requests (
  id uuid primary key default gen_random_uuid(),
  person_name text not null,
  kind text not null default 'salary'
    check (kind in ('salary', 'commission')),
  amount numeric(14, 2) not null check (amount > 0),
  entry_date date not null,
  description text not null default '',
  remarks text not null default '',
  advance_ids uuid[] not null check (cardinality(advance_ids) > 0),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_by uuid not null references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists advance_repay_requests_status_idx
  on public.advance_repay_requests (status);

create index if not exists advance_repay_requests_person_idx
  on public.advance_repay_requests (lower(trim(person_name)));

alter table public.advance_repay_requests enable row level security;

drop policy if exists "advance_repay_requests_select" on public.advance_repay_requests;
create policy "advance_repay_requests_select"
  on public.advance_repay_requests for select to authenticated
  using (true);

drop policy if exists "advance_repay_requests_insert" on public.advance_repay_requests;
create policy "advance_repay_requests_insert"
  on public.advance_repay_requests for insert to authenticated
  with check (
    created_by = auth.uid()
    and (public.is_accounts() or public.is_boss())
  );

drop policy if exists "advance_repay_requests_update" on public.advance_repay_requests;
create policy "advance_repay_requests_update"
  on public.advance_repay_requests for update to authenticated
  using (public.is_boss())
  with check (public.is_boss());

drop policy if exists "advance_repay_requests_delete" on public.advance_repay_requests;
create policy "advance_repay_requests_delete"
  on public.advance_repay_requests for delete to authenticated
  using (
    public.is_boss()
    or (status = 'pending' and created_by = auth.uid())
  );

create or replace function public.approve_advance_repay_request(p_id uuid)
returns public.advance_repay_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.advance_repay_requests;
  remaining numeric(14, 2);
  adv public.advances;
  due numeric(14, 2);
  apply_amt numeric(14, 2);
  adv_id uuid;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can approve an advance repay request';
  end if;

  select * into r from public.advance_repay_requests where id = p_id for update;
  if r.id is null or r.status is distinct from 'pending' then
    raise exception 'Repay request not found or not pending';
  end if;

  perform public.ensure_cash_book_day(r.entry_date);

  insert into public.receipts (
    book_date,
    entry_date,
    description,
    remarks,
    amount,
    created_by
  ) values (
    r.entry_date,
    r.entry_date,
    r.description,
    r.remarks,
    r.amount,
    coalesce(r.created_by, auth.uid())
  );

  remaining := r.amount;
  foreach adv_id in array r.advance_ids
  loop
    if remaining <= 0.001 then
      exit;
    end if;
    select * into adv from public.advances where id = adv_id for update;
    if adv.id is null or adv.status is distinct from 'approved' then
      continue;
    end if;
    due := adv.amount - coalesce(adv.repaid_amount, 0);
    if due <= 0 then
      continue;
    end if;
    apply_amt := least(remaining, due);
    perform public.apply_receipt_to_advance(adv.id, apply_amt, r.entry_date);
    remaining := remaining - apply_amt;
  end loop;

  if remaining > 0.01 then
    raise exception 'Could not apply full repay amount (₹% left)', remaining;
  end if;

  update public.advance_repay_requests
  set status = 'approved',
      approved_by = auth.uid(),
      approved_at = now(),
      updated_at = now()
  where id = p_id
  returning * into r;

  return r;
end;
$$;

create or replace function public.reject_advance_repay_request(p_id uuid)
returns public.advance_repay_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.advance_repay_requests;
begin
  if not public.is_boss() then
    raise exception 'Only Boss can reject an advance repay request';
  end if;

  update public.advance_repay_requests
  set status = 'rejected',
      approved_by = auth.uid(),
      approved_at = now(),
      updated_at = now()
  where id = p_id
    and status = 'pending'
  returning * into r;

  if r.id is null then
    raise exception 'Repay request not found or not pending';
  end if;

  return r;
end;
$$;

grant execute on function public.approve_advance_repay_request(uuid) to authenticated;
grant execute on function public.reject_advance_repay_request(uuid) to authenticated;
