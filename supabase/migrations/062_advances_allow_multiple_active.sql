-- Allow more than one active salary/commission advance per person
-- (e.g. top-up / add more while an earlier advance is still outstanding).

drop index if exists public.advances_active_person_kind_unique;
