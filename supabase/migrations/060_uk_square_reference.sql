-- Lead / booking reference (from UK Square Booking Details workbook).

alter table public.uk_square_bookings
  add column if not exists reference text not null default '';
