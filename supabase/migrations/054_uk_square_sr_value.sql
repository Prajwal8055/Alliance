-- SR value on UK Square sites (registration helper). Default 1200 for all sites.
-- Safe to re-run.

alter table public.uk_square_bookings
  add column if not exists sr_value numeric(14, 2);

update public.uk_square_bookings
set sr_value = 1200
where sr_value is null;

alter table public.uk_square_bookings
  alter column sr_value set default 1200;
