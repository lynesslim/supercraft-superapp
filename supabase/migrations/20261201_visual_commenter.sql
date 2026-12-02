ALTER TABLE public.feedback_comments
  ADD COLUMN IF NOT EXISTS is_internal boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS author_name text;

ALTER TABLE public.projects
  ALTER COLUMN feedback_passcode SET DEFAULT '1234';

UPDATE public.projects
SET feedback_passcode = '1234'
WHERE feedback_passcode IS NULL OR btrim(feedback_passcode) = '';
