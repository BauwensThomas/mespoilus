-- Détail des clics de partage (03/12/2026, demande de Thomas : "toutes les infos").
-- Appareil et navigateur déduits du user-agent, pays et ville des en-têtes de géolocalisation
-- Vercel (x-vercel-ip-country / x-vercel-ip-city). Aucune adresse IP n'est enregistrée.
ALTER TABLE public.share_clicks
  ADD COLUMN IF NOT EXISTS device  text,
  ADD COLUMN IF NOT EXISTS browser text,
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS city    text;

-- Remise à zéro : les 3 clics existants étaient des tests de Thomas (03/12/2026)
DELETE FROM public.share_clicks WHERE created_at < '2026-12-03T12:00:00Z';
