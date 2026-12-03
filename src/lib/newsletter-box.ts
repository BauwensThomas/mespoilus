import { unstable_cache } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/server';

export type GuideRef = { id: string; title: string; slug: string };

/** Libellé de l'encadré newsletter selon la catégorie ("pour votre chien"...). */
export const NEWSLETTER_ANIMAL_LABEL: Record<string, string | null> = {
  chiens: 'votre chien',
  chats: 'votre chat',
  oiseaux: 'votre oiseau',
  rongeurs: 'votre rongeur',
  reptiles: 'votre reptile',
  general: null,
};

/**
 * Guides PDF actifs par catégorie, en cache 1 h (une seule requête partagée par tous les
 * articles, pour ne pas alourdir le quota Supabase).
 */
const loadGuidesByCategory = unstable_cache(
  async (): Promise<Record<string, GuideRef[]>> => {
    const { data, error } = await createAdminClient()
      .from('pdf_guides')
      .select('id, slug, title, category')
      .eq('active', true)
      .order('created_at', { ascending: true });
    if (error) throw error;
    const map: Record<string, GuideRef[]> = {};
    for (const g of data ?? []) (map[g.category] ??= []).push({ id: g.id, slug: g.slug, title: g.title });
    return map;
  },
  ['newsletter-box-guides'],
  { revalidate: 3600, tags: ['pdf-guides'] },
);

/** Un guide de la catégorie, choisi de façon stable selon `seed` (le slug de l'article). */
export async function pickGuide(category: string, seed: string): Promise<GuideRef | null> {
  try {
    const list = (await loadGuidesByCategory())[category] ?? [];
    if (!list.length) return null;
    let h = 0;
    for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return list[h % list.length];
  } catch {
    return null;
  }
}
