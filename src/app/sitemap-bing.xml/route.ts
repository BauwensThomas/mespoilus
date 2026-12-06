import { createAdminClient } from '@/lib/supabase/server';
import { getIndexableRacePaths } from '@/lib/breed-indexing';

/**
 * Sitemap RÉSERVÉ À BING (04/12/2026), à soumettre uniquement dans Bing Webmaster Tools, jamais
 * dans Google Search Console.
 * Les fiches races sans article guide ni impression Google sont en noindex pour Google seulement
 * (balise googlebot, voir breed-indexing.ts) mais restent indexées par Bing, qui y envoie du trafic.
 * Elles sont donc absentes de /sitemap.xml (sinon Google signale "page exclue par noindex dans un
 * sitemap"), et Bing les signalait comme "pages importantes manquantes dans les plans de site".
 * Ce fichier liste ces fiches et pages de filtres, et elles seules (les autres sont dans /sitemap.xml).
 */
export const revalidate = 86400;

const SITE = 'https://www.mespoilus.com';
const ANIMAL_URL: Record<string, string> = { chien: 'chiens', chat: 'chats', oiseau: 'oiseaux', rongeur: 'rongeurs', reptile: 'reptiles' };
const CRITERES = ['appartement', 'enfants', 'debutants', 'seniors'] as const;

export async function GET() {
  const urls: { loc: string; lastmod?: string }[] = [];
  try {
    const [{ data: breeds }, { paths, guideSlugs, pending }] = await Promise.all([
      createAdminClient().from('breeds').select('animal, slug, generated_at, av:content->>a_valider, fc:content->>fiche_complete')
        .eq('status', 'published').not('content', 'is', null),
      getIndexableRacePaths(),
    ]);
    for (const b of breeds ?? []) {
      const animal = ANIMAL_URL[b.animal];
      if (!b.slug || !animal) continue;
      const path = `/races/${animal}/${b.slug}`;
      if ((b as { av?: string | null }).av === 'true' || pending.has(path)) continue; // fiche du cron non validée : noindex complet, dans aucun sitemap
      if ((b as { fc?: string | null }).fc === 'true' || guideSlugs.has(b.slug) || paths.has(path)) continue; // déjà dans /sitemap.xml
      urls.push({ loc: `${SITE}/races/${animal}/${encodeURIComponent(b.slug)}`, lastmod: b.generated_at ?? undefined });
    }
    for (const animal of Object.values(ANIMAL_URL)) {
      for (const c of CRITERES) {
        if (!paths.has(`/races/${animal}/${c}`)) urls.push({ loc: `${SITE}/races/${animal}/${c}` });
      }
    }
  } catch { /* sitemap vide plutôt qu'une erreur */ }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${new Date(u.lastmod).toISOString()}</lastmod>` : ''}</url>`).join('\n')}
</urlset>`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=86400' } });
}
