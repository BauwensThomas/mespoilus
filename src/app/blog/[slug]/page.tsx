import { notFound, permanentRedirect } from 'next/navigation';
import { slugify } from '@/lib/slugify';
import { createAdminClient } from '@/lib/supabase/server';
import { Article } from '@/types';
import type { Metadata } from 'next';
import { getMetaOverride } from '@/lib/seo-overrides';
import ArticleView from '@/components/blog/ArticleView';

// En cache, régénéré au plus tard toutes les heures (liens produits revérifiés) et tout de suite
// après une modification dans l'admin, un commentaire approuvé ou une publication (revalidatePath).
// Avant : recalculé à chaque visite, plus d'une seconde d'attente avant le premier affichage.
export const revalidate = 3600;

// Liste vide : aucun article généré au build, chacun est mis en cache à sa première visite.
export async function generateStaticParams() {
  return [];
}

interface Props {
  params: Promise<{ slug: string }>;
}

async function getArticle(slug: string): Promise<Article | null> {
  try {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from('articles')
      .select('*')
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle();
    return data as Article | null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) return { title: 'Article introuvable' };

  const canonicalUrl = `/blog/${article.slug}`;
  // Titre Google distinct du H1 (seo_meta_overrides) : on optimise le clic dans les résultats
  // sans toucher au titre affiché dans l'article. Le titre surchargé est complet (pas de suffixe).
  const override = await getMetaOverride(canonicalUrl).catch(() => null);
  const seoTitle = override?.title ?? article.title;
  // Description : uniquement articles.meta_description (une seule source, celle que Lucas modifie)
  const description = article.meta_description ?? article.excerpt;
  const ogImages = article.image_url
    ? [{ url: article.image_url, alt: article.image_alt ?? article.title, width: 1200, height: 630 }]
    : [];

  return {
    // Titre de plus de 70 caractères avec " | Mes Poilus" (13) : suffixe retiré pour rester sous la
    // limite signalée par Bing (04/12/2026)
    title: override?.title ? { absolute: override.title } : article.title.length > 57 ? { absolute: article.title } : article.title,
    description,
    keywords: article.seo_keywords,
    robots: { index: true, follow: true },
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: seoTitle,
      description: description ?? '',
      type: 'article',
      url: canonicalUrl,
      siteName: 'Mes Poilus',
      locale: 'fr_FR',
      publishedTime: article.published_at ?? undefined,
      modifiedTime: article.updated_at ?? undefined,
      authors: [article.guest_author?.trim() || 'Mes Poilus'],
      tags: article.seo_keywords,
      images: ogImages,
    },
    twitter: {
      card: 'summary_large_image',
      title: seoTitle,
      description: description ?? '',
      images: article.image_url ? [article.image_url] : [],
    },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  // Anciens liens accentués (ex: déjà partagés sur les réseaux) → 301 vers le slug ASCII
  let decoded = slug;
  try { decoded = decodeURIComponent(slug); } catch { /* slug mal encodé */ }
  const clean = slugify(decoded);
  if (clean && clean !== slug) permanentRedirect(`/blog/${clean}`);
  const article = await getArticle(slug);
  if (!article) {
    // Lien tronqué (anciens posts Facebook : "/blog/nourriture-perruche-ondul") : si le début
    // correspond à un seul article publié, redirection permanente vers lui plutôt qu'une 404.
    if (/^[a-z0-9-]{12,}$/.test(slug)) {
      const { data: matches } = await createAdminClient()
        .from('articles').select('slug').eq('status', 'published').like('slug', `${slug}%`).limit(2);
      if (matches?.length === 1) permanentRedirect(`/blog/${matches[0].slug}`);
    }
    notFound();
  }

  return <ArticleView article={article} />;
}
