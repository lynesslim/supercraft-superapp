CREATE TABLE IF NOT EXISTS public.onboarding_reference_cache (
  keyword text PRIMARY KEY,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
