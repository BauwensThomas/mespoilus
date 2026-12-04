import { createAdminClient } from '@/lib/supabase/server';

/**
 * Flux RSS des articles (04/12/2026). Lu chaque semaine par Make pour créer automatiquement les
 * épingles Pinterest (image, titre, description, lien), et utile aux lecteurs RSS et aux moteurs.
 * 30 derniers articles publiés, image en <enclosure> et <media:content> (format lu par Make).
 * Régénéré au plus toutes les heures.
 */
export const revalidate = 3600;

const SITE = 'https://www.mespoilus.com';
const CATEGORY_LABEL: Record<string, string> = {
  chiens: 'Chiens', chats: 'Chats', oiseaux: 'Oiseaux', rongeurs: 'Rongeurs', reptiles: 'Reptiles', general: 'Général',
};

const xml = (s: string | null | undefined) =>
  (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const imageType = (url: string) => (/\.png(\?|$)/i.test(url) ? 'image/png' : /\.webp(\?|$)/i.test(url) ? 'image/webp' : 'image/jpeg');

export async function GET() {
  let articles: { slug: string; title: string; category: string; excerpt: string | null; meta_description: string | null; image_url: string | null; image_alt: string | null; published_at: string | null }[] = [];
  try {
    const { data } = await createAdminClient()
      .from('articles')
      .select('slug, title, category, excerpt, meta_description, image_url, image_alt, published_at')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(30);
    articles = data ?? [];
  } catch { /* flux vide plutôt qu'une erreur */ }

  const items = articles.map(a => {
    const url = `${SITE}/blog/${a.slug}`;
    const desc = a.meta_description ?? a.excerpt ?? '';
    const img = a.image_url && /^https?:\/\//.test(a.image_url) ? a.image_url : null;
    return `
    <item>
      <title>${xml(a.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <description>${xml(desc)}</description>
      <category>${xml(CATEGORY_LABEL[a.category] ?? a.category)}</category>
      ${a.published_at ? `<pubDate>${new Date(a.published_at).toUTCString()}</pubDate>` : ''}
      ${img ? `<enclosure url="${xml(img)}" type="${imageType(img)}" length="0" />
      <media:content url="${xml(img)}" medium="image" type="${imageType(img)}">
        <media:description>${xml(a.image_alt ?? a.title)}</media:description>
      </media:content>` : ''}
    </item>`;
  }).join('');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>Mes Poilus : conseils pour vos animaux</title>
    <link>${SITE}</link>
    <description>Conseils santé, alimentation et comportement pour chiens, chats, oiseaux, rongeurs et reptiles.</description>
    <language>fr</language>
    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
    ${articles[0]?.published_at ? `<lastBuildDate>${new Date(articles[0].published_at).toUTCString()}</lastBuildDate>` : ''}${items}
  </channel>
</rss>`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600' },
  });
}
