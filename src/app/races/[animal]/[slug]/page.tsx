import { safeJsonLd } from '@/lib/json-ld';
import Link from 'next/link';
import Image from 'next/image';
import ProductImage from '@/components/boutique/ProductImage';
import { NoelGarland } from '@/components/noel/NoelDecor';
import { frameStyle } from '@/lib/image-focus';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { fitTitle } from '@/lib/seo-title';
import { CheckCircle2, XCircle, Activity, MapPin, Scale, Heart } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/server';
import { ANIMAL_URL_MAP, ANIMAL_LABEL, ANIMAL_SINGULAR, breedGrammar, ANIMAL_EMOJI, ANIMAL_GRADIENT, ANIMAL_URL, type Breed } from '@/lib/breeds-list';
import type { Article } from '@/types';
import AdBanner from '@/components/ui/AdBanner';
import ShareButtons from '@/components/ui/ShareButtons';
import BreedQuestionForm from '@/components/races/BreedQuestionForm';
import BreedReaderQuestions from '@/components/races/BreedReaderQuestions';
import OtherBreeds from '@/components/races/OtherBreeds';
import { isRacePageIndexable, NOINDEX_ALL, NOINDEX_FOLLOW } from '@/lib/breed-indexing';
import FigopetBox from '@/components/affiliate/FigopetBox';
import { figopetAnimalForBreed } from '@/lib/figopet';

export const revalidate = 3600;

interface Props { params: Promise<{ animal: string; slug: string }> }

export async function generateStaticParams() {
  try {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from('breeds')
      .select('animal, slug')
      .eq('status', 'published')
      .not('content', 'is', null);
    return (data ?? []).map(r => ({
      animal: ANIMAL_URL[r.animal as keyof typeof ANIMAL_URL] ?? r.animal,
      slug: r.slug,
    }));
  } catch { return []; }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { animal, slug } = await params;
  const animalType = ANIMAL_URL_MAP[animal];
  if (!animalType) return {};
  const supabase = createAdminClient();
  const { data } = await supabase
    .from('breeds')
    .select('name, content')
    .eq('animal', animalType)
    .eq('slug', slug)
    .eq('status', 'published')
    .single();
  if (!data) return {};
  return {
    title: fitTitle(`${data.name} - Caractère, Santé, Entretien`),
    description: data.content?.excerpt ?? `Fiche complète du ${data.name} : caractère, tempérament, santé, alimentation, toilettage et conseils pratiques. Tout ce qu'il faut savoir avant l'adoption.`,
    alternates: { canonical: `/races/${animal}/${slug}` },
    // a_valider lu directement sur la fiche (pas de mémo) : une fiche neuve du cron n'est jamais servie indexable
    // Fiche complète et validée : indexable tout de suite, sans attendre le mémo de breed-indexing (5 min)
    ...(data.content?.a_valider === true ? { robots: NOINDEX_ALL } : data.content?.fiche_complete === true ? {} : await isRacePageIndexable(animal, slug) ? {} : { robots: NOINDEX_FOLLOW }),
  };
}

const ACTIVITE_COLORS: Record<string, string> = {
  'faible':     'bg-green-100 text-green-700',
  'modéré':     'bg-yellow-100 text-yellow-700',
  'élevé':      'bg-orange-100 text-orange-600',
  'très élevé': 'bg-red-100 text-red-700',
};

export default async function BreedPage({ params }: Props) {
  const { animal, slug } = await params;
  const animalType = ANIMAL_URL_MAP[animal];
  if (!animalType) notFound();

  const supabase = createAdminClient();
  const { data: breed } = (await (supabase
    .from('breeds')
    .select('*')
    .eq('animal', animalType)
    .eq('slug', slug)
    .eq('status', 'published')
    .single() as unknown as Promise<{ data: Breed | null }>));

  const photo = breed?.photo_url ?? null;

  if (!breed || !breed.content) notFound();

  const category = ANIMAL_URL[animalType];

  type AdoptionPreview = { id: string; breed: string | null; age: string | null; gender: string; region: string; photo_urls: string[]; photo_focus?: (string | null)[] | null };
  type ProductPreview  = { catalog_id: string; name: string; image_url: string | null; price: number; currency: string; merchant_name: string; affiliate_url: string };
  type ArticlePreview  = Pick<Article, 'id' | 'title' | 'slug' | 'excerpt' | 'image_url' | 'image_focus' | 'reading_time'>;

  let adoptionPosts: AdoptionPreview[] = [];
  let products: ProductPreview[] = [];
  let articles: ArticlePreview[] = [];
  // Article de blog consacré à cette race (articles.breed_slug) : lié en évidence depuis la fiche.
  // L'article renvoie déjà vers la fiche ; le lien inverse aide Google à distinguer les deux pages
  // (fiche = repères rapides, article = guide complet) au lieu de les voir comme des doublons.
  let guide: ArticlePreview | null = null;

  try {
    // Annonces : d'abord la même race, puis les autres annonces de la même espèce (3 au maximum).
    const loadAdoption = async () => {
      const base = () => supabase
        .from('adoption_posts')
        .select('id, breed, age, gender, region, photo_urls, photo_focus')
        .eq('status', 'approved')
        .eq('animal_type', animalType)
        .order('created_at', { ascending: false });
      const sameBreed = await base().ilike('breed', `%${breed.name.replace(/[%_,()]/g, ' ').trim()}%`).limit(3);
      const first = sameBreed.data ?? [];
      if (first.length >= 3) return { data: first };
      const others = await base().limit(6);
      const seen = new Set(first.map(x => x.id));
      return { data: [...first, ...(others.data ?? []).filter(x => !seen.has(x.id))].slice(0, 3) };
    };
    const [{ data: a }, { data: p }, { data: ar }, { data: g }] = await Promise.all([
      loadAdoption(),
      supabase
        .from('catalog_best_offer')
        .select('catalog_id, name, brand, image_url, price, currency, merchant_name, affiliate_url')
        .or(`category.eq.${category},categories.cs.{${category}}`)
        // Produits les mieux notés (et pas les moins chers : on affichait des articles à 0,29 €), prix d'au moins 5 €
        .gte('price', 5)
        .not('image_url', 'is', null)
        .order('rating_count', { ascending: false, nullsFirst: false })
        .order('rating', { ascending: false, nullsFirst: false })
        .limit(30),
      supabase
        .from('articles')
        .select('id, title, slug, excerpt, image_url, image_focus, reading_time')
        .eq('status', 'published')
        .eq('category', category)
        .order('published_at', { ascending: false })
        .limit(4),
      supabase
        .from('articles')
        .select('id, title, slug, excerpt, image_url, image_focus, reading_time')
        .eq('status', 'published')
        .eq('breed_slug', slug)
        .order('published_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    adoptionPosts = (a ?? []) as AdoptionPreview[];
    // Un seul produit par marque : évite deux variantes du même article côte à côte (ex. deux colliers
    // antiparasitaires de la même gamme pour des poids opposés)
    const seenBrand = new Set<string>();
    // Produits propres à une taille, un âge ou un type de poil écartés : la fiche concerne toute une race
    const SPECIFIQUE = /\b(petits?|grands?|mini|toy|chiots?|puppy|junior|senior|kitten|chatons?)\b|poil long|démêl|dematting|[≤<>]\s?\d+\s?kg/i;
    products = ((p ?? []) as (ProductPreview & { brand?: string | null })[]).filter(x => {
      if (SPECIFIQUE.test(x.name)) return false;
      const k = (x.brand || x.name.split(' ')[0]).toLowerCase();
      if (seenBrand.has(k)) return false;
      seenBrand.add(k);
      return true;
    }).slice(0, 4);
    guide         = (g ?? null) as ArticlePreview | null;
    // Le guide est mis en avant à part : on l'exclut de "Articles & conseils" (4 chargés, 3 affichés)
    articles      = ((ar ?? []) as ArticlePreview[]).filter(x => x.id !== guide?.id).slice(0, 3);
  } catch { /* fail silently - le contenu principal reste visible */ }

  const c = breed.content;
  const gradient = ANIMAL_GRADIENT[animalType];

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.mespoilus.com';
  const breedUrl = `${appUrl}/races/${animal}/${slug}`;

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: appUrl },
      { '@type': 'ListItem', position: 2, name: 'Races', item: `${appUrl}/races` },
      { '@type': 'ListItem', position: 3, name: ANIMAL_LABEL[animalType], item: `${appUrl}/races/${animal}` },
      { '@type': 'ListItem', position: 4, name: breed.name, item: breedUrl },
    ],
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: `${breed.name} - Caractère, Santé, Entretien`,
    description: c.excerpt ?? `Tout sur ${breedGrammar(breed.name, c.genre).le}${breed.name} : caractère, santé, entretien et conseils.`,
    ...(photo ? { image: { '@type': 'ImageObject', url: photo, alt: `${breed.name} - ${ANIMAL_LABEL[animalType]}` } } : {}),
    datePublished: breed.generated_at ?? undefined,
    dateModified: c.mis_a_jour ?? breed.generated_at ?? undefined,
    author: { '@type': 'Organization', name: 'Mes Poilus', url: appUrl },
    publisher: { '@type': 'Organization', name: 'Mes Poilus', url: appUrl, logo: { '@type': 'ImageObject', url: `${appUrl}/icon.svg` } },
    mainEntityOfPage: { '@type': 'WebPage', '@id': breedUrl },
    inLanguage: 'fr',
    url: breedUrl,
  };

  const CONVIENT_LABELS: Record<string, string> = {
    appartement: 'Appartement',
    jardin:      'Jardin',
    enfants:     'Enfants',
    debutants:   'Débutants',
    seniors:     'Seniors',
  };

  return (
    <div className="min-h-screen px-6 md:px-8 py-6 space-y-5">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbLd) }} />

      {/* Fil d'ariane + titre avec animations */}
      <div className="fade-up">
        <div className="flex items-center gap-1.5 text-sm text-gray-900 mb-1">
          <Link href="/races" className="hover:text-orange-600 transition-colors">Races</Link>
          <span>/</span>
          <Link href={`/races/${animal}`} className="hover:text-orange-600 transition-colors">{ANIMAL_LABEL[animalType]}</Link>
        </div>
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">{breed.name}</h1>
        {c.excerpt && <p className="text-gray-900 text-sm mt-1">{c.excerpt}</p>}
        <ShareButtons url={`${appUrl}/races/${animal}/${slug}`} title={`${breed.name} : fiche race`} image={photo} className="mt-4" />
      </div>

      {/* Bannière orange avec animation */}
      <div className="fade-up reveal-color">
        <div className="h-16 md:h-20 rounded-2xl bg-gradient-to-r from-orange-600 to-gray-900 shadow flex items-center px-6 md:px-8 justify-between">
          <div>
            <p className="text-white/60 text-[10px] uppercase tracking-widest font-semibold">Fiche race</p>
            <p className="text-white font-bold text-lg md:text-xl">{breed.name}</p>
          </div>
          <p className="text-white/60 text-sm">{ANIMAL_LABEL[animalType]}</p>
        </div>
      </div>

      {/* Lien retour avec animation */}
      <Link href={`/races/${animal}`} className="inline-block text-sm text-orange-600 hover:underline fade-up">
        &larr; {ANIMAL_LABEL[animalType]}
      </Link>

      <div className="max-w-6xl mx-auto space-y-6">

        {/* Photo centrée avec animation */}
        <div className="max-w-xs mx-auto relative aspect-[3/4] rounded-2xl overflow-hidden fade-up">
          {photo ? (
            <Image
              src={photo}
              alt={`${breed.name} - ${ANIMAL_LABEL[animalType]}`}
              fill
              unoptimized
              className="object-cover transition-transform duration-500 hover:scale-105"
              style={frameStyle(breed?.photo_focus)}
              sizes="(max-width: 768px) 100vw, 672px"
            />
          ) : (
            <div className={`absolute inset-0 bg-gradient-to-br ${gradient} flex items-center justify-center`}>
              <span className="text-8xl">{ANIMAL_EMOJI[animalType]}</span>
            </div>
          )}
        </div>

        {/* Décor de Noël sous la photo : hauteur nulle, rien ne bouge dans la page */}
        <div className="max-w-xs mx-auto relative h-0 !mt-0"><NoelGarland /></div>

        {/* Stats clés avec stagger */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 stagger-container">
          {[
            { icon: MapPin,   label: 'Origine',          value: c.origine },
            { icon: Scale,    label: 'Poids',             value: c.poids_detail?.male && c.poids_detail?.femelle ? (<><span className="block">Mâle : {c.poids_detail.male}</span><span className="block">Femelle : {c.poids_detail.femelle}</span></>) : c.poids },
            { icon: Heart,    label: 'Espérance de vie',  value: c.esperance_vie },
            { icon: Activity, label: 'Taille',            value: c.taille_cm?.male && c.taille_cm?.femelle ? (<><span className="block">Mâle : {c.taille_cm.male}</span><span className="block">Femelle : {c.taille_cm.femelle}</span></>) : c.taille_texte?.length ? (<>{c.taille_texte.map(l => <span key={l} className="block">{l}</span>)}</>) : c.taille },
          ].map(({ icon: Icon, label, value }, idx) => (
            <div key={label} className="stagger-child bg-white border border-gray-200 rounded-xl p-4 text-center hover:shadow-md transition-shadow duration-300">
              <Icon size={18} strokeWidth={1.5} className="text-orange-500 mx-auto mb-1.5" />
              <p className="text-xs text-gray-900 mb-0.5">{label}</p>
              <p className={`font-semibold text-gray-900 ${typeof value === 'string' || !value ? 'text-base capitalize' : 'text-sm leading-snug'}`}>{value || '-'}</p>
            </div>
          ))}
        </div>

        {/* Caractère + Niveau d'activité avec animation */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4 fade-up">
          {c.caractere && c.caractere.length > 0 && (
            <div>
              <h2 className="font-semibold text-gray-900 mb-3">Caractère</h2>
              <div className="flex flex-wrap gap-2">
                {c.caractere.map((trait: string) => (
                  <span key={trait} className="bg-orange-50 text-orange-600 border border-orange-200 px-3 py-1 rounded-full text-sm font-medium capitalize hover:bg-orange-100 transition-colors">
                    {trait}
                  </span>
                ))}
              </div>
            </div>
          )}
          {c.niveau_activite && (
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-600 font-medium">Niveau d&apos;activité :{' '}</span>
              <span className={`px-3 py-1 rounded-full text-sm font-semibold capitalize ${ACTIVITE_COLORS[c.niveau_activite] ?? 'bg-gray-100 text-gray-700'}`}>
                {c.niveau_activite}
              </span>
            </div>
          )}
        </div>

        {/* Convient pour avec stagger */}
        {c.convient_pour && !c.pour_qui?.length && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 fade-up">
            <h2 className="font-semibold text-gray-900 mb-4">Convient pour</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 stagger-container">
              {Object.entries(c.convient_pour).map(([key, value], idx) => (
                <div key={key} className={`stagger-child flex items-center gap-2.5 px-4 py-2.5 rounded-xl border ${value ? 'border-green-200 bg-green-50' : 'border-red-100 bg-red-50'} hover:shadow-sm transition-all duration-300`}>
                  {value
                    ? <CheckCircle2 size={16} strokeWidth={1.5} className="text-green-600 shrink-0" />
                    : <XCircle     size={16} strokeWidth={1.5} className="text-red-400 shrink-0" />}
                  <span className={`text-sm font-medium ${value ? 'text-green-800' : 'text-red-600'}`}>
                    {CONVIENT_LABELS[key] ?? key}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pour qui / pas pour qui (fiches complètes) */}
        {(c.pour_qui?.length || c.pas_pour_qui?.length) ? (
          <div className="grid grid-cols-1 gap-4 fade-up">
            {c.pour_qui?.length ? (
              <div className="bg-green-50 border border-green-200 rounded-2xl p-6">
                <h2 className="font-semibold text-green-900 mb-3 flex items-center gap-2"><CheckCircle2 size={18} strokeWidth={1.5} /> Pour qui</h2>
                <ul className="space-y-2 text-sm text-green-900 list-disc pl-5">
                  {c.pour_qui.map(t => <li key={t}>{t}</li>)}
                </ul>
              </div>
            ) : null}
            {c.pas_pour_qui?.length ? (
              <div className="bg-red-50 border border-red-100 rounded-2xl p-6">
                <h2 className="font-semibold text-red-900 mb-3 flex items-center gap-2"><XCircle size={18} strokeWidth={1.5} /> Pas pour qui</h2>
                <ul className="space-y-2 text-sm text-red-900 list-disc pl-5">
                  {c.pas_pour_qui.map(t => <li key={t}>{t}</li>)}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Description avec animation */}
        {c.description && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 fade-up">
            <h2 className="font-semibold text-gray-900 mb-4">À propos {breedGrammar(breed.name, c.genre).du}{breed.name}</h2>
            <div
              className="prose prose-sm max-w-none text-gray-700 leading-relaxed [&_p]:mb-3 [&_p:last-child]:mb-0"
              dangerouslySetInnerHTML={{ __html: c.description }}
            />
          </div>
        )}

        {/* Guide complet consacré à la race (article de blog lié) */}
        {guide && (
          <Link
            href={`/blog/${guide.slug}`}
            className="group flex flex-col sm:flex-row gap-4 bg-orange-50 border border-orange-200 rounded-2xl p-4 hover:shadow-md transition-shadow duration-300 fade-up"
          >
            {guide.image_url && (
              <div className="relative w-full sm:w-44 h-40 sm:h-auto sm:min-h-[7rem] flex-shrink-0 rounded-xl overflow-hidden">
                <Image src={guide.image_url} alt={guide.title} fill unoptimized className="object-cover" style={frameStyle(guide.image_focus)} sizes="(max-width: 640px) 100vw, 176px" />
              </div>
            )}
            <div className="flex flex-col justify-center min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-orange-600 mb-1">Notre guide complet sur {breedGrammar(breed.name, c.genre).le}{breed.name}</p>
              <p className="font-bold text-gray-900 group-hover:text-orange-600 transition-colors">{guide.title}</p>
              {guide.excerpt && <p className="text-sm text-gray-600 mt-1 line-clamp-2">{guide.excerpt}</p>}
              <span className="text-sm font-medium text-orange-600 mt-2">Lire le guide &rarr;</span>
            </div>
          </Link>
        )}

        {/* Soins avec stagger */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 stagger-container">
          {[
            { title: 'Entretien',    text: c.entretien    },
            { title: 'Alimentation', text: c.alimentation },
            { title: 'Santé',        text: c.sante        },
          ].filter(s => s.text).map(({ title, text }, idx) => (
            <div key={title} className="stagger-child bg-white border border-gray-200 rounded-2xl p-5 hover:shadow-md transition-all duration-300">
              <h3 className="font-semibold text-gray-900 mb-2 text-sm uppercase tracking-wide">{title}</h3>
              <p className="text-gray-600 text-sm leading-relaxed">{text}</p>
            </div>
          ))}
        </div>

        {/* Santé détaillée */}
        {c.sante_points?.length ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 fade-up">
            <h2 className="font-semibold text-gray-900 mb-3">Points de santé à connaître</h2>
            <ul className="space-y-2 text-sm text-gray-700 list-disc pl-5">
              {c.sante_points.map(t => <li key={t}>{t}</li>)}
            </ul>
          </div>
        ) : null}

        {/* Assurance santé : visiteurs belges seulement (Figopet, 25/12/2026) */}
        {figopetAnimalForBreed(breed.animal, breed.slug) ? <FigopetBox animal={figopetAnimalForBreed(breed.animal, breed.slug)!} /> : null}

        {/* Démarches légales et clubs, par pays */}
        {c.reglementation && (c.reglementation.intro || c.reglementation.pays?.length) ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4 fade-up">
            <h2 className="font-semibold text-gray-900">Adopter {breedGrammar(breed.name, c.genre).un}{breed.name} : démarches{animalType === 'chien' || animalType === 'chat' ? ' et clubs de race' : ''}</h2>
            {c.reglementation.intro && <p className="text-sm text-gray-700 leading-relaxed">{c.reglementation.intro}</p>}
            <div className="grid grid-cols-1 gap-4">
              {c.reglementation.pays?.map(pays => (
                <div key={pays.nom} className="border border-gray-100 bg-gray-50 rounded-xl p-4">
                  <h3 className="font-semibold text-gray-900 text-sm mb-2">{pays.nom}</h3>
                  <ul className="space-y-2 text-sm text-gray-700 list-disc pl-5">
                    {pays.points.map(t => <li key={t}>{t}</li>)}
                  </ul>
                  {pays.club && (
                    <p className="text-sm text-gray-700 mt-3">
                      Club de race : {pays.club.url ? <a href={pays.club.url} target="_blank" rel="noopener noreferrer" className="text-orange-600 hover:underline">{pays.club.nom}</a> : <span className="font-medium">{pays.club.nom}</span>}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Sources, mise à jour et signalement d'erreur */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 text-sm text-gray-900 space-y-1 fade-up">
          {c.mis_a_jour && <p>Rédaction : <Link href="/a-propos" className="underline hover:text-orange-600">équipe Mes Poilus</Link>. Fiche {c.fiche_complete ? 'relue et ' : ''}mise à jour le {new Date(c.mis_a_jour).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
          {c.sources?.length ? (
            <p style={{ marginTop: '1rem' }}>Sources : {c.sources.map((src, i) => (
              <span key={src.url}>{i > 0 && ', '}<a href={src.url} target="_blank" rel="noopener noreferrer" className="underline text-gray-900 hover:text-orange-600">{src.label}</a></span>
            ))}</p>
          ) : null}
          <p style={{ marginTop: '1rem' }}>Les informations sont des moyennes indicatives. Chaque animal est unique.</p>
          <p style={{ marginTop: '1rem' }}>
            Une erreur dans cette fiche, ou une information à ajouter ?{' '}
            <a
              href={`mailto:contact@mespoilus.com?subject=${encodeURIComponent(`Erreur ou info à ajouter, fiche : ${breed.name} (${ANIMAL_LABEL[animalType]})`)}&body=${encodeURIComponent(`Bonjour,

Je vous écris au sujet de la fiche "${breed.name}" :
${breedUrl}

Ce qui est incorrect (ou l'information à ajouter) :

Ce qu'il faudrait écrire (avec une source si possible) :
`)}`}
              className="underline text-orange-600 hover:text-orange-700"
            >
              Écrivez-nous par e-mail
            </a>.
          </p>
        </div>

        {/* Question d'un visiteur : je cherche la réponse et je l'ajoute à la fiche */}
        <div className="fade-up">
          <BreedReaderQuestions animal={animalType} slug={slug} />
          <BreedQuestionForm animal={animalType} slug={slug} breedName={breed.name} genre={c.genre} />
        </div>

        {/* Publicité in-article */}
        <AdBanner slot="1266534148" variant="in-article" className="my-2 fade-up" />

        {/* Annonces d'adoption avec animation */}
        {adoptionPosts.length === 0 && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-3 fade-up">
            <h2 className="text-lg font-bold text-gray-900">Ils attendent un foyer</h2>
            <p className="text-sm text-gray-900">Aucun {ANIMAL_SINGULAR[animalType]} à l&apos;adoption pour le moment.</p>
            <p className="text-sm text-gray-900">Vous êtes un refuge ou un particulier ? Déposez une annonce gratuitement.</p>
            <Link
              href="/adoption/deposer"
              className="inline-flex items-center justify-center rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition-colors"
            >
              Déposer une annonce
            </Link>
          </div>
        )}
        {adoptionPosts.length > 0 && (
          <div className="space-y-3 fade-up">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Ils attendent un foyer</h2>
              <p className="text-sm text-gray-900 mt-0.5">Des {ANIMAL_LABEL[animalType].toLowerCase()} proposés à l&apos;adoption par des particuliers et des refuges, en plus de cette fiche.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 stagger-container">
              {adoptionPosts.map((post, idx) => (
                <Link
                  key={post.id}
                  href={`/adoption/${post.id}`}
                  className="stagger-child bg-white border border-gray-200 rounded-xl overflow-hidden hover:shadow-md hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    {post.photo_urls?.[0] ? (
                      <Image
                        src={post.photo_urls[0]}
                        style={frameStyle(post.photo_focus?.[0])}
                        alt=""
                        fill unoptimized
                        className="object-cover transition-transform duration-500 hover:scale-105"
                        sizes="300px"
                      />
                    ) : (
                      <div className={`absolute inset-0 bg-gradient-to-br ${gradient} flex items-center justify-center`}>
                        <span className="text-4xl">{ANIMAL_EMOJI[animalType]}</span>
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="font-semibold text-gray-900 text-sm">{post.breed ?? ANIMAL_LABEL[animalType]}</p>
                    <p className="text-xs text-gray-900 mt-0.5">
                      {[
                        post.age,
                        // Valeurs du formulaire : 'mâle' / 'femelle' / 'inconnu'
                        post.gender === 'mâle' || post.gender === 'male' ? 'Mâle' : post.gender === 'femelle' ? 'Femelle' : null,
                        post.region,
                      ].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
            <Link
              href={`/adoption?animal=${animalType}`}
              className="inline-flex items-center justify-center rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 transition-colors"
            >
              Voir toutes les annonces
            </Link>
          </div>
        )}

        {/* Produits recommandés avec animation */}
        {products.length > 0 && (
          <div className="space-y-3 fade-up">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Notre sélection pour votre {ANIMAL_SINGULAR[animalType]}</h2>
              <p className="text-sm text-gray-900 mt-0.5">Des produits choisis dans notre boutique, sans lien avec la race de cette fiche.</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 stagger-container">
              {products.map((p, idx) => (
                <a
                  key={p.catalog_id}
                  href={p.affiliate_url}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="stagger-child bg-white border border-gray-200 rounded-xl overflow-hidden hover:shadow-md hover:-translate-y-1 transition-all duration-300 flex flex-col"
                >
                  <div className="relative h-28 bg-gray-50">
                    {/* ProductImage : image directe du marchand si le proxy Awin est bloqué, puis icône */}
                    <ProductImage
                      src={p.image_url}
                      alt={p.name}
                      className="object-contain p-2 transition-transform duration-500 hover:scale-105"
                      sizes="200px"
                      icon="pawprint"
                      iconSize={28}
                      iconClassName="text-gray-300"
                    />
                  </div>
                  <div className="p-2.5 flex flex-col flex-1">
                    <p className="text-xs text-gray-700 font-medium line-clamp-2 flex-1">{p.name}</p>
                    <p className="text-sm font-bold text-gray-900 mt-1">{p.price.toFixed(2)} {p.currency || '€'}</p>
                    <p className="text-xs text-gray-900 mt-0.5 truncate">{p.merchant_name}</p>
                  </div>
                </a>
              ))}
            </div>
            <Link
              href={`/boutique?category=${category}`}
              className="inline-flex items-center justify-center rounded-xl border border-orange-600 px-5 py-2.5 text-sm font-semibold text-orange-700 hover:bg-orange-50 transition-colors"
            >
              Voir la boutique
            </Link>
          </div>
        )}

        {/* Articles & conseils avec animation - hauteur augmentée */}
        {articles.length > 0 && (
          <div className="space-y-3 pb-4 fade-up">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">Articles & conseils</h2>
              <Link href={`/blog/${category}`} className="text-sm text-orange-600 hover:underline">
                Voir tout &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 stagger-container">
              {articles.map((a, idx) => (
                <Link
                  key={a.id}
                  href={`/blog/${a.slug}`}
                  className="stagger-child bg-white border border-gray-200 rounded-xl overflow-hidden hover:shadow-md hover:-translate-y-1 transition-all duration-300 flex flex-col"
                >
                  <div className="relative h-48 sm:h-52 overflow-hidden">
                    {a.image_url ? (
                      <Image
                        src={a.image_url}
                        style={frameStyle(a.image_focus)}
                        alt={a.title}
                        fill unoptimized
                        className="object-cover transition-transform duration-500 hover:scale-105"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      />
                    ) : (
                      <div className={`absolute inset-0 bg-gradient-to-br ${gradient} flex items-center justify-center`}>
                        <span className="text-4xl">{ANIMAL_EMOJI[animalType]}</span>
                      </div>
                    )}
                  </div>
                  <div className="p-3 flex flex-col flex-1">
                    <p className="text-sm font-semibold text-gray-900 line-clamp-2 flex-1">{a.title}</p>
                    {a.excerpt && <p className="text-xs text-gray-900 mt-1 line-clamp-2">{a.excerpt}</p>}
                    {a.reading_time && (
                      <p className="text-[10px] text-orange-500 mt-1.5">{a.reading_time} min de lecture</p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        <OtherBreeds animal={animalType} slug={slug} />
      </div>
      
    </div>
  );
}