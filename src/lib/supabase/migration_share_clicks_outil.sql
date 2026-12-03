-- Type de page "outil" dans share_clicks (03/12/2026) : bouton Partager sur /outils/age, nutrition, prenom, quiz.
ALTER TABLE public.share_clicks DROP CONSTRAINT IF EXISTS share_clicks_page_type_check;
ALTER TABLE public.share_clicks ADD CONSTRAINT share_clicks_page_type_check
  CHECK (page_type IN ('blog', 'race', 'adoption', 'outil', 'autre'));
