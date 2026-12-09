-- Réponses aux questions des lecteurs sur les fiches races (09/12/2026)
-- Page admin /questions-admin : réponse par e-mail, et réponse courte publiée dans « Questions de nos lecteurs » sur la fiche.
ALTER TABLE public.breed_questions
  ADD COLUMN IF NOT EXISTS origine text NOT NULL DEFAULT 'formulaire' CHECK (origine IN ('formulaire', 'email')),
  ADD COLUMN IF NOT EXISTS question_publique text,
  ADD COLUMN IF NOT EXISTS reponse_email text,
  ADD COLUMN IF NOT EXISTS reponse_site text,
  ADD COLUMN IF NOT EXISTS sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS email_envoye_le timestamptz,
  ADD COLUMN IF NOT EXISTS publiee boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS publiee_le timestamptz;

CREATE INDEX IF NOT EXISTS breed_questions_publiee_idx ON public.breed_questions (animal, breed_slug, publiee_le) WHERE publiee;
