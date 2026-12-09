-- Article du site proposé sous une question publiée (09/12/2026) : slug d'un article publié, facultatif.
ALTER TABLE public.breed_questions ADD COLUMN IF NOT EXISTS article_slug text;
