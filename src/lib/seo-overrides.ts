import { unstable_cache, revalidateTag } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/server';

export interface MetaOverride {
  title?: string;
  description?: string;
}

export const SEO_OVERRIDES_TAG = 'seo-overrides';

/**
 * Toute la table seo_meta_overrides (quelques dizaines de lignes) chargée en une fois et mise en
 * cache 1 h (03/12/2026) : avant, chaque rendu de page (accueil, boutique, fiches produits visitées
 * par les robots) faisait sa propre requête, soit ~6 000 requêtes par jour et un dépassement du
 * quota de logs Supabase. Invalidation immédiate via revalidateSeoOverrides() quand Lucas en écrit.
 */
const loadOverrides = unstable_cache(
  async (): Promise<Record<string, MetaOverride>> => {
    const { data, error } = await createAdminClient()
      .from('seo_meta_overrides')
      .select('url_path, title, meta_description');
    if (error) throw error; // pas de mise en cache d'une erreur passagère
    const map: Record<string, MetaOverride> = {};
    for (const row of data ?? []) {
      if (!row.title && !row.meta_description) continue;
      map[row.url_path] = {
        ...(row.title ? { title: row.title } : {}),
        ...(row.meta_description ? { description: row.meta_description } : {}),
      };
    }
    return map;
  },
  ['seo-meta-overrides'],
  { revalidate: 3600, tags: [SEO_OVERRIDES_TAG] },
);

/**
 * Surcharge de métadonnées pour les pages sans champ éditable natif
 * (boutique produits, pages statiques). `path` = chemin exact (ex: '/boutique/uuid', '/adoption').
 */
export async function getMetaOverride(path: string): Promise<MetaOverride | null> {
  const map = await loadOverrides();
  return map[path] ?? null;
}

/**
 * Pages dont le titre et la description lisent réellement cette table. Proposer ou appliquer une
 * suggestion ailleurs ne changerait rien sur le site. À compléter si une page appelle getMetaOverride.
 */
export function supportsMetaOverride(path: string): boolean {
  return /^\/(?:|adoption|boutique(?:\/[0-9a-f-]{36})?|races|guides(?:\/[a-z0-9-]+)?|outils\/(?:age|nutrition|prenom|quiz)|blog\/(?:chiens|chats|oiseaux|rongeurs|reptiles|general))$/.test(path);
}

/** À appeler après toute écriture dans seo_meta_overrides. */
export function revalidateSeoOverrides() {
  try { revalidateTag(SEO_OVERRIDES_TAG); } catch { /* hors contexte Next (script) */ }
}
