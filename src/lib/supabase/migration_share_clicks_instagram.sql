-- Réseau "instagram" accepté dans share_clicks (03/12/2026) : bouton Instagram du menu Partager
-- (menu natif sur téléphone, copie du lien sur ordinateur).
ALTER TABLE public.share_clicks DROP CONSTRAINT IF EXISTS share_clicks_network_check;
ALTER TABLE public.share_clicks ADD CONSTRAINT share_clicks_network_check
  CHECK (network IN ('facebook', 'whatsapp', 'pinterest', 'instagram', 'email', 'copie', 'natif'));
