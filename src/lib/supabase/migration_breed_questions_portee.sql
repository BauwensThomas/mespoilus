-- Portée d'une question publiée (09/12/2026) : 'race' = uniquement la fiche d'origine,
-- 'espece' = toutes les fiches de la même espèce (tous les chiens, tous les chats...).
ALTER TABLE public.breed_questions
  ADD COLUMN IF NOT EXISTS portee text NOT NULL DEFAULT 'race' CHECK (portee IN ('race', 'espece'));
