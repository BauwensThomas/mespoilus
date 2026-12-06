import { notFound, permanentRedirect } from 'next/navigation';
import { slugify } from '@/lib/slugify';
import { createAdminClient } from '@/lib/supabase/server';
import ArticleAdminBar from '@/components/blog/ArticleAdminBar';
import { Article } from '@/types';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { marked } from 'marked';
import { refreshProductLinks } from '@/lib/product-links';
import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import DirectionalTransition from '@/components/ui/DirectionalTransition';
import AdBanner from '@/components/ui/AdBanner';
import CommentForm from '@/components/blog/CommentForm';
import NewsletterBox from '@/components/newsletter/NewsletterBox';
import ShareButtons from '@/components/ui/ShareButtons';
import { NEWSLETTER_ANIMAL_LABEL, pickGuide } from '@/lib/newsletter-box';
import { Dog, Cat, Bird, Mouse, Zap, PawPrint, PenTool, MessageCircle } from 'lucide-react';
import { toHashtag } from '@/lib/hashtag';
import ProductImage from '@/components/boutique/ProductImage';
import { NoelGarland } from '@/components/noel/NoelDecor';
import { ANIMAL_URL, type AnimalType } from '@/lib/breeds-list';
import { getRelatedArticles, type RelatedArticle } from '@/lib/related-articles';
import Breadcrumb from '@/components/ui/Breadcrumb';
import { getMetaOverride } from '@/lib/seo-overrides';
import { frameStyle } from '@/lib/image-focus';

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

const CATEGORY_ICONS: Record<string, typeof Dog> = {
  chiens: Dog,
  chats: Cat,
  oiseaux: Bird,
  rongeurs: Mouse,
  reptiles: Zap,
  general: PawPrint,
};

const CATEGORY_LABELS: Record<string, string> = {
  chiens: 'Chiens',
  chats: 'Chats',
  oiseaux: 'Oiseaux',
  rongeurs: 'Rongeurs',
  reptiles: 'Reptiles',
  general: 'Général',
};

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

  // Produits + articles liés (même logique que les fiches races) : maillage interne + monétisation.
  const [newsletterGuide, commentCount] = await Promise.all([
    pickGuide(article.category, article.slug),
    // Nombre de commentaires approuvés pour le bouton "Commenter" du haut (page en ISR,
    // revalidée à chaque approbation de commentaire)
    createAdminClient().from('article_comments').select('id', { count: 'exact', head: true })
      .eq('article_slug', slug).eq('status', 'approved')
      .then(r => r.count ?? 0, () => 0),
  ]);
  let relProducts:{ catalog_id: string; name: string; image_url: string | null; price: number; currency: string | null; merchant_name: string; affiliate_url: string }[] = [];
  let relArticles: RelatedArticle[] = [];
  try {
    const supRel = createAdminClient();
    const [{ data: p }, a] = await Promise.all([
      supRel.from('catalog_best_offer')
        .select('catalog_id, name, image_url, price, currency, merchant_name, affiliate_url')
        .or(`category.eq.${article.category},categories.cs.{${article.category}}`)
        .order('price', { ascending: true })
        .limit(4),
      // Articles vraiment proches (race, mots-clés, titre) + 1 place pour un article peu lié : voir related-articles.ts
      getRelatedArticles({ ...article, breed_slug: (article as Article & { breed_slug?: string | null }).breed_slug ?? null }, 4)
        .catch(() => [] as RelatedArticle[]),
    ]);
    relProducts = (p ?? []) as typeof relProducts;
    relArticles = a;
  } catch { /* le contenu principal reste visible */ }

  // Article consacré à une race (articles.breed_slug) : encadré vers sa fiche d'identité.
  // La fiche renvoie vers cet article ("Notre guide complet") : maillage dans les deux sens,
  // pour que Google voie deux pages complémentaires et non deux doublons.
  let breedCard: { name: string; url: string; photo: string | null; excerpt: string | null } | null = null;
  const breedSlug = (article as Article & { breed_slug?: string | null }).breed_slug;
  if (breedSlug) {
    try {
      const { data: b } = await createAdminClient()
        .from('breeds')
        .select('name, animal, slug, photo_url, content')
        .eq('slug', breedSlug)
        .not('content', 'is', null)
        .maybeSingle();
      if (b) {
        breedCard = {
          name: b.name,
          url: `/races/${ANIMAL_URL[b.animal as AnimalType]}/${b.slug}`,
          photo: b.photo_url ?? null,
          excerpt: (b.content as { excerpt?: string } | null)?.excerpt ?? null,
        };
      }
    } catch { /* encadré omis */ }
  }

  let htmlContent = await marked(article.content, { gfm: true });
  // Liens produits vérifiés contre la boutique : produit retiré ou en rupture -> boutique de la catégorie.
  htmlContent = await refreshProductLinks(htmlContent, article.category);
  // Le titre H1 est déjà rendu par le template — on descend les headings du contenu d'un niveau.
  htmlContent = htmlContent.replace(/<h1>/gi, '<h2>').replace(/<\/h1>/gi, '</h2>');
  // TOUS les liens d'un article s'ouvrent dans un NOUVEL ONGLET → le lecteur ne quitte jamais son article.
  // 1. Liens AFFILIÉS (marchands) → nouvel onglet + rel affiliation (sponsored nofollow).
  htmlContent = htmlContent.replace(
    /<a href="(https?:\/\/[^"]*(?:jdoqocy\.com|dpbolvw\.net|anrdoezrs\.net|tkqlhce\.com|kqzyfj\.com|awin1\.com|shareasale\.com|amazon\.|amzn\.to)[^"]*)"/gi,
    '<a href="$1" target="_blank" rel="noopener noreferrer sponsored nofollow"'
  );
  // 2. Autres liens EXTERNES (sources/références citées par Marie) → nouvel onglet, citation propre.
  htmlContent = htmlContent.replace(
    /<a href="(https?:\/\/(?!(?:www\.)?mespoilus\.com)[^"]+)">/gi,
    '<a href="$1" target="_blank" rel="noopener noreferrer">'
  );
  // 3. Liens INTERNES (boutique, autres articles, adoption…) → nouvel onglet aussi.
  htmlContent = htmlContent.replace(
    /<a href="([^"]+)">/gi,
    '<a href="$1" target="_blank" rel="noopener">'
  );
  // Rappel newsletter discret au milieu des articles longs (4 sections H2 ou plus, 03/12/2026) :
  // inséré au rendu (pas dans le texte en base), renvoie vers l'encadré d'inscription en bas.
  {
    const h2 = [...htmlContent.matchAll(/<h2[\s>]/gi)].map(m => m.index ?? 0);
    if (h2.length >= 4) {
      const at = h2[Math.floor(h2.length / 2)];
      const cta = `<aside class="not-prose my-8 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-gray-800"><span>Ces conseils vous sont utiles ? Recevez les prochains chaque vendredi par email.</span><a href="#newsletter" class="font-semibold text-orange-700 underline underline-offset-2">Je m'abonne gratuitement</a></aside>`;
      htmlContent = htmlContent.slice(0, at) + cta + htmlContent.slice(at);
    }
  }
  const publishedDate = article.published_at
    ? format(new Date(article.published_at), 'd MMMM yyyy', { locale: fr })
    : '';

  const guestAuthor = article.guest_author?.trim() || null;
  const heroImage = article.image_url || null;
  const heroAlt = article.image_alt || article.title;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.mespoilus.com';
  const articleUrl = `${appUrl}/blog/${article.slug}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.meta_description ?? article.excerpt,
    ...(article.image_url ? {
      image: { '@type': 'ImageObject', url: article.image_url, alt: article.image_alt ?? article.title },
    } : {}),
    keywords: article.seo_keywords?.join(', '),
    datePublished: article.published_at ?? undefined,
    dateModified: article.updated_at ?? article.published_at ?? undefined,
    // Auteur = l'organisation, pas une personne : les articles sont rédigés avec une IA (Marie)
    // sous la supervision de Thomas, déclarer "Marie" en Person serait un faux profil d'auteur.
    // Article invité : l'auteur est une vraie personne, déclarée comme telle.
    author: guestAuthor
      ? { '@type': 'Person', name: guestAuthor }
      : { '@type': 'Organization', name: 'Mes Poilus', url: `${appUrl}/a-propos` },
    publisher: { '@type': 'Organization', name: 'Mes Poilus', url: appUrl, logo: { '@type': 'ImageObject', url: `${appUrl}/icon.svg` } },
    mainEntityOfPage: { '@type': 'WebPage', '@id': articleUrl },
    inLanguage: 'fr',
    url: articleUrl,
  };

  const faqList = Array.isArray(article.faq) ? article.faq.filter(f => f?.q && f?.a) : [];
  const faqLd = faqList.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqList.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  } : null;

  const CategoryIcon = CATEGORY_ICONS[article.category] || PawPrint;


  return (
    <DirectionalTransition>
    <div className="min-h-screen animate-fade-in">
      <ArticleAdminBar slug={article.slug} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />}

      {/* Hero image - responsive mobile/tablette avec fond orange-50 */}
      <div className="relative w-full bg-orange-50 overflow-hidden" style={{ viewTransitionName: `article-${slug}` }}>
        <div className="relative max-w-6xl mx-auto">
          {heroImage ? (
            <div className="relative w-full aspect-[4/3] sm:aspect-[16/9] md:aspect-[21/9]">
              <Image
                src={heroImage}
                alt={heroAlt}
                fill
                priority
                unoptimized
                className="object-cover sm:object-contain md:object-cover"
                style={frameStyle(article.image_focus)}
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 90vw, 100vw"
              />
            </div>
          ) : (
            <div className="w-full h-48 sm:h-64 md:h-80 bg-orange-50 flex items-center justify-center">
              <PawPrint size={48} className="text-orange-200 sm:text-orange-300" strokeWidth={1} />
            </div>
          )}
          
          {/* Dégradé en bas - plus léger sur mobile */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent pointer-events-none" />

          {/* Crédit image - plus petit sur mobile */}
          {article.image_credit && (
            <a
              href={article.image_credit_url ?? '#'}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="absolute bottom-2 right-2 sm:bottom-3 sm:right-4 text-[8px] sm:text-[10px] text-white/50 hover:text-white/80 transition-colors bg-black/30 px-1.5 py-0.5 rounded backdrop-blur-sm z-10"
            >
              {/* Source déduite du lien (Pexels par défaut pour les images automatiques) */}
              © {article.image_credit}{(() => {
                const u = article.image_credit_url ?? '';
                if (!u || u.includes('pexels.com')) return ' / Pexels';
                if (u.includes('unsplash.com')) return ' / Unsplash';
                if (u.includes('pixabay.com')) return ' / Pixabay';
                return '';
              })()}
            </a>
          )}

          {/* Catégorie badge - adapté mobile */}
          <div className="absolute bottom-2 left-3 sm:bottom-4 sm:left-6 flex items-center gap-1.5 sm:gap-2 z-10">
            <CategoryIcon size={14} strokeWidth={1.5} className="text-white sm:text-white drop-shadow-sm" />
            <span className="text-[10px] sm:text-xs text-white bg-black/40 px-1.5 py-0.5 sm:px-2 sm:py-1 rounded-full backdrop-blur-sm">
              {CATEGORY_LABELS[article.category] ?? article.category}
            </span>
          </div>
        </div>
      </div>

      {/* Décor de Noël sous la photo : hauteur nulle, rien ne bouge dans la page */}
      <div className="relative h-0 max-w-6xl mx-auto"><NoelGarland /></div>

      {/* Contenu */}
      <div className="px-6 py-10">
        <div className="max-w-6xl mx-auto bg-white rounded-2xl shadow-sm p-6 md:p-8" style={{ color: '#111827' }}>

          {/* Fil d'Ariane visible + BreadcrumbList (remplace "Retour au blog") */}
          <Breadcrumb
            className="mb-8 fade-up"
            currentUrl={articleUrl}
            items={[
              { name: 'Accueil', href: '/' },
              { name: 'Blog', href: '/blog' },
              { name: CATEGORY_LABELS[article.category] ?? article.category, href: `/blog/${article.category}` },
              { name: article.title },
            ]}
          />

          {/* Header avec animations */}
          <header className="mb-8 fade-up">
            <h1 className="text-2xl md:text-3xl lg:text-4xl font-bold leading-tight mb-4" style={{ color: '#111827' }}>
              {article.title}
            </h1>

            {article.excerpt && (
              <p className="text-base leading-relaxed mb-6 text-gray-600">{article.excerpt}</p>
            )}

            <div className="flex flex-wrap items-center gap-4 py-4 border-t border-b border-gray-200">
              {guestAuthor ? (
                <div className="flex items-center gap-2">
                  <div className="w-16 h-16 rounded-full bg-orange-100 text-orange-700 flex items-center justify-center text-xl font-bold" aria-hidden="true">
                    {guestAuthor.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-gray-900">{guestAuthor}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-orange-700">Article invité</div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="w-16 h-16 rounded-full overflow-hidden">
                    <Image src="/images/team/marie-illustration.webp" alt="Illustration de Marie, assistante de rédaction IA" width={64} height={64} className="object-cover w-full h-full" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-gray-900">Marie</div>
                    <div className="text-[10px] text-gray-500">Assistante de rédaction IA, sous la supervision de Thomas</div>
                  </div>
                </div>
              )}
              {publishedDate && (
                <div className="text-xs text-gray-700">Publié le {publishedDate}</div>
              )}
              {article.reading_time && (
                <div className="text-xs text-gray-700">{article.reading_time} min de lecture</div>
              )}
            </div>
          </header>

          {/* Commenter + partager, en haut : beaucoup de lecteurs ne vont pas jusqu'en bas (03/12/2026) */}
          <ShareButtons url={articleUrl} title={article.title} image={heroImage} commentCount={commentCount} className="mb-6 fade-up" />

          {/* Mots-clés */}
          {article.seo_keywords.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-8 fade-up">
              {article.seo_keywords.map((kw) => (
                <span key={kw} className="text-xs bg-orange-50 text-orange-600 px-2.5 py-1 rounded-full border border-orange-200">
                  #{toHashtag(kw)}
                </span>
              ))}
            </div>
          )}

          {/* Corps de l'article */}
          <div
            className="article-content prose prose-base max-w-none
              prose-headings:font-semibold prose-headings:scroll-mt-20
              prose-h2:text-2xl prose-h2:mt-10 prose-h2:mb-4
              prose-h3:text-xl prose-h3:mt-8 prose-h3:mb-3
              prose-h4:text-base prose-h4:mt-6 prose-h4:mb-2
              prose-p:leading-[1.85] prose-p:my-5
              prose-a:text-orange-600 prose-a:underline prose-a:decoration-orange-400 prose-a:underline-offset-2 prose-a:font-medium hover:prose-a:text-orange-500
              prose-strong:font-semibold
              prose-ul:my-5 prose-ol:my-5
              prose-li:my-1.5 prose-li:leading-relaxed
              prose-hr:border-gray-200 prose-hr:my-8
              prose-blockquote:border-l-2 prose-blockquote:border-l-orange-400 prose-blockquote:bg-orange-50 prose-blockquote:rounded-r-xl prose-blockquote:py-3 prose-blockquote:px-6 prose-blockquote:my-8
              prose-code:text-orange-600 prose-code:bg-orange-50 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-sm
              prose-pre:bg-gray-100 prose-pre:border prose-pre:border-gray-200 prose-pre:rounded-xl prose-pre:my-8
              prose-img:rounded-xl prose-img:shadow-md"
            style={{ color: '#1f2937' }}
            dangerouslySetInnerHTML={{ __html: htmlContent }}
          />

          <ShareButtons url={articleUrl} title={article.title} image={heroImage}
            label="Cet article peut aider un proche ? Partagez-le" className="mt-10 pt-6 border-t border-gray-200" />

          {/* FAQ Section */}
          {faqList.length > 0 && (
            <section className="mt-12 fade-up">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Questions fréquentes</h2>
              <div className="space-y-3">
                {faqList.map((f, i) => (
                  <details key={i} className="group border border-gray-200 rounded-xl bg-gray-50 open:bg-white open:shadow-sm transition-colors">
                    <summary className="cursor-pointer list-none flex items-center justify-between gap-3 px-5 py-4 font-semibold text-gray-900">
                      <span>{f.q}</span>
                      <span className="text-orange-500 shrink-0 transition-transform group-open:rotate-45 text-xl leading-none">+</span>
                    </summary>
                    <p className="px-5 pb-4 -mt-1 text-gray-700 leading-relaxed">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* Fiche d'identité de la race (article lié à une race) */}
          {breedCard && (
            <Link
              href={breedCard.url}
              className="group mt-12 flex flex-col sm:flex-row gap-4 bg-orange-50 border border-orange-200 rounded-2xl p-4 hover:shadow-md transition-shadow duration-300 fade-up not-prose"
            >
              {breedCard.photo && (
                <div className="relative w-full sm:w-40 h-40 sm:h-auto sm:min-h-[7rem] flex-shrink-0 rounded-xl overflow-hidden">
                  <Image src={breedCard.photo} alt={breedCard.name} fill unoptimized className="object-cover" sizes="(max-width: 640px) 100vw, 160px" />
                </div>
              )}
              <div className="flex flex-col justify-center min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-orange-600 mb-1">Fiche d&apos;identité</p>
                <p className="font-bold text-gray-900 group-hover:text-orange-600 transition-colors">{breedCard.name} : origine, taille, caractère et santé</p>
                {breedCard.excerpt && <p className="text-sm text-gray-600 mt-1 line-clamp-2">{breedCard.excerpt}</p>}
                <span className="text-sm font-medium text-orange-600 mt-2">Voir la fiche &rarr;</span>
              </div>
            </Link>
          )}

          {/* Inscription newsletter + guide PDF de l'animal (03/12/2026) */}
          <NewsletterBox
            animalLabel={NEWSLETTER_ANIMAL_LABEL[article.category] ?? null}
            guide={newsletterGuide}
            source={`article:${article.slug}`}
          />

          <AdBanner slot="1266534148" variant="in-article" className="my-10" />

          {/* Produits recommandés (catégorie de l'article) */}
          {relProducts.length > 0 && (
            <section className="mt-12 space-y-3 fade-up">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-900">Produits pour {(CATEGORY_LABELS[article.category] ?? 'vos animaux').toLowerCase()}</h2>
                <Link href={`/boutique?category=${article.category}`} className="text-sm text-orange-600 hover:underline">Voir tout &rarr;</Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 stagger-container">
                {relProducts.map((p) => (
                  <a key={p.catalog_id} href={p.affiliate_url} target="_blank" rel="noopener noreferrer sponsored nofollow" className="stagger-child bg-white border border-gray-200 rounded-xl overflow-hidden hover:shadow-md hover:-translate-y-1 transition-all duration-300 flex flex-col">
                    <div className="relative h-28 bg-gray-50">
                      <ProductImage src={p.image_url} alt={p.name} className="object-contain p-2" sizes="200px" icon="pawprint" iconSize={28} iconClassName="text-gray-300" />
                    </div>
                    <div className="p-2.5 flex flex-col flex-1">
                      <p className="text-xs text-gray-700 font-medium line-clamp-2 flex-1">{p.name}</p>
                      <p className="text-sm font-bold text-gray-900 mt-1">{p.price.toFixed(2)} {p.currency || '€'}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5 truncate">{p.merchant_name}</p>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* Articles liés (maillage interne) */}
          {relArticles.length > 0 && (
            <section className="mt-10 space-y-3 fade-up">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-900">À lire aussi</h2>
                <Link href={`/blog/${article.category}`} className="text-sm text-orange-600 hover:underline">Voir tout &rarr;</Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 stagger-container">
                {relArticles.map((ra) => (
                  <Link key={ra.id} href={`/blog/${ra.slug}`} className="stagger-child bg-white border border-gray-200 rounded-xl overflow-hidden hover:shadow-md hover:-translate-y-1 transition-all duration-300 flex flex-col">
                    <div className="relative h-40">
                      {ra.image_url ? (
                        <Image src={ra.image_url} alt={ra.title} fill unoptimized className="object-cover" style={frameStyle(ra.image_focus)} sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 25vw" />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-orange-100 to-orange-50 flex items-center justify-center"><PawPrint className="text-orange-300" size={32} /></div>
                      )}
                    </div>
                    <div className="p-3 flex-1">
                      <p className="text-sm font-semibold text-gray-900 line-clamp-3">{ra.title}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* CTA adoption discret (présent sur tous les articles, sans alourdir le texte) */}
          {/* Mobile : texte puis "Voir les adoptions" en dessous ; côte à côte dès 640 px */}
          <Link href="/adoption" className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 rounded-2xl bg-gradient-to-r from-orange-50 to-amber-100 border border-orange-200 p-5 hover:shadow-md transition-shadow fade-up">
            <div>
              <p className="text-sm font-bold text-gray-900">Et si votre prochain compagnon vous attendait en refuge ?</p>
              <p className="text-xs text-gray-600 mt-0.5">Découvrez nos animaux à adopter près de chez vous.</p>
            </div>
            <span className="shrink-0 text-sm font-semibold text-orange-700 whitespace-nowrap">Voir les adoptions &rarr;</span>
          </Link>

          {/* Boîte auteur */}
          {guestAuthor ? (
          <div className="mt-10 bg-orange-50 border border-orange-200 rounded-2xl p-5 flex flex-col items-center text-center gap-4 sm:flex-row sm:items-start sm:text-left fade-up">
            <div className="w-20 h-20 rounded-full bg-orange-100 text-orange-700 flex items-center justify-center text-3xl font-bold flex-shrink-0" aria-hidden="true">
              {guestAuthor.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-orange-700">Article invité</p>
              <p className="font-semibold text-gray-900">{guestAuthor}</p>
              {article.guest_author_bio && (
                <p className="text-sm text-gray-600 leading-relaxed mt-1">{article.guest_author_bio}</p>
              )}
              <p className="text-xs text-gray-500 leading-relaxed mt-2">
                Cet article a été rédigé par un auteur invité et relu par Mes Poilus. Il ne remplace pas l&apos;avis d&apos;un vétérinaire.
              </p>
            </div>
          </div>
          ) : (
          <div className="mt-10 bg-orange-50 border border-orange-200 rounded-2xl p-5 flex flex-col items-center text-center gap-4 sm:flex-row sm:items-start sm:text-left fade-up">
            <div className="w-32 h-32 rounded-full overflow-hidden flex-shrink-0">
              <Image src="/images/team/marie-illustration.webp" alt="Illustration de Marie, l'assistante de rédaction IA de Mes Poilus" width={128} height={128} className="object-cover w-full h-full" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-gray-900">Marie</p>
              <p className="text-xs text-orange-600 mb-2">Assistante de rédaction (intelligence artificielle)</p>
              <p className="text-sm text-gray-600 leading-relaxed">
                Cet article a été rédigé avec l&apos;aide de Marie, l&apos;intelligence artificielle de Mes Poilus, à partir de recommandations vétérinaires reconnues et sous la supervision de Thomas, fondateur du site. Il ne remplace pas l&apos;avis d&apos;un vétérinaire. Une erreur ? Écrivez-nous, nous corrigeons rapidement.
              </p>
              <Link href="/a-propos" className="text-xs text-orange-600 hover:underline mt-1.5 inline-block">
                En savoir plus →
              </Link>
            </div>
          </div>
          )}

          <footer className="mt-6 pt-6 border-t border-gray-200 flex items-center justify-end">
            <Link href="/blog" className="text-sm text-orange-600 hover:text-orange-500 font-medium transition-colors">
              ← Retour au blog
            </Link>
          </footer>

          {/* Commentaires */}
          <section id="commentaires" className="mt-10 space-y-6 scroll-mt-20">
            <CommentsSection slug={slug} />
            <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5">
              <CommentForm slug={slug} />
            </div>
          </section>

        </div>
      </div>
      
    </div>
    </DirectionalTransition>
  );
}

async function CommentsSection({ slug }: { slug: string }) {
  const supabase = createAdminClient();
  const { data: comments } = await supabase
    .from('article_comments')
    .select('id, author_name, content, created_at')
    .eq('article_slug', slug)
    .eq('status', 'approved')
    .order('created_at', { ascending: true });

  if (!comments || comments.length === 0) return null;

  return (
    <div className="fade-up">
      <div className="flex items-center gap-2 mb-4">
        <MessageCircle size={17} strokeWidth={1.5} className="text-orange-600" />
        <h2 className="font-bold text-gray-900">{comments.length} commentaire{comments.length > 1 ? 's' : ''}</h2>
      </div>
      <div className="space-y-3">
        {comments.map((c, idx) => (
          <div key={c.id} className="bg-white border border-gray-200 rounded-xl p-4 stagger-child" style={{ animationDelay: `${idx * 0.05}s` }}>
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-sm text-gray-900">{c.author_name}</span>
              <span className="text-xs text-gray-600">
                {format(new Date(c.created_at), 'd MMM yyyy', { locale: fr })}
              </span>
            </div>
            <p className="text-sm text-gray-700 leading-relaxed">{c.content}</p>
          </div>
        ))}
      </div>
    </div>
  );
}