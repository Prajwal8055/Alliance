-- Allow Boss to edit UK Square advances.
-- Safe to re-run.

drop policy if exists "uk_square_advances_update" on public.uk_square_advances;
create policy "uk_square_advances_update"
  on public.uk_square_advances for update to authenticated
  using (public.is_boss())
  with check (public.is_boss());
