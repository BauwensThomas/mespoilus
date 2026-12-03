-- Issue des annonces d'adoption + origine des avis (03/12/2026)
-- adopted_via : renseigné par le déposant quand il retire son annonce "Animal adopté"
--   (page /adoption/supprimer, aussi atteinte depuis l'email de relance hebdomadaire).
-- reviews.source : 'site' (page /avis) ou 'adoption' (avis laissé juste après l'adoption).
ALTER TABLE public.adoption_posts
  ADD COLUMN IF NOT EXISTS adopted_via text
  CHECK (adopted_via IN ('mespoilus', 'ailleurs', 'inconnu'));

ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'site'
  CHECK (source IN ('site', 'adoption'));
