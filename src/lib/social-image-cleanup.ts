import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Supprime les copies d'images préparées pour Facebook/Instagram (blog-images/social/) de plus de
 * SOCIAL_IMAGE_MAX_DAYS jours (décision de Thomas, 06/12/2026). Une fois publiée, l'image est
 * hébergée par Meta : la copie Supabase ne sert plus. Aucune table ne référence ces fichiers
 * (social_posts n'a pas de colonne image_url) ; les images du site ne sont jamais dans ce dossier.
 * Appelée chaque nuit par /api/cron/adoption-cleanup. Ne lève jamais d'erreur.
 */
export const SOCIAL_IMAGE_MAX_DAYS = 30;

export async function cleanupSocialImages(supabase: SupabaseClient): Promise<number> {
  try {
    const limit = Date.now() - SOCIAL_IMAGE_MAX_DAYS * 24 * 60 * 60 * 1000;
    const old: string[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.storage.from('blog-images').list('social', { limit: 1000, offset });
      if (error) throw new Error(error.message);
      for (const f of data ?? []) {
        // updated_at : une copie réécrite (même image republiée) repart pour 30 jours
        const date = Date.parse(f.updated_at ?? f.created_at ?? '');
        if (f.id && Number.isFinite(date) && date < limit) old.push(`social/${f.name}`);
      }
      if (!data || data.length < 1000) break;
    }
    if (old.length === 0) return 0;
    const { error } = await supabase.storage.from('blog-images').remove(old);
    if (error) throw new Error(error.message);
    console.log(`[social-image-cleanup] ${old.length} copie(s) de plus de ${SOCIAL_IMAGE_MAX_DAYS} jours supprimée(s)`);
    return old.length;
  } catch (e) {
    console.error('[social-image-cleanup] échec:', e instanceof Error ? e.message : e);
    return 0;
  }
}
