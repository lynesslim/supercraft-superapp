create table if not exists public.waas_onboarding_submissions (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  industry text,
  website_type text,
  contact_channel text,
  liked_reference_ids jsonb not null default '[]'::jsonb,
  reference_links jsonb not null default '[]'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
