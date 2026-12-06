import type { SupabaseClient } from '@supabase/supabase-js';

const BUCKET = 'adoption-photos';

/**
 * Supprime du stockage les photos d'une annonce retirée (06/12/2026) : conforme à la politique de
 * confidentialité ("Photos d'adoption : supprimées avec l'annonce") et libère de la place.
 * Ne lève jamais d'erreur : une photo restante ne doit pas bloquer la suppression de l'annonce.
 */
export async function removeAdoptionPhotos(supabase: SupabaseClient, urls: string[] | null | undefined): Promise<void> {
  const paths = (urls ?? [])
    .map(u => {
      const i = u.indexOf(`/${BUCKET}/`);
      return i >= 0 ? decodeURIComponent(u.slice(i + BUCKET.length + 2).split('?')[0]) : null;
    })
    .filter((p): p is string => !!p);
  if (!paths.length) return;
  try {
    const { error } = await supabase.storage.from(BUCKET).remove(paths);
    if (error) console.error('[adoption-photos] remove error:', error.message);
  } catch (err) {
    console.error('[adoption-photos] remove exception:', err);
  }
}
