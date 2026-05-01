-- Allow authenticated users to read/create categories from the app.
-- This unblocks inventory category creation in frontend.

grant select, insert, update on table public.categories to authenticated;
