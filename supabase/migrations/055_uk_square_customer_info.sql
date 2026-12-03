-- Customer contact info on UK Square bookings (phone + date of birth).
-- Safe to re-run.

alter table public.uk_square_bookings
  add column if not exists phone text not null default '';

alter table public.uk_square_bookings
  add column if not exists birth_date text not null default '';

-- Accounts may update customer contact fields (and other booking metadata).
-- Money edits remain Boss-gated in the app UI.
drop policy if exists "uk_square_update_boss" on public.uk_square_bookings;
drop policy if exists "uk_square_update_accounts_boss" on public.uk_square_bookings;
create policy "uk_square_update_accounts_boss"
  on public.uk_square_bookings for update to authenticated
  using (public.is_accounts() or public.is_boss())
  with check (public.is_accounts() or public.is_boss());
