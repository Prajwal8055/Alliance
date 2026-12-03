-- Address + realtor commission on UK Square bookings.
-- Safe to re-run.

alter table public.uk_square_bookings
  add column if not exists address text not null default '';

alter table public.uk_square_bookings
  add column if not exists realtor_commission numeric;

alter table public.uk_square_bookings
  add column if not exists commission_remarks text not null default '';

alter table public.uk_square_bookings
  add column if not exists commission_status text not null default 'unpaid';

alter table public.uk_square_bookings
  drop constraint if exists uk_square_bookings_commission_status_check;

alter table public.uk_square_bookings
  add constraint uk_square_bookings_commission_status_check
  check (commission_status in ('unpaid', 'paid_pending', 'approved'));

alter table public.uk_square_bookings
  add column if not exists commission_paid_at timestamptz;

alter table public.uk_square_bookings
  add column if not exists commission_paid_by uuid references public.profiles (id) on delete set null;

alter table public.uk_square_bookings
  add column if not exists commission_approved_at timestamptz;

create index if not exists uk_square_bookings_commission_status_idx
  on public.uk_square_bookings (commission_status);
