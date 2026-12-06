-- Questions posées par les visiteurs sur une fiche race (06/12/2026)
-- Formulaire en bas de chaque fiche : POST /api/races/question (service role).
-- Je cherche la réponse, puis je l'ajoute à la fiche. L'adresse e-mail (facultative) ne sert qu'à répondre.
CREATE TABLE IF NOT EXISTS public.breed_questions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  animal      text NOT NULL,
  breed_slug  text NOT NULL,
  breed_name  text NOT NULL,
  question    text NOT NULL CHECK (char_length(question) BETWEEN 10 AND 1000),
  email       text,
  status      text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'answered', 'ignored')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS breed_questions_status_created_idx ON public.breed_questions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS breed_questions_breed_idx ON public.breed_questions (animal, breed_slug);

-- RLS : aucune lecture/écriture publique, seul le service role (API + admin) y accède
ALTER TABLE public.breed_questions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin only" ON public.breed_questions;
CREATE POLICY "admin only" ON public.breed_questions USING (false);
