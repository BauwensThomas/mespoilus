-- Type de page "guide" dans share_clicks (03/12/2026) : bouton Partager sur /guides/[slug].
ALTER TABLE public.share_clicks DROP CONSTRAINT IF EXISTS share_clicks_page_type_check;
ALTER TABLE public.share_clicks ADD CONSTRAINT share_clicks_page_type_check
  CHECK (page_type IN ('blog', 'race', 'adoption', 'outil', 'guide', 'autre'));
