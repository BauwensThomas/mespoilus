-- Comptage des clics vers les marchands (16/12/2026). La table affiliate_clicks existait
-- (migration_boutique_v2.sql) mais aucun code n'y écrivait. Aucune adresse IP ni identifiant visiteur.
ALTER TABLE public.affiliate_clicks
  ADD COLUMN IF NOT EXISTS page_path TEXT,
  ADD COLUMN IF NOT EXISTS network   TEXT,
  ADD COLUMN IF NOT EXISTS device    TEXT,
  ADD COLUMN IF NOT EXISTS browser   TEXT;
