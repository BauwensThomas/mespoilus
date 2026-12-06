import { NextRequest, NextResponse } from 'next/server';
import { getPhotoForCategory } from '@/lib/pexels';
import { downloadAndStorePhoto } from '@/lib/unsplash-storage';
import { prepareSocialImage } from '@/lib/social-image';

async function supabaseFetch(path: string, method: string, body?: unknown, params?: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const url = `${base}/rest/v1/${path}${params ? `?${params}` : ''}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'apikey': key,
        'Authorization': `Bearer ${key}`,
        'Prefer': method === 'POST' ? 'return=representation' : 'return=minimal',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    clearTimeout(t);
    const data = res.ok && method === 'GET' ? await res.json().catch(() => []) : null;
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    clearTimeout(t);
    return { ok: false, status: 0, data: err instanceof Error ? err.message : 'timeout' };
  }
}

async function getImageUrl(articleSlug?: string): Promise<string | null> {
  // Priorité 1: Récupérer l'image de l'article lui-même
  if (articleSlug) {
    const res = await supabaseFetch('articles', 'GET', undefined,
      `slug=eq.${articleSlug}&select=image_url,category`);
    const row = (res.data as { image_url?: string; category?: string }[] | null)?.[0];
    
    if (row?.image_url) {
      console.log(`[save-post] image de l'article "${articleSlug}" trouvée:`, row.image_url.slice(0, 80));
      return row.image_url;
    }
    
    // Fallback: si l'article n'a pas d'image, utiliser la catégorie pour Pexels
    const category = row?.category ?? 'general';
    console.log(`[save-post] article sans image, fallback Pexels pour catégorie: ${category}`);
    try {
      const photo = await getPhotoForCategory(category, undefined, 'square');
      if (!photo) { console.log('[save-post] Pexels aucun résultat - post sans image'); return null; }
      const stored = await downloadAndStorePhoto(photo.url, `social-square-${category}.jpg`);
      console.log('[save-post] image Pexels fallback:', stored ? 'stockée' : 'URL directe');
      return stored ?? photo.url;
    } catch {
      return null;
    }
  }

  // Fallback si pas de slug: utiliser la catégorie du dernier article
  const res = await supabaseFetch('articles', 'GET', undefined,
    'status=eq.published&order=published_at.desc&limit=1&select=category');
  const rows = res.data as { category: string }[] | null;
  const category = rows?.[0]?.category ?? 'general';

  try {
    const photo = await getPhotoForCategory(category, undefined, 'square');
    if (!photo) { console.log('[save-post] Pexels aucun résultat - post sans image'); return null; }
    const stored = await downloadAndStorePhoto(photo.url, `social-square-${category}.jpg`);
    console.log('[save-post] image Pexels:', stored ? 'stockée' : 'URL directe');
    return stored ?? photo.url;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const secret = req.headers.get('x-internal-secret');
  if (!secret || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { content, hashtags, overrideImageUrl } = await req.json() as { content: string; hashtags: string[]; overrideImageUrl?: string };

  // Extraire le slug du contenu du post (lien https://www.mespoilus.com/blog/{slug})
  const slugMatch = content.match(/https:\/\/www\.mespoilus\.com\/blog\/([a-z0-9\-]+)/i);
  const articleSlug = slugMatch?.[1];
  console.log(`[save-post] slug extrait du contenu: ${articleSlug ?? 'non trouvé'}`);

  const imageUrl = overrideImageUrl ?? await getImageUrl(articleSlug);
  if (overrideImageUrl) console.log('[save-post] image override:', overrideImageUrl.slice(0, 80));

  for (const platform of ['facebook', 'instagram']) {
    const r = await supabaseFetch('social_posts', 'POST', { content, platform, hashtags, status: 'draft' });
    console.log(`[save-post] social_posts ${platform}:`, r.ok ? 'OK' : `erreur ${r.status}`);
  }

  const makeUrl = process.env.MAKE_WEBHOOK_URL;
  if (makeUrl) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    try {
      // Extraire le lien de l'article du contenu
      const articleLinkMatch = content.match(/https:\/\/(?:www\.)?mespoilus\.com\/blog\/[a-z0-9\-]+/i);
      const articleLink = articleLinkMatch?.[0] ?? '';

      const body: Record<string, string> = {
        content: content
          .replace(/#[\wÀ-ɏ]+/g, '')                   // retire les hashtags
          .replace(/^.*\bmespoilus\.com\S*.*$/gim, '')  // retire la/les ligne(s) contenant le lien du site
          .replace(/\n{3,}/g, '\n\n')                   // compacte les lignes vides en trop
          .trim(),
        hashtags: hashtags.join(' '),
      };
      if (articleLink) body.article_url = articleLink;
      // Pinterest (04/12/2026) : vrai titre et résumé de l'article (vouvoiement, sans emoji), plus
      // adaptés à une épingle que le texte d'Emma (tutoiement et emoji, gardés pour Facebook/Instagram)
      if (articleSlug) {
        const a = await supabaseFetch('articles', 'GET', undefined, `slug=eq.${articleSlug}&select=title,meta_description,excerpt`);
        const row = (a.data as { title?: string; meta_description?: string | null; excerpt?: string | null }[] | null)?.[0];
        if (row?.title) body.pin_title = row.title.slice(0, 100);
        const desc = row?.meta_description ?? row?.excerpt;
        if (desc) body.pin_description = desc.slice(0, 500);
      }
      // Recadrage au ratio Instagram + titre de l'article sur l'image + URL statique Supabase (voir prepareSocialImage)
      if (imageUrl) body.image_url = await prepareSocialImage(imageUrl, { headline: body.pin_title ? { title: body.pin_title } : undefined });

      const res = await fetch(makeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      console.log('[save-post] webhook:', res.ok ? 'OK' : `erreur ${res.status}`);
    } catch (err) {
      clearTimeout(t);
      console.log('[save-post] webhook exception:', err instanceof Error ? err.message : err);
    }
  }

  return NextResponse.json({ ok: true });
}
