import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { createAdminClient } from '@/lib/supabase/server';
import { Article } from '@/types';
import ArticleView from '@/components/blog/ArticleView';
import { isValidPreviewKey } from '@/lib/preview-key';

// Aperçu privé d'un article en brouillon, à envoyer à un auteur invité avant publication (08/12/2026).
// Jamais en cache, jamais indexé, absent du sitemap et du blog. Sans la bonne clé : 404.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Aperçu avant publication',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ cle?: string | string[] }>;
}

export default async function ApercuPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { cle } = await searchParams;
  if (typeof cle !== 'string' || !isValidPreviewKey(slug, cle)) notFound();

  const { data } = await createAdminClient().from('articles').select('*').eq('slug', slug).maybeSingle();
  if (!data) notFound();
  // Une fois publié, le même lien mène à la page publique
  if (data.status === 'published') redirect(`/blog/${slug}`);

  return <ArticleView article={data as Article} preview />;
}
