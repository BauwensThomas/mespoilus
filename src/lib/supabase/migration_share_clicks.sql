-- Clics sur les boutons de partage (03/12/2026)
-- Composant src/components/ui/ShareButtons.tsx → POST /api/share/track (service role).
-- On mesure les clics sur nos boutons, pas les partages réellement publiés (impossible sans
-- les scripts des réseaux). Affiché dans l'admin : /partages-admin.
CREATE TABLE IF NOT EXISTS public.share_clicks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_path   text NOT NULL,
  page_type   text NOT NULL CHECK (page_type IN ('blog', 'race', 'adoption', 'outil', 'guide', 'autre')),
  network     text NOT NULL CHECK (network IN ('facebook', 'whatsapp', 'pinterest', 'instagram', 'email', 'copie', 'natif')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS share_clicks_created_at_idx ON public.share_clicks (created_at DESC);

-- RLS : aucune lecture/écriture publique, seul le service role (API + admin) y accède
ALTER TABLE public.share_clicks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admin only" ON public.share_clicks;
CREATE POLICY "admin only" ON public.share_clicks USING (false);
