import { unquote } from '@/lib/unquote';
import { NextResponse } from 'next/server';
import { publicationEnPause } from '@/lib/cron-pause';
import { revalidatePath } from 'next/cache';
import { executeAgentTask } from '@/lib/agents/runner';
import { createAdminClient } from '@/lib/supabase/server';
import { getPhotoForCategory } from '@/lib/pexels';
import { downloadAndStorePhoto } from '@/lib/unsplash-storage';
import { PARTENAIRES } from '@/lib/partenaires';
import { getGscInsights, formatGscForLucas } from '@/lib/gsc';
import { getDailyTrends, formatTrendsForLucas, getAnimalSuggestions, formatSuggestionsForLucas, type TrendingItem } from '@/lib/trends';
import { generateFaq } from '@/lib/generate-faq';
import { pingIndexNow } from '@/lib/indexnow';
import { slugify } from '@/lib/slugify';
import { expandShortArticle, MIN_ARTICLE_WORDS } from '@/lib/article-expand';
import { HONESTY_RULE, hasFalseClaim, removeFalseClaims } from '@/lib/article-honesty';
import { isNoelSeason, isNoelRush, noelTheme } from '@/lib/noel';
import { subjectTooSimilar } from '@/lib/subject-similarity';
import { VET_SOURCES_PROMPT, normalizeVetSourceLinks } from '@/lib/vet-sources';
import { fixTutoiement, findTutoiement } from '@/lib/vouvoiement';
import { sendEmail } from '@/lib/resend';

export const runtime = 'nodejs';
export const maxDuration = 300;

const ANIMAL_CATEGORIES = ['chiens', 'chats', 'oiseaux', 'rongeurs', 'reptiles'];

const GENERIC_PRODUCTS: Record<string, string[]> = {
  chiens:   ['tapis rafraîchissant', 'gamelle inox', 'laisse rétractable'],
  chats:    ['griffoir', 'litière végétale', 'jouet interactif'],
  oiseaux:  ['cage spacieuse', 'perchoir naturel', 'graines premium'],
  rongeurs: ['roue d\'exercice', 'tunnel de jeu', 'foin de qualité'],
  reptiles: ['lampe UV', 'thermomètre digital', 'substrat naturel'],
};

function getSeason(month: number): string {
  if (month >= 3 && month <= 5) return 'printemps';
  if (month >= 6 && month <= 8) return 'été';
  if (month >= 9 && month <= 11) return 'automne';
  return 'hiver';
}

function getISOWeek(date: Date): number {
  const tmp = new Date(date.getTime());
  tmp.setHours(0, 0, 0, 0);
  tmp.setDate(tmp.getDate() + 3 - ((tmp.getDay() + 6) % 7));
  const week1 = new Date(tmp.getFullYear(), 0, 4);
  return 1 + Math.round(((tmp.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
}

async function selectLeastUsedCategory(supabase: ReturnType<typeof createAdminClient>): Promise<string> {
  const categories = ['chiens', 'chats', 'oiseaux', 'rongeurs', 'reptiles'];

  try {
    const stats = await Promise.all(
      categories.map(async (cat) => {
        const { data, count } = await supabase
          .from('articles')
          .select('published_at', { count: 'exact' })
          .eq('category', cat)
          .eq('status', 'published')
          .order('published_at', { ascending: true });

        const oldestDate = data?.[0]?.published_at ? new Date(data[0].published_at).getTime() : Infinity;
        return { category: cat, count: count ?? 0, oldestTime: oldestDate };
      })
    );

    stats.sort((a, b) => a.count - b.count || a.oldestTime - b.oldestTime);
    const selected = stats[0].category;
    console.log(`[Cron-Blog] Auto: ${stats.map(s => `${s.category}=${s.count}`).join(', ')} → ${selected}`);
    return selected;
  } catch (err) {
    console.error('[Cron-Blog] selectLeastUsedCategory erreur:', err);
    return 'chiens';
  }
}

async function logActivity(
  agentId: string, agentName: string, action: string,
  status: 'success' | 'error', durationMs: number,
  details: Record<string, unknown> = {},
  tokensUsed = 0
) {
  try {
    const supabase = createAdminClient();
    await supabase.from('activity_logs').insert({
      agent_id: agentId, agent_name: agentName,
      action, status, duration_ms: durationMs, details,
      tokens_used: tokensUsed,
    });
  } catch { /* non-bloquant */ }
}

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (new URL(req.url).searchParams.get('auto') === 'true' && publicationEnPause()) {
    await createAdminClient().from('activity_logs').insert({
      agent_id: 'thomas', agent_name: 'Thomas',
      action: "[Cron blog] pause prévue aujourd'hui, rien publié", details: {}, status: 'success',
    });
    return NextResponse.json({ skipped: true, reason: 'pause' });
  }

  const globalStart = Date.now();
  const now = new Date();
  const supabase = createAdminClient();

  const urlParams = new URL(req.url).searchParams;
  const urlAnimal = urlParams.get('animal');
  const urlType = urlParams.get('type');
  const urlAuto = urlParams.get('auto') === 'true';
  const urlPartner = urlParams.get('partner') ?? '';
  const urlPromo = urlParams.get('promo') ?? '';
  const urlProductName = urlParams.get('productName') ?? '';
  const urlProductUrl = urlParams.get('productUrl') ?? '';
  const urlForcedImage = urlParams.get('forcedImage') ?? '';

  let animal = 'chiens';
  let season = 'printemps';
  let sujet = '';
  let motsCles: string[] = [];
  let intention = '';
  let raison = '';
  let nomProduit = '';
  let lienAffilie = '';
  let metaDesc = '';
  let relatedArticles: { slug: string; title: string }[] = [];
  let articleSlug = '';
  let articleTitle = '';
  let articleExcerpt = '';
  let pipelineTokens = 0;
  const errors: string[] = [];

  // ─── ÉTAPE 1 : Thomas prépare le contexte ────────────────────────────────
  const step1Start = Date.now();
  try {
    const month = now.getMonth() + 1;
    season = getSeason(month);
    const week = getISOWeek(now);
    const dayIndex = [1, 3, 5, 0].indexOf(now.getDay()); // lundi, mercredi, vendredi, dimanche (vercel.json)
    const postIndex = dayIndex >= 0 ? dayIndex : 0;

    // Un article des fêtes par semaine, du 25 novembre au 10 janvier (src/lib/noel.ts) : il remplace
    // un des 4 articles de la semaine (6,5 jours d'écart minimum, donc le même jour chaque semaine).
    let noelArticle = urlType === 'noel';
    let noelCount = 0;
    if ((urlAuto && !urlType && !urlPartner && isNoelSeason(now)) || noelArticle) {
      const { data: noelRows, error: noelErr } = await supabase
        .from('articles')
        .select('published_at')
        .eq('article_type', 'noel')
        .eq('status', 'published')
        .gte('published_at', new Date(now.getTime() - 60 * 86400000).toISOString())
        .order('published_at', { ascending: false });
      noelCount = noelRows?.length ?? 0;
      const last = noelRows?.[0]?.published_at;
      if (!noelErr && (!last || now.getTime() - new Date(last).getTime() > 6.5 * 86400000)) noelArticle = true;
      // Semaine de Noël (18 au 23 décembre) : chaque article automatique est un article des fêtes.
      if (urlAuto && isNoelRush(now)) noelArticle = true;
    }

    // Mode auto : catégorie la moins utilisée, sinon rotation par semaine
    if (noelArticle && urlAuto) {
      // Chats et chiens d'abord : ce sont les recherches de Noël les plus nombreuses
      const NOEL_ANIMALS = ['chats', 'chiens', 'rongeurs', 'oiseaux', 'chiens', 'chats', 'reptiles'];
      animal = NOEL_ANIMALS[noelCount % NOEL_ANIMALS.length];
      console.log(`[Cron1] Article des fêtes n°${noelCount + 1} : ${animal}`);
    } else if (urlAuto) {
      animal = await selectLeastUsedCategory(supabase);
    } else {
      animal = (urlAnimal && ANIMAL_CATEGORIES.includes(urlAnimal))
        ? urlAnimal
        : ANIMAL_CATEGORIES[(week * 4 + postIndex) % 5];
    }

    const { data: articles } = await supabase
      .from('articles')
      .select('title, category, published_at')
      .order('published_at', { ascending: false })
      .limit(60);
    const recentTitles = (articles ?? []).map((a: { title: string }) => a.title);

    // Anti-doublon sur TOUT le blog (29/11/2026) : les 60 derniers articles ne suffisaient pas.
    // "Chien qui tousse" (mai) était sorti de la fenêtre quand deux variantes ont été publiées,
    // et les trois se concurrençaient sur Google (fusionnés depuis, avec redirections).
    const { data: allPublished } = await supabase
      .from('articles')
      .select('title, slug, category')
      .eq('status', 'published');
    const allTitles = (allPublished ?? []).map((a: { title: string }) => a.title);
    const sameAnimalTitles = (allPublished ?? [])
      .filter((a: { category: string }) => a.category === animal)
      .map((a: { title: string }) => a.title);
    // Pour la comparaison : titre + mots de l'adresse (souvent plus précis, ex. "perruche-a-collier-caractere-alimentation-guide")
    const sameAnimalCompare = (allPublished ?? [])
      .filter((a: { category: string }) => a.category === animal)
      .map((a: { title: string; slug: string }) => `${a.title} (${a.slug.replace(/-/g, ' ')})`);

    // Thèmes déjà couverts pour CET animal sur les 30 derniers jours → interdits à Lucas.
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const animalRecentTitles = (articles ?? [])
      .filter((a: { category: string; published_at: string | null }) =>
        a.category === animal && !!a.published_at && a.published_at >= thirtyDaysAgo)
      .map((a: { title: string }) => a.title);

    // Partenaires déjà mis en avant (colonne featured_partner -requiert migration_featured_partner.sql)
    let recentlyFeaturedPartners: string[] = [];
    try {
      const { data: partnerRows } = await supabase
        .from('articles')
        .select('featured_partner')
        .not('featured_partner', 'is', null)
        .order('published_at', { ascending: false })
        .limit(30);
      recentlyFeaturedPartners = Array.from(new Set(
        (partnerRows ?? []).map((a: { featured_partner: string }) => a.featured_partner).filter(Boolean)
      ));
    } catch { /* migration non encore appliquée -pas de blocage */ }

    const { data: productRows } = await supabase
      .from('catalog_best_offer')
      .select('name, affiliate_url, image_url')
      .eq('category', animal)
      .gt('price', 0)
      .order('rating', { ascending: false, nullsFirst: false })
      .limit(8);
    type ProductRow = { name: string; affiliate_url: string; image_url: string };
    const productsWithLinks: ProductRow[] = (productRows && productRows.length > 0)
      ? (productRows as ProductRow[])
      : GENERIC_PRODUCTS[animal].map(name => ({ name, affiliate_url: '', image_url: '' }));

    // Derniers articles de la même catégorie pour liens internes dans l'article de Marie
    try {
      const { data: relRows } = await supabase
        .from('articles').select('slug, title')
        .eq('category', animal).eq('status', 'published')
        .order('published_at', { ascending: false }).limit(3);
      relatedArticles = (relRows ?? []) as { slug: string; title: string }[];
    } catch { /* non-bloquant */ }

    const partenairesAnimal = PARTENAIRES.filter(p =>
      !p.categories || p.categories.includes(animal)
    );

    console.log(`[Cron1] Thomas : animal=${animal}, saison=${season}`);
    await logActivity('thomas', 'Thomas',
      `Cron étape 1 : contexte préparé -${animal} en ${season}`,
      'success', Date.now() - step1Start,
      { animal, season, products: productsWithLinks.map(p => p.name), partenaires: partenairesAnimal.map(p => p.nom), recent_count: recentTitles.length }
    );

    // ─── ÉTAPE 2 : Lucas analyse le SEO ──────────────────────────────────
    const step2Start = Date.now();
    const recentContext = recentTitles.length
      ? recentTitles.map(t => `- ${t}`).join('\n')
      : 'Aucun article récent.';
    // Bloc d'interdiction ciblé : thèmes déjà traités pour cet animal ces 30 derniers jours.
    const animalThemesBlock = animalRecentTitles.length
      ? `\nARTICLES DÉJÀ PUBLIÉS SUR LES ${animal.toUpperCase()} CES 30 DERNIERS JOURS (INTERDICTION ABSOLUE d'en reprendre le thème ou un angle proche) :\n${animalRecentTitles.map(t => `- ${t}`).join('\n')}\nTon sujet doit traiter un BESOIN DIFFÉRENT de tous ceux ci-dessus, et être un thème ACTUELLEMENT RECHERCHÉ sur Google (appuie-toi sur les données SEO/GSC/tendances ci-dessous).\n`
      : '';
    const monthName = now.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    // Rotation du type par animal (22/11/2026, bilan GSC sur 12 semaines) :
    // conseil/tendance = 69 impressions et 0,51 clic par article, affiliation un seul produit = 37 et
    // 0,05, articles race = 9 et 0 clic (doublon des fiches /races). La rotation automatique ne
    // produit donc plus que des conseils/tendances et des sélections de PLUSIEURS produits.
    // 'affiliation', 'race' et 'best_of' restent accessibles en manuel (CronLauncher : type= ou
    // partenaire forcé) mais ne sont plus jamais choisis automatiquement.
    let animalArticleCount = 0;
    try {
      const { count } = await supabase
        .from('articles')
        .select('id', { count: 'exact', head: true })
        .eq('category', animal)
        .eq('status', 'published');
      animalArticleCount = count ?? 0;
    } catch { /* fallback 0 */ }

    const ARTICLE_TYPES = ['trending', 'pratique', 'selection', 'noel', 'affiliation', 'race', 'best_of'] as const;
    type ArticleType = typeof ARTICLE_TYPES[number];
    const AUTO_ROTATION: ArticleType[] = ['trending', 'pratique', 'trending', 'selection'];
    const ANIMAL_OFFSET: Record<string, number> = { chiens: 0, chats: 1, oiseaux: 2, rongeurs: 3, reptiles: 0 };
    const articleTypeIndex = (animalArticleCount + (ANIMAL_OFFSET[animal] ?? 0)) % AUTO_ROTATION.length;
    const requestedType: ArticleType = (urlType && (ARTICLE_TYPES as readonly string[]).includes(urlType))
      ? urlType as ArticleType
      : noelArticle ? 'noel' : AUTO_ROTATION[articleTypeIndex];

    // Fallback affiliation → pratique si tous les partenaires sont bloqués et aucun produit dispo
    const availablePartners = partenairesAnimal.filter(p => !recentlyFeaturedPartners.includes(p.nom));
    const hasAffiliatableProducts = productsWithLinks.some(p => p.affiliate_url);
    let forcedType: ArticleType = (requestedType === 'affiliation' && availablePartners.length === 0 && !hasAffiliatableProducts)
      ? 'pratique'
      : requestedType;
    if (forcedType !== requestedType) console.log('[Cron1] Affiliation: tous bloqués → fallback pratique');
    if (urlPartner) {
      forcedType = 'affiliation';
      console.log(`[Cron1] Partenaire forcé: ${urlPartner}${urlPromo ? ` | promos: ${urlPromo}` : ''}`);
    }

    // ─── DONNÉES RACES pour Lucas (si type race) ─────────────────────────────
    type BreedRow = { name: string; slug: string; animal: string; photo_url: string };
    let selectedBreed: BreedRow | null = null;
    let allRaceBreeds: BreedRow[] = [];
    let uncoveredBreedNames = '';
    let coveredBreedNames = '';
    if (forcedType === 'race') {
      try {
        const animalSingular: Record<string, string> = {
          chiens: 'chien', chats: 'chat', oiseaux: 'oiseau', rongeurs: 'rongeur', reptiles: 'reptile',
        };
        const breedAnimal = animalSingular[animal] ?? animal;

        const { data: breedRows } = await supabase
          .from('breeds')
          .select('name, slug, animal, photo_url')
          .not('photo_url', 'is', null)
          .not('content', 'is', null)
          .eq('status', 'published')
          .eq('animal', breedAnimal)
          .limit(200);

        allRaceBreeds = (breedRows ?? []) as BreedRow[];

        if (allRaceBreeds.length === 0) {
          console.log('[Cron1] Aucune race avec photo → fallback pratique');
          forcedType = 'pratique';
        } else {
          let coveredSlugs: string[] = [];
          try {
            const { data: coveredRows } = await supabase
              .from('articles')
              .select('breed_slug')
              .not('breed_slug', 'is', null)
              .eq('status', 'published');
            coveredSlugs = (coveredRows ?? []).map((r: { breed_slug: string }) => r.breed_slug).filter(Boolean);
          } catch { /* migration breed_slug pas encore appliquée */ }

          const uncovered = allRaceBreeds.filter(b => !coveredSlugs.includes(b.slug));
          const covered   = allRaceBreeds.filter(b =>  coveredSlugs.includes(b.slug));

          uncoveredBreedNames = uncovered.map(b => `- ${b.name} (slug: ${b.slug})`).join('\n');
          coveredBreedNames   = covered.map(b => `- ${b.name} (slug: ${b.slug})`).join('\n');
          console.log(`[Cron1] Races ${animal}: ${uncovered.length} non couvertes, ${covered.length} couvertes`);
        }
      } catch (err) {
        console.warn('[Cron1] Races erreur:', err);
        forcedType = 'pratique';
      }
    }

    const partenairesStr = availablePartners.length
      ? availablePartners.map(p => `- ${p.nom} : ${p.description ?? ''}\n  Lien affilié : ${p.url}`).join('\n')
      : '';
    const productsForLucas = productsWithLinks
      .map(p => p.affiliate_url ? `- ${p.name} | lien : ${p.affiliate_url}${p.image_url ? ` | image : ${p.image_url}` : ''}` : `- ${p.name}`)
      .join('\n');

    // ─── Diversité des espèces (TOUS les types) ──────────────────────────────
    // Empêche Lucas de retomber toujours sur la même espèce (ex: gecko pour les reptiles).
    // On liste les espèces déjà traitées récemment (à éviter) + des espèces encore peu couvertes.
    let speciesDiversityBlock = '';
    let coveredSpecies: string[] = [];
    let uncoveredSpecies: string[] = [];
    // Photos des espèces/races de l'animal : l'image de l'article est une photo de l'animal
    // (jamais d'un produit), celle de l'espèce citée dans le sujet quand on la reconnaît.
    let speciesPhotos: { name: string; photo_url: string }[] = [];
    try {
      const animalSingularDiv: Record<string, string> = {
        chiens: 'chien', chats: 'chat', oiseaux: 'oiseau', rongeurs: 'rongeur', reptiles: 'reptile',
      };
      const { data: speciesRows } = await supabase
        .from('breeds')
        .select('name, photo_url')
        .eq('animal', animalSingularDiv[animal] ?? animal)
        .eq('status', 'published')
        .limit(200);
      const speciesNames = (speciesRows ?? []).map((r: { name: string }) => r.name).filter(Boolean);
      speciesPhotos = ((speciesRows ?? []) as { name: string; photo_url: string | null }[])
        .filter((r): r is { name: string; photo_url: string } => !!r.name && !!r.photo_url);
      if (speciesNames.length > 0) {
        const titlesLc = animalRecentTitles.map(t => t.toLowerCase());
        const isCovered = (name: string) => {
          const n = name.toLowerCase();
          const head = n.split(/[\s(]/)[0]; // 1er mot (ex: "gecko")
          return titlesLc.some(t => t.includes(n) || (head.length >= 5 && t.includes(head)));
        };
        coveredSpecies = speciesNames.filter(isCovered);
        uncoveredSpecies = speciesNames.filter(n => !isCovered(n));
        speciesDiversityBlock = `\nDIVERSITÉ DES ESPÈCES (important) : varie les espèces de ${animal}, n'écris pas sans cesse sur la même.${coveredSpecies.length ? ` Espèces DÉJÀ traitées récemment, à NE PAS reprendre : ${coveredSpecies.join(', ')}.` : ''}${uncoveredSpecies.length ? ` Privilégie une espèce encore peu/pas couverte, par exemple : ${uncoveredSpecies.slice(0, 15).join(', ')}.` : ''}\n`;
      }
    } catch { /* non bloquant */ }

    // Garde-fou DUR : repère si un sujet reprend une espèce déjà traitée récemment.
    const subjectRepeatsSpecies = (subject: string): string | null => {
      const s = subject.toLowerCase();
      for (const sp of coveredSpecies) {
        const n = sp.toLowerCase();
        const head = n.split(/[\s(]/)[0];
        if (s.includes(n) || (head.length >= 5 && s.includes(head))) return sp;
      }
      return null;
    };

    const typeInstructions: Record<ArticleType, string> = {
      trending: `TYPE IMPOSÉ : TRENDING
Trouve un sujet que les propriétaires de ${animal} recherchent ACTIVEMENT sur Google EN CE MOMENT.
Pense au-delà des saisons : comportements étranges, questions santé fréquentes, tendances alimentation,
questions d'éducation/comportement, actualités vétérinaires, erreurs courantes à éviter.
NE PAS choisir un sujet saisonnier générique (ex: "printemps avec son chien") -trouve quelque chose de précis et recherché.`,

      affiliation: `TYPE IMPOSÉ : AFFILIATION
Tu dois IMPÉRATIVEMENT écrire un article centré sur UN partenaire ou produit ci-dessous.
Trouve un angle éditorial utile (guide d'achat, comparatif, "pourquoi choisir", avis, bienfaits...).
${recentlyFeaturedPartners.length ? `PARTENAIRES DÉJÀ UTILISÉS dans les 30 derniers articles -NE PAS réutiliser : ${recentlyFeaturedPartners.join(', ')}\n` : ''}${partenairesStr ? `Partenaires recommandés :\n${partenairesStr}\n` : ''}Produits en boutique :
${productsForLucas}
Tu DOIS retourner NOM_PRODUIT, LIEN_AFFILIE et IMAGE_PRODUIT dans ta réponse.`,

      pratique: `TYPE IMPOSÉ : CONSEIL PRATIQUE
Propose un guide pratique concret et actionnable pour les propriétaires de ${animal}.
Exemples : soins à domicile, erreurs à éviter, routine quotidienne, alimentation équilibrée,
activités, premiers secours, comportement, éducation, hygiène.
Évite les sujets trop génériques -sois précis et utile.`,

      race: `TYPE IMPOSÉ : FICHE RACE
Choisis la race avec le MEILLEUR potentiel SEO parmi les ${animal} ci-dessous, puis trouve l'angle d'article le plus recherché sur Google.

${uncoveredBreedNames ? `RACES NON ENCORE COUVERTES (PRIORITÉ ABSOLUE) :\n${uncoveredBreedNames}` : `Toutes les races ont déjà un article. Choisis celle qui mérite un NOUVEL ANGLE :`}
${coveredBreedNames && uncoveredBreedNames ? `\nRACES DÉJÀ COUVERTES (ignorer sauf si liste prioritaire vide) :\n${coveredBreedNames}` : coveredBreedNames ? coveredBreedNames : ''}

Critères : volume de recherche Google, popularité de la race, questions fréquentes des propriétaires.
Angles possibles : caractère et comportement, est-ce la bonne race pour moi, santé et maladies fréquentes, alimentation et entretien, éducation, convient-il aux familles/seniors/appartement.
Tu DOIS retourner RACE_SLUG correspondant EXACTEMENT au slug indiqué dans la liste ci-dessus.
NOM_PRODUIT, LIEN_AFFILIE et IMAGE_PRODUIT doivent être AUCUN.`,

      selection: `TYPE IMPOSÉ : SÉLECTION DE PLUSIEURS PRODUITS AUTOUR D'UN BESOIN
Propose un sujet autour d'un BESOIN concret des propriétaires de ${animal}, qui se résout avec PLUSIEURS produits différents (jamais un article sur un seul produit ou une seule marque).
Exemples : "Accueillir un ${animal.replace(/s$/, '')} : les indispensables", "Équiper son ${animal.replace(/s$/, '')} pour l'hiver", "Occuper un ${animal.replace(/s$/, '')} seul à la maison", "Kit de soins de base pour ${animal}".
Le sujet doit partir d'une vraie question ou situation recherchée sur Google (pas d'un produit), et pouvoir être illustré par 4 à 6 produits de types différents disponibles dans notre boutique.
NOM_PRODUIT : AUCUN
LIEN_AFFILIE : AUCUN
IMAGE_PRODUIT : AUCUN (l'image de l'article sera une photo de l'animal)
RACE_SLUG : AUCUN`,

      noel: `TYPE IMPOSÉ : ARTICLE DES FÊTES
Thème obligatoire : ${noelTheme(now)}, pour les propriétaires de ${animal}.
Trouve un sujet PRÉCIS que les propriétaires de ${animal} recherchent sur Google à cette période. Exemples : "Chat et sapin de Noël : comment faire", "Aliments de Noël dangereux pour le chien", "Feux d'artifice : calmer son chien", "Galette des rois : danger pour le chien".
Le mot Noël, réveillon, fêtes ou le thème précis doit figurer dans le sujet. Si les recherches Google ou GSC ci-dessous n'ont rien à voir avec les fêtes, ignore-les.
INTERDIT : présenter un animal comme une idée de cadeau.
NOM_PRODUIT : AUCUN
LIEN_AFFILIE : AUCUN
IMAGE_PRODUIT : AUCUN (l'image de l'article sera une photo de l'animal)
RACE_SLUG : AUCUN`,

      best_of: `TYPE IMPOSÉ : SÉLECTION PRODUITS
Propose un sujet d'article comparatif "Meilleur(s) X pour ${animal}" avec fort potentiel SEO et intention d'achat.
Exemples : "Meilleure nourriture pour ${animal.replace(/s$/, '')} senior", "Meilleur jouet interactif pour ${animal.replace(/s$/, '')} d'appartement", "Meilleure cage pour ${animal.replace(/s$/, '')}"
Choisis un angle PRÉCIS avec forte intention d'achat sur Google.
${partenairesStr ? `Partenaires Awin disponibles (privilégie-les comme produit principal) :\n${partenairesStr}\n` : ''}Pour les produits complémentaires, Marie utilisera UNIQUEMENT les produits réellement disponibles dans notre boutique (fournis à l'étape suivante) ou un lien vers notre boutique - jamais de liens de recherche Amazon ni de produits inventés.
NOM_PRODUIT : le partenaire/produit Awin principal si pertinent, sinon AUCUN
LIEN_AFFILIE : son lien affilié si disponible, sinon AUCUN
IMAGE_PRODUIT : AUCUN (image Pexels sera utilisée)
RACE_SLUG : AUCUN`,
    };

    // Données GSC + Google Trends pour enrichir le contexte SEO de Lucas
    let gscContext = '';
    let trendsContext = '';
    let suggestionsContext = '';
    try {
      const [gscInsights, trends, suggestions] = await Promise.all([
        Promise.race([getGscInsights(), new Promise<null>(r => setTimeout(() => r(null), 8000))]),
        Promise.race([getDailyTrends(), new Promise<TrendingItem[]>(r => setTimeout(() => r([]), 5000))]),
        Promise.race([getAnimalSuggestions(animal), new Promise<string[]>(r => setTimeout(() => r([]), 5000))]),
      ]);
      if (gscInsights) gscContext = formatGscForLucas(gscInsights);
      if (trends.length > 0) trendsContext = formatTrendsForLucas(trends);
      if (suggestions.length > 0) suggestionsContext = formatSuggestionsForLucas(animal, suggestions);
    } catch { /* non-bloquant */ }

    const forcedPartnerBlock = urlPartner
      ? [
          `CONTRAINTE ABSOLUE : le partenaire à mettre en avant est "${urlPartner}". Tu DOIS choisir ce partenaire et aucun autre.`,
          urlProductName ? `PRODUIT SPÉCIFIQUE FORCÉ : "${urlProductName}"${urlProductUrl ? `. Lien affilié exact : ${urlProductUrl}` : ''}. Tu DOIS choisir ce produit précis.` : '',
          urlPromo ? `Codes promo à mentionner : ${urlPromo}` : '',
        ].filter(Boolean).join('\n') + '\n\n'
      : '';

    // Garde-fou anti-doublon : voir src/lib/subject-similarity.ts

    // Format qui attire le plus de lecteurs (Vercel Analytics, novembre 2026 : "oiseau qui tremble" 2e page du site,
    // "chien qui tousse", "oiseau qui ne chante plus") : la question d'un propriétaire inquiet face à un symptôme.
    // Peu de concurrence sur Google pour les oiseaux, rongeurs et reptiles. Pas pour les types imposés (sélection, race, affiliation, noël).
    const SYMPTOM_FOCUS = ['oiseaux', 'rongeurs', 'reptiles'];
    const audienceBlock = (forcedType === 'trending' || forcedType === 'pratique')
      ? `\nCE QUI ATTIRE LE PLUS DE LECTEURS SUR CE SITE : les articles qui répondent à une inquiétude précise sur un symptôme ou un comportement, formulée comme la tape un propriétaire inquiet (exemples qui marchent : "Oiseau qui tremble : causes et dangers", "Mon oiseau ne chante plus", "Chien qui tousse comme s'il avait un truc coincé"). ${SYMPTOM_FOCUS.includes(animal)
          ? `Pour les ${animal}, la concurrence est faible sur ces sujets : choisis en priorité une question santé ou comportement précise qui n'a pas encore été traitée sur le site.`
          : "Privilégie ce format si un tel sujet n'a pas encore été traité sur le site."}\n`
      : '';
    let dupWarning = '';
    let lucasAttempt = 0;
    for (; lucasAttempt < 3; lucasAttempt++) {
    const lucasPrompt = `${forcedPartnerBlock}Trouve le meilleur sujet d'article SEO pour les propriétaires de ${animal}${forcedType === 'trending' ? ` (${monthName})` : ''}.

${typeInstructions[forcedType]}${audienceBlock}
${suggestionsContext ? `\n${suggestionsContext}\nCe sont les vraies recherches Google en ce moment sur les ${animal}. Utilise l'une d'elles comme sujet ou angle d'article.\n` : ''}${trendsContext && forcedType === 'trending' ? `\n${trendsContext}\nTendances générales du jour - si l'une peut être reliée aux ${animal}, c'est un excellent angle. Sinon, ignore-les.\n` : ''}${gscContext ? `\n${gscContext}\nUtilise ces données GSC pour orienter ton choix : privilégie les requêtes à fort potentiel (impressions élevées, mauvaise position ou CTR faible) en lien avec les ${animal}.\n` : ''}
${animalThemesBlock}${speciesDiversityBlock}${sameAnimalTitles.length ? `TOUS LES ARTICLES DÉJÀ PUBLIÉS SUR LES ${animal.toUpperCase()} (interdiction de proposer un sujet qui répond à la même question, même formulé autrement : "chien qui tousse" et "chien qui tousse et essaie de cracher" sont le MÊME sujet, tout comme "nourriture de la perruche" et "alimentation de la perruche") :\n${sameAnimalTitles.map(t => `- ${t}`).join('\n')}\n\n` : ''}Autres articles déjà publiés (à ne pas dupliquer) :
${recentContext}${dupWarning}

${HONESTY_RULE}

Retourne UNIQUEMENT :
SUJET: [le sujet choisi]
RACE_SLUG: [slug exact de la race choisie tel quel dans la liste, ou AUCUN si type non-race]
MOTS_CLES: [mot1, mot2, mot3, mot4, mot5]
INTENTION: [ce que cherche l'internaute]
RAISON: [pourquoi ce sujet est pertinent]
NOM_PRODUIT: [nom exact du produit ou partenaire mis en avant, ou AUCUN]
LIEN_AFFILIE: [URL affiliée exacte à utiliser dans l'article, ou AUCUN]
IMAGE_PRODUIT: [URL image du produit, ou AUCUN]
META_DESC: [meta description SEO optimisée, 155 caractères max]`;

    const lucasResult = await executeAgentTask('lucas', lucasPrompt);
    pipelineTokens += lucasResult.tokens_used ?? 0;
    if (lucasResult.success) {
      const subjectMatch = lucasResult.content.match(/SUJET:\s*(.+)/i);
      const keywordsMatch = lucasResult.content.match(/MOTS_CLES:\s*(.+)/i);
      sujet = subjectMatch?.[1]?.trim() || `Conseils pratiques pour votre ${animal.replace(/s$/, '')} en ${season}`;
      motsCles = keywordsMatch?.[1]?.split(',').map(k => k.trim()).filter(Boolean) ?? [animal, season, 'conseils', 'bien-être', 'santé'];
      const intentionMatch = lucasResult.content.match(/INTENTION:\s*(.+)/i);
      const raisonMatch = lucasResult.content.match(/RAISON:\s*(.+)/i);
      intention = intentionMatch?.[1]?.trim() ?? '';
      raison = raisonMatch?.[1]?.trim() ?? '';
      const nomMatch = lucasResult.content.match(/NOM_PRODUIT:\s*(.+)/i);
      const lienMatch = lucasResult.content.match(/LIEN_AFFILIE:\s*(.+)/i);
      nomProduit = (nomMatch?.[1]?.trim() ?? '') === 'AUCUN' ? '' : (nomMatch?.[1]?.trim() ?? '');
      lienAffilie = (lienMatch?.[1]?.trim() ?? '') === 'AUCUN' ? '' : (lienMatch?.[1]?.trim() ?? '');
      // Produit forcé depuis le CronLauncher : override ce que Lucas a retourné
      if (urlProductName) nomProduit = urlProductName;
      if (urlProductUrl) lienAffilie = urlProductUrl;
      const metaDescMatch = lucasResult.content.match(/META_DESC:\s*(.+)/i);
      metaDesc = metaDescMatch?.[1]?.trim() ?? '';

      // TYPE RACE : résoudre selectedBreed depuis le slug retourné par Lucas
      if (forcedType === 'race' && allRaceBreeds.length > 0) {
        const raceSlugMatch = lucasResult.content.match(/RACE_SLUG:\s*(.+)/i);
        const raceSlug = raceSlugMatch?.[1]?.trim();
        if (raceSlug && raceSlug !== 'AUCUN') {
          selectedBreed = allRaceBreeds.find(b => b.slug === raceSlug) ?? allRaceBreeds[0];
        } else {
          selectedBreed = allRaceBreeds[0];
        }
        console.log(`[Cron1] Race choisie par Lucas : ${selectedBreed?.name ?? 'inconnue'}`);
      }

      // Si affiliation demandée mais Lucas n'a pas retourné de lien → forcer un produit dispo
      // + adapter le sujet pour que l'article parle vraiment de ce produit
      if (forcedType === 'affiliation' && !lienAffilie) {
        const withLink = productsWithLinks.filter(p => p.affiliate_url);
        if (withLink.length > 0) {
          const picked = withLink[Math.floor(Math.random() * withLink.length)];
          nomProduit = picked.name;
          lienAffilie = picked.affiliate_url;
          sujet = `${picked.name} : avis, utilisation et conseils pour votre ${animal.replace(/s$/, '')}`;
          console.log(`[Cron1] Affiliation: Lucas sans lien → produit forcé: ${nomProduit}, sujet adapté`);
        }
      }

      // Relance Lucas (jusqu'à 2 fois) si : sujet trop proche d'un article récent (hors affiliation),
      // OU si le sujet reprend une espèce déjà traitée récemment (TOUS types, y compris affiliation).
      const dupTitle = forcedType === 'affiliation' ? null : subjectTooSimilar(sujet, allTitles, sameAnimalCompare);
      const repeatedSpecies = subjectRepeatsSpecies(sujet);
      if ((dupTitle || repeatedSpecies) && lucasAttempt < 2) {
        if (repeatedSpecies) {
          console.log(`[Cron1] Sujet reprend l'espèce déjà traitée "${repeatedSpecies}" → relance Lucas`);
          dupWarning = `\n\nINTERDICTION : l'espèce "${repeatedSpecies}" a déjà été traitée récemment. Choisis IMPÉRATIVEMENT une AUTRE espèce de ${animal}${uncoveredSpecies.length ? `, par exemple : ${uncoveredSpecies.slice(0, 12).join(', ')}` : ''}. Ne reprends pas une espèce déjà couverte.`;
        } else {
          console.log(`[Cron1] Sujet "${sujet}" trop proche de "${dupTitle}" → relance Lucas`);
          dupWarning = `\n\nINTERDICTION : ton sujet précédent ressemblait trop à l'article existant "${dupTitle}". Choisis un sujet RADICALEMENT différent (autre thème, autre angle, autre intention). Ne propose PAS une variation du même sujet.`;
        }
        continue;
      }

      if (dupTitle) console.warn(`[Cron1] Sujet encore proche de "${dupTitle}" après 3 propositions, publié quand même`);
      console.log(`[Cron1] Lucas : sujet=${sujet}${nomProduit ? `, produit=${nomProduit}` : ''}`);
      await logActivity('thomas', 'Thomas',
        `Cron étape 2 : Lucas → ${sujet}`,
        'success', Date.now() - step2Start, { sujet, mots_cles: motsCles, attempt: lucasAttempt }
      );
      break;
    } else {
      sujet = `Conseils pratiques pour votre ${animal.replace(/s$/, '')} en ${season}`;
      motsCles = [animal, season, 'conseils', 'bien-être', 'santé'];
      errors.push(`Étape 2: ${lucasResult.error}`);
      await logActivity('thomas', 'Thomas',
        `Cron étape 2 erreur Lucas -fallback sujet utilisé`,
        'error', Date.now() - step2Start
      );
      break;
    }
    }  // fin boucle retry Lucas

    // ─── ÉTAPE 3 : Marie écrit l'article ─────────────────────────────────
    const step3Start = Date.now();
    const productsStr = productsWithLinks
      .map(p => p.affiliate_url ? `- ${p.name} → ${p.affiliate_url}` : `- ${p.name}`)
      .join('\n');
    // Lien vers la boutique filtrée sur l'animal (catch-all : on garde le trafic sur le site)
    const boutiqueUrl = `https://www.mespoilus.com/boutique?category=${animal}`;

    // Sélection autour d'un besoin : liste plus large (types de produits variés) pour que Marie
    // trouve 4 à 6 produits réellement liés au sujet, au lieu des 8 mieux notés de la catégorie.
    let selectionProductsStr = '';
    if (forcedType === 'selection') {
      try {
        const { data: selRows } = await supabase
          .from('catalog_best_offer')
          .select('name, affiliate_url, product_type')
          .or(`category.eq.${animal},categories.cs.{${animal}}`)
          .gt('price', 0)
          .order('rating', { ascending: false, nullsFirst: false })
          .limit(60);
        selectionProductsStr = ((selRows ?? []) as (ProductRow & { product_type?: string | null })[])
          .filter(p => p.affiliate_url)
          .map(p => `- ${p.name}${p.product_type ? ` [${p.product_type}]` : ''} → ${p.affiliate_url}`)
          .join('\n');
      } catch { /* liste standard utilisée */ }
    }

    // Article des fêtes : produits de Noël de la boutique quand il y en a (jusqu'au 25 décembre)
    let noelProductsStr = '';
    if (forcedType === 'noel' && noelTheme(now).startsWith('NOËL')) {
      try {
        const { data: noelProducts } = await supabase
          .from('catalog_best_offer')
          .select('name, affiliate_url')
          .or(`category.eq.${animal},categories.cs.{${animal}}`)
          .filter('name_search', 'imatch', '\\mnoel')
          .limit(12);
        noelProductsStr = (noelProducts ?? []).map(p => `- ${p.name} → ${p.affiliate_url}`).join('\n');
      } catch { /* sans produit */ }
    }

    // Articles publiés le 25 décembre et le 1er janvier (heure belge) : ils se terminent par des vœux
    const brusselsDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(now).slice(5);
    const voeuxFete = forcedType === 'noel' && brusselsDay === '12-25' ? 'un joyeux Noël' : forcedType === 'noel' && brusselsDay === '01-01' ? 'une bonne et heureuse année' : '';
    const voeuxNoel = voeuxFete
      ? `\nVŒUX : cet article paraît un jour de fête. Termine le texte, après la conclusion, par une courte phrase de vœux au vouvoiement : l'équipe de Mes Poilus vous souhaite ${voeuxFete}, à vous et à vos compagnons à poils, plumes ou écailles. Pas d'emoji ni de tiret long.\n`
      : '';

    const produitSection = forcedType === 'noel'
      ? `\nARTICLE DES FÊTES : c'est d'abord un article de CONSEILS (sécurité, bien-être, erreurs à éviter). ${noelProductsStr ? `Tu peux citer 1 à 3 produits, SEULEMENT s'ils ont un vrai rapport avec le sujet, choisis EXCLUSIVEMENT dans cette liste et avec leur lien EXACT :\n${noelProductsStr}\n` : ''}Sinon renvoie vers notre boutique : [notre boutique](${boutiqueUrl}). N'invente JAMAIS de produit ni de lien. INTERDIT : présenter un animal comme une idée de cadeau. Le lien vers l'adoption n'est PAS obligatoire dans cet article.\n`
      : forcedType === 'selection'
      ? `\nSTRUCTURE OBLIGATOIRE POUR CET ARTICLE (sélection autour d'un besoin) :
L'article répond d'abord au BESOIN du lecteur (conseils, erreurs à éviter, comment choisir), puis présente 4 à 6 produits de TYPES DIFFÉRENTS qui y répondent, choisis EXCLUSIVEMENT dans cette liste de produits réellement disponibles dans notre boutique :
${selectionProductsStr || productsStr || '(aucun produit fourni)'}
Ne retiens que les produits réellement liés au sujet. Pour chaque produit retenu :
- Titre H3 : à quoi il sert (ex. "Un abri pour qu'il se sente en sécurité"), puis le nom du produit
- 2-3 phrases : pourquoi il répond au besoin, à quoi faire attention
- Ne cite JAMAIS de note, d'étoiles ni de nombre d'avis.
- Lien d'achat en markdown avec EXACTEMENT le lien fourni à côté du produit.
RÈGLES ABSOLUES : jamais un article centré sur un seul produit ou une seule marque. N'invente JAMAIS de produit ni de lien, pas de liens de recherche Amazon. N'affirme jamais avoir testé les produits. Termine par un lien vers la boutique : [Voir tous les produits ${animal}](${boutiqueUrl}).\n`
      : forcedType === 'best_of'
      ? `\nSTRUCTURE OBLIGATOIRE POUR CET ARTICLE (sélection produits) :
Présente un TOP 3 à 5 produits recommandés, choisis EXCLUSIVEMENT dans la liste ci-dessous (ce sont les produits réellement disponibles dans notre boutique) :
${productsStr || '(aucun produit fourni)'}
Pour chaque produit :
- Titre H3 : nom du produit
- 2-3 phrases : pourquoi le choisir, avantages concrets pour l'animal
- Ne cite JAMAIS de note, d'étoiles ni de nombre d'avis.
- Lien d'achat en markdown en utilisant EXACTEMENT le lien fourni à côté du produit.${nomProduit && lienAffilie ? `\nProduit à mettre en avant en premier : [${nomProduit}](${lienAffilie})` : ''}
RÈGLE ABSOLUE : n'invente JAMAIS de produit ni de lien. N'utilise PAS de liens de recherche Amazon. Si tu veux suggérer plus de choix que la liste, ajoute un lien vers notre boutique : [Voir notre sélection ${animal}](${boutiqueUrl}).\n`
      : nomProduit && lienAffilie
        ? `\nPRODUIT / PARTENAIRE PRINCIPAL À METTRE EN AVANT :${urlPartner ? `\n- Marque : ${urlPartner} (mentionne ce nom nommément dans l'article)` : ''}\n- Nom produit : ${nomProduit}\n- Lien affilié (utilise ce lien EXACT dans le texte, ne l'invente pas) : ${lienAffilie}\n  Ex. dans le texte : [${nomProduit}](${lienAffilie})\n- Pour toute autre recommandation, utilise UNIQUEMENT les produits de la liste fournie ou un lien vers la boutique : [notre boutique](${boutiqueUrl}). N'invente jamais de produit ni de lien de recherche Amazon.\n`
        : `\nIntègre naturellement 1-2 recommandations de produits, choisies UNIQUEMENT dans cette liste de produits réellement disponibles (utilise leurs liens EXACTS) :\n${productsStr || '(aucun produit disponible)'}\nN'invente jamais de produit ni de lien. Si aucun produit ne convient, renvoie simplement vers notre boutique : [notre boutique](${boutiqueUrl}).\n`;
    const contextLines = [
      forcedType !== 'affiliation' ? `Saison : ${season}` : '',
      intention ? `Ce que cherche le lecteur : ${intention}` : '',
      raison ? `Pourquoi ce sujet maintenant : ${raison}` : '',
    ].filter(Boolean).join('\n');

    const animalPlural: Record<string, string> = {
      chien: 'chiens', chat: 'chats', oiseau: 'oiseaux', rongeur: 'rongeurs', reptile: 'reptiles',
    };
    const breedPageSection = selectedBreed
      ? `LIEN OBLIGATOIRE : tu dois inclure ce lien vers la fiche race EXACTEMENT tel quel dans l'article :\n[Découvrez notre fiche complète sur le ${selectedBreed.name}](https://www.mespoilus.com/races/${animalPlural[selectedBreed.animal] ?? selectedBreed.animal + 's'}/${selectedBreed.slug})\n`
      : '';

    const promoSection = urlPromo
      ? `\nCODES PROMO À INTÉGRER OBLIGATOIREMENT DANS L'ARTICLE :\n${urlPromo}\nMentionne ces codes promo de façon naturelle dans l'article (ex: "Profitez du code ESSENTIALS20 pour -20% sur la litière").\n`
      : '';

    const mariePrompt = `Écris un article de blog sur : ${sujet}
Animal concerné : ${animal}${selectedBreed ? `\nRace concernée : ${selectedBreed.name}` : ''}
Mots-clés SEO à intégrer naturellement : ${motsCles.join(', ')}
${contextLines ? `\nContexte :\n${contextLines}\n` : ''}${metaDesc ? `Meta description cible (155 chars max) : ${metaDesc}\n` : ''}
${produitSection}${voeuxNoel}
${promoSection}${breedPageSection}${relatedArticles.length ? `Articles récents ${animal} -intègre 1-2 liens internes si pertinent :\n${relatedArticles.map(a => `- [${a.title}](https://www.mespoilus.com/blog/${a.slug})`).join('\n')}\n` : ''}
STRUCTURE OBLIGATOIRE :
1. Introduction accrocheuse (2-3 phrases qui parlent directement au propriétaire, posent le problème et rassurent)
2. 5 à 6 sections avec titres H2 clairs et informatifs, dont AU MOINS UNE qui apporte un angle original (ce que les autres articles ne disent pas : un vrai danger méconnu, une erreur fréquente, une nuance importante)
3. Au moins une liste d'étapes pratiques numérotées (que faire concrètement)
4. Une section "En résumé" + une phrase d'engagement finale (question au lecteur, en VOUVOIEMENT comme tout l'article : "Et chez vous...", jamais "Et toi")
5. Une section "Pour aller plus loin" avec des organismes de référence (consigne SOURCES ci-dessous)

CONSIGNES :
- VOUVOIEMENT OBLIGATOIRE dans TOUT l'article : "vous", "votre", "vos", impératifs en -ez ("Vérifiez", "Pensez à"). JAMAIS "tu", "toi", "ton", "ta", "tes", ni d'impératif tutoyé ("Vérifie", "Pense à").
- INTERDIT : aucun emoji dans l'article. INTERDIT : aucun tiret long (— ou –) ; utilise une ponctuation classique (virgule, deux-points, parenthèses) ou coupe la phrase.
- Entre 1100 et 1400 mots au total. IMPORTANT : la longueur doit venir de contenu RÉELLEMENT utile (sous-sections détaillées, exemples concrets, étapes pratiques, cas particuliers) - JAMAIS de remplissage ou de répétitions. Termine toujours tes phrases et l'article, ne coupe jamais au milieu.
- Ton chaleureux, bienveillant et vivant, comme un passionné d'animaux qui conseille un ami (des observations concrètes, un point de vue). Tu peux dire "nous" au nom de la rédaction de Mes Poilus, mais JAMAIS "je" avec une vie personnelle : les articles sont rédigés par une IA, n'invente aucune expérience vécue, aucun animal possédé, aucune anecdote présentée comme personnelle.
- ${HONESTY_RULE}
- Public : propriétaires francophones (Belgique, France, Suisse, Canada)
- ORIGINALITÉ (crucial pour la qualité) : apporte un angle concret et spécifique (étapes détaillées, cas typiques, cas particuliers, erreurs fréquentes à éviter) plutôt que des généralités qu'on lit partout. Le lecteur doit apprendre quelque chose de précis et actionnable.
- SOURCES (obligatoire, crédibilité auprès de Google) : ${VET_SOURCES_PROMPT}
- EXPERTISE : sur les sujets santé/comportement, appuie-toi sur des références fiables (recommandations vétérinaires, associations reconnues) et rappelle de consulter un vétérinaire pour tout cas sérieux. N'invente JAMAIS de diplôme, de titre professionnel ni de fausse expérience clinique.
- Glisse 1-2 mises en situation concrètes pour rendre l'article vivant et unique, présentées comme des cas typiques (ex. "Imaginons un chat de 12 ans qui...", "C'est souvent le cas d'un chiot qui...") et jamais comme un vécu personnel ou un témoignage réel.
- LIENS OBLIGATOIRES dans le corps du texte, insérés NATURELLEMENT (jamais en bloc artificiel, sans alourdir la lecture) :
  - OBLIGATOIRE (vérifié automatiquement) : au moins un lien vers la boutique ou un produit. Lien boutique : [notre boutique](https://www.mespoilus.com/boutique) ou la catégorie concernée (ex: /boutique?category=${animal}). Un article SANS lien boutique/produit est invalide ;
  - un lien vers l'adoption, amené avec tact et seulement si c'est pertinent dans le contexte : [nos annonces d'adoption](https://www.mespoilus.com/adoption) ;
  - 1 à 2 liens vers d'autres articles du blog quand c'est pertinent (utilise la liste "Articles récents" fournie plus haut, format [titre](lien)).
  Ces liens doivent s'intégrer dans des phrases du texte, pas être collés à la fin.
- Ne jamais inventer de faits médicaux ou vétérinaires sans nuance
- TITRE optimisé pour le CLIC : 47 caractères MAXIMUM (c'est une contrainte technique stricte). Commence par le mot-clé principal, sois spécifique (ex: "Mon chien tousse : causes et solutions"). Évite les titres vagues et les listes longues.
- META DESCRIPTION : 150-155 caractères, donne envie de cliquer (bénéfice concret + légère curiosité), inclut le mot-clé principal.`;

    const marieResult = await executeAgentTask('marie', mariePrompt);
    pipelineTokens += marieResult.tokens_used ?? 0;
    if (!marieResult.success) throw new Error(marieResult.error ?? 'Marie a échoué');

    // Vérification longueur de l'article (hors frontmatter)
    const fmEnd = marieResult.content.indexOf('---', 3);
    const bodyForCount = fmEnd > -1 ? marieResult.content.slice(fmEnd + 3) : marieResult.content;
    let wordCount = bodyForCount.trim().split(/\s+/).filter(Boolean).length;
    if (wordCount < 1000) console.warn(`[Cron1] Article court: ${wordCount} mots (cible: 1100-1400)`);
    else console.log(`[Cron1] Article: ~${wordCount} mots ✓`);

    const slugMatch = marieResult.content.match(/^slug:\s*(.+)/m);
    const titleMatch = marieResult.content.match(/^title:\s*(.+)/m);
    const excerptMatch = marieResult.content.match(/^excerpt:\s*(.+)/m);
    // Même normalisation que runner.ts (sinon le slug lu ici ne correspond pas à celui en base)
    articleSlug = slugify(slugMatch?.[1]?.trim() ?? '');
    articleTitle = unquote(titleMatch?.[1]?.trim() ?? '') || sujet;
    // Garde-fou SEO : titre ≤ 47 chars (total "titre | Mes Poilus" ≤ 60 chars)
    if (articleTitle.length > 47) {
      const cut = articleTitle.lastIndexOf(' ', 45);
      articleTitle = articleTitle.slice(0, cut > 20 ? cut : 45);
    }
    articleExcerpt = unquote(excerptMatch?.[1]?.trim() ?? '');

    // Fallback : fetch depuis Supabase si slug non parsé du frontmatter
    if (!articleSlug) {
      await new Promise(r => setTimeout(r, 3000));
      const { data } = await supabase
        .from('articles')
        .select('slug, title, excerpt')
        .eq('status', 'published')
        .order('published_at', { ascending: false })
        .limit(1)
        .single();
      if (data) {
        articleSlug = data.slug ?? '';
        articleTitle = data.title ?? articleTitle;
        articleExcerpt = data.excerpt ?? articleExcerpt;
      }
    }

    console.log(`[Cron1] Marie : slug=${articleSlug}`);

    // Garde-fou longueur : un article de moins de 1000 mots est complété avant le nettoyage
    // emoji / tiret long ci-dessous (qui s'applique donc aussi au texte ajouté). Non bloquant.
    if (articleSlug && wordCount < MIN_ARTICLE_WORDS) {
      try {
        const { data: art } = await supabase.from('articles').select('content').eq('slug', articleSlug).maybeSingle();
        const expanded = art?.content ? await expandShortArticle(art.content) : null;
        if (expanded) {
          await supabase.from('articles').update({ content: expanded.content }).eq('slug', articleSlug);
          pipelineTokens += expanded.tokens;
          console.log(`[Cron1] Article court complété : ${wordCount} -> ${expanded.words} mots`);
          wordCount = expanded.words;
        }
      } catch (err) {
        console.warn('[Cron1] Complément article court échoué :', err instanceof Error ? err.message : err);
      }
    }

    // Nettoyage GARANTI du contenu publié : retire tout emoji et remplace les tirets longs (— –)
    // par une ponctuation classique, même si Marie en a glissé malgré le prompt. Non bloquant.
    if (articleSlug) {
      try {
        const { data: art } = await supabase.from('articles').select('content').eq('slug', articleSlug).maybeSingle();
        if (art?.content) {
          const cleaned = normalizeVetSourceLinks(art.content)
            .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{1F1E6}-\u{1F1FF}\u{FE0F}]/gu, '')
            .replace(/\s*[—–]\s*/g, ', ')
            .replace(/,\s*,/g, ',')
            .replace(/ {2,}/g, ' ');
          if (cleaned !== art.content) {
            await supabase.from('articles').update({ content: cleaned }).eq('slug', articleSlug);
            console.log('[Cron1] Contenu nettoye (emoji, tiret long, liens de sources)');
          }
        }
      } catch { /* non bloquant */ }
    }

    // Garde-fou honnêteté : aucune affirmation fausse (produits "testés", vécu inventé...). Phrases
    // réécrites, ou supprimées si la réécriture n'est pas sûre. Reste éventuel signalé par email.
    if (articleSlug) {
      try {
        const { data: art } = await supabase.from('articles').select('content, excerpt, meta_description').eq('slug', articleSlug).maybeSingle();
        const result = art?.content ? await removeFalseClaims(art.content) : null;
        const honest = (t: string | null | undefined) => (t ?? '').split(/(?<=[.!?])\s+/).filter(s => !hasFalseClaim(s)).join(' ').trim();
        const update: { content?: string; excerpt?: string; meta_description?: string | null } = {};
        if (result) { update.content = result.content; pipelineTokens += result.tokens; }
        if (art?.excerpt && hasFalseClaim(art.excerpt)) {
          // Résumé entièrement fautif : première phrase de l'article, débarrassée du Markdown
          const firstLine = (update.content ?? art.content ?? '').split('\n').find((l: string) => l.trim() && !/^[#>*-]/.test(l.trim())) ?? '';
          update.excerpt = honest(art.excerpt) || honest(firstLine.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '')).slice(0, 200) || articleTitle;
          articleExcerpt = update.excerpt;
        }
        // meta_description vide : la page retombe sur le résumé
        if (art?.meta_description && hasFalseClaim(art.meta_description)) update.meta_description = honest(art.meta_description) || null;
        if (Object.keys(update).length > 0) {
          await supabase.from('articles').update(update).eq('slug', articleSlug);
          console.log(`[Cron1] Honnêteté : ${result?.fixed ?? 0} phrase(s) corrigée(s), champs ${Object.keys(update).join(', ')}`);
        }
        if (result?.remaining.length) {
          await sendEmail({
            to: 'contact@mespoilus.com',
            subject: '[Mes Poilus] Article à relire : affirmation à vérifier',
            html: `<p>L'article <a href="https://www.mespoilus.com/blog/${articleSlug}">${articleSlug}</a> contient des phrases à corriger à la main :</p><ul>${result.remaining.map(r => `<li>${r.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`).join('')}</ul>`,
          });
        }
      } catch (err) {
        console.warn('[Cron1] Contrôle honnêteté échoué :', err instanceof Error ? err.message : err);
      }
    }

    // Garde-fou vouvoiement : le site vouvoie ses lecteurs. Lignes tutoyées réécrites au vouvoiement,
    // celles qui ne peuvent pas l'être sûrement sont signalées par email. Non bloquant.
    if (articleSlug) {
      try {
        const { data: art } = await supabase.from('articles').select('content').eq('slug', articleSlug).maybeSingle();
        const result = art?.content ? await fixTutoiement(art.content) : null;
        if (result && result.fixed > 0) {
          await supabase.from('articles').update({ content: result.content }).eq('slug', articleSlug);
          console.log(`[Cron1] Vouvoiement : ${result.fixed} ligne(s) corrigée(s)`);
        }
        if (result?.remaining.length) {
          await sendEmail({
            to: 'contact@mespoilus.com',
            subject: '[Mes Poilus] Article à relire : tutoiement',
            html: `<p>L'article <a href="https://www.mespoilus.com/blog/${articleSlug}">${articleSlug}</a> tutoie encore le lecteur dans ces lignes :</p><ul>${result.remaining.map(r => `<li>${r.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`).join('')}</ul>`,
          });
        }
      } catch (err) {
        console.warn('[Cron1] Contrôle vouvoiement échoué :', err instanceof Error ? err.message : err);
      }
    }

    // Garde-fou titre, résumé, méta-description et slug (06/12/2026) : le contrôle ci-dessus ne lisait que le corps.
    // Résumés tutoyés corrigés au vouvoiement ; slug avec une lettre triplée (ex. "onduleee") signalé par email.
    if (articleSlug) {
      try {
        const { data: art } = await supabase.from('articles').select('title, excerpt, meta_description').eq('slug', articleSlug).maybeSingle();
        const patch: Record<string, string> = {};
        const problems: string[] = [];
        for (const k of ['title', 'excerpt', 'meta_description'] as const) {
          const v = art?.[k];
          if (!v || !findTutoiement(v).length) continue;
          const r = await fixTutoiement(v);
          if (r && r.fixed > 0 && !r.remaining.length) patch[k] = r.content.trim();
          else problems.push(`${k} tutoyé : ${v}`);
        }
        if (Object.keys(patch).length) await supabase.from('articles').update(patch).eq('slug', articleSlug);
        if (/[a-z]{1}/.test(articleSlug) && articleSlug.split('').some((c, i, a) => i > 1 && c !== '-' && c === a[i - 1] && c === a[i - 2])) problems.push(`slug suspect (lettre triplée) : ${articleSlug}`);
        if (problems.length) {
          await sendEmail({
            to: 'contact@mespoilus.com',
            subject: '[Mes Poilus] Article à relire : titre, résumé ou adresse',
            html: `<p>Article <a href="https://www.mespoilus.com/blog/${articleSlug}">${articleSlug}</a> :</p><ul>${problems.map(r => `<li>${r.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`).join('')}</ul>`,
          });
        }
      } catch (err) {
        console.warn('[Cron1] Contrôle métadonnées échoué :', err instanceof Error ? err.message : err);
      }
    }

    // Garde-fou maillage boutique : tout article DOIT contenir au moins un lien boutique ou produit.
    // Si Marie l'a oublié malgré le prompt, on injecte un lien vers la boutique de la catégorie
    // juste avant le dernier paragraphe. Non bloquant.
    if (articleSlug) {
      try {
        const { data: art } = await supabase.from('articles').select('content').eq('slug', articleSlug).maybeSingle();
        const content = art?.content ?? '';
        const hasShopLink = /\]\([^)]*(\/boutique|awin1\.com|amazon\.|dpbolvw|jdoqocy|kqzyfj)/i.test(content);
        if (content && !hasShopLink) {
          const boutiqueUrl = `https://www.mespoilus.com/boutique?category=${animal}`;
          const sentence = `Pour trouver le matériel et les produits adaptés, jetez un oeil à [notre boutique ${animal}](${boutiqueUrl}).`;
          const lines = content.split('\n');
          let idx = lines.length - 1;
          while (idx > 0 && !lines[idx].trim()) idx--; // dernier paragraphe non vide
          lines.splice(idx, 0, '', sentence);
          await supabase.from('articles').update({ content: lines.join('\n') }).eq('slug', articleSlug);
          console.log('[Cron1] Lien boutique injecte (garde-fou maillage)');
        }
      } catch { /* non bloquant */ }
    }

    // IndexNow : notifie Bing/Yandex de la nouvelle URL pour une indexation quasi instantanée.
    if (articleSlug) {
      await pingIndexNow(`https://www.mespoilus.com/blog/${articleSlug}`);
    }

    // Sauvegarder le partenaire mis en avant (requiert migration_featured_partner.sql)
    if (articleSlug && (nomProduit || urlPromo || urlPartner)) {
      try {
        const partnerLabel = urlPartner || nomProduit;
        await supabase.from('articles').update({
          ...(partnerLabel ? { featured_partner: partnerLabel } : {}),
          ...(urlPromo ? { promo_codes: urlPromo } : {}),
        }).eq('slug', articleSlug);
      } catch { /* migration non encore appliquée -pas de blocage */ }
    }

    // Sauvegarder la race utilisée (requiert migration_article_breed.sql)
    if (forcedType === 'race' && selectedBreed && articleSlug) {
      try {
        await supabase.from('articles').update({ breed_slug: selectedBreed.slug }).eq('slug', articleSlug);
        console.log(`[Cron1] breed_slug "${selectedBreed.slug}" enregistré`);
      } catch { /* migration non encore appliquée -pas de blocage */ }
    }

    // Type éditorial (migration_article_type.sql) : permet de comparer les types dans les bilans GSC
    if (articleSlug) {
      try {
        await supabase.from('articles').update({ article_type: forcedType }).eq('slug', articleSlug);
      } catch { /* non-bloquant */ }
    }

    // Temps de lecture calculé depuis le vrai nombre de mots (250 mots/min)
    if (articleSlug && wordCount > 0) {
      try {
        await supabase.from('articles')
          .update({ reading_time: Math.max(1, Math.ceil(wordCount / 250)) })
          .eq('slug', articleSlug);
      } catch { /* non-bloquant */ }
    }

    // ─── IMAGE : race → photo Supabase directe, sinon Pexels/Awin ─────────────
    let imageUrl: string | null = null;
    if (articleSlug) {
      try {
        // Vérifier si l'article a déjà une image (runner.ts peut l'avoir ajoutée)
        const { data: imgCheck } = await supabase
          .from('articles').select('image_url').eq('slug', articleSlug).maybeSingle();
        imageUrl = imgCheck?.image_url ?? null;

        // Image forcée depuis CronLauncher : priorité absolue
        if (!imageUrl && urlForcedImage) {
          imageUrl = urlForcedImage;
          await supabase.from('articles').update({
            image_url: imageUrl,
            image_alt: urlPartner ? `Image ${urlPartner}` : `Image article ${animal}`,
          }).eq('slug', articleSlug);
          console.log(`[Cron1] Image forcée utilisée: ${imageUrl.slice(0, 60)} ✅`);
        }

        // TYPE RACE : utiliser la photo de la race stockée dans Supabase
        if (!imageUrl && selectedBreed?.photo_url) {
          imageUrl = selectedBreed.photo_url;
          await supabase.from('articles').update({
            image_url: imageUrl,
            image_alt: `Photo de ${selectedBreed.name}`,
          }).eq('slug', articleSlug);
          console.log(`[Cron1] Image race "${selectedBreed.name}": photo Supabase ✅`);
        }

        // Photo de l'espèce citée dans le sujet (ex. "perruche ondulée") : nom le plus long reconnu
        // (pas pour un article des fêtes : photo de l'animal à Noël via Pexels)
        if (!imageUrl && forcedType !== 'noel') {
          const subjectLc = `${sujet} ${articleTitle}`.toLowerCase();
          const species = speciesPhotos
            .filter(sp => sp.name.length >= 4 && subjectLc.includes(sp.name.toLowerCase()))
            .sort((x, y) => y.name.length - x.name.length)[0];
          if (species) {
            imageUrl = species.photo_url;
            await supabase.from('articles').update({
              image_url: imageUrl,
              image_alt: `Photo de ${species.name}`,
            }).eq('slug', articleSlug);
            console.log(`[Cron1] Image espèce "${species.name}": photo Supabase ✅`);
          }
        }

        // Sinon photo Pexels de l'animal. Plus jamais l'image d'un produit (22/11/2026) : les posts
        // avec une photo produit n'avaient aucune interaction sur les réseaux. Pour une sélection,
        // requête sur l'animal seul (les mots du sujet, ex. "litière", ramènent des photos d'objets).
        if (!imageUrl) {
          console.log(`[Cron1] Image: téléchargement Pexels pour catégorie "${animal}"...`);
          const photo = await Promise.race([
            getPhotoForCategory(animal, forcedType === 'selection' ? undefined : forcedType === 'noel' ? 'christmas' : sujet, 'landscape', `${sujet} ${articleTitle ?? ''}`),
            new Promise<null>(r => setTimeout(() => r(null), 5000)),
          ]);
          if (photo) {
            const stored = await downloadAndStorePhoto(photo.url, `article-${articleSlug}.jpg`);
            imageUrl = stored ?? photo.url;
            await supabase.from('articles').update({
              image_url: imageUrl,
              image_alt: photo.alt,
              image_credit: photo.credit,
              image_credit_url: photo.creditUrl,
            }).eq('slug', articleSlug);
            console.log('[Cron1] Image Pexels:', stored ? 'stockée Supabase ✅' : 'URL directe');
          } else {
            console.log('[Cron1] Image: Pexels indisponible (clé absente ou timeout)');
          }
        }
        if (imageUrl) {
          console.log('[Cron1] Image:', imageUrl.slice(0, 60));
        }
      } catch (err) {
        console.warn('[Cron1] Image erreur:', err instanceof Error ? err.message : err);
      }
    }

    // FAQ SEO (longue traîne + JSON-LD FAQPage) - non bloquant
    if (articleSlug) {
      try {
        const { data: art } = await supabase.from('articles').select('content').eq('slug', articleSlug).maybeSingle();
        if (art?.content) {
          const faq = (await generateFaq(articleTitle, art.content)).filter(f => !hasFalseClaim(f.q) && !hasFalseClaim(f.a));
          if (faq.length > 0) {
            await supabase.from('articles').update({ faq }).eq('slug', articleSlug);
            console.log(`[Cron1] FAQ générée: ${faq.length} questions`);
          }
        }
      } catch (e) { console.warn('[Cron1] FAQ erreur:', e instanceof Error ? e.message : e); }
    }

    // Maillage interne ARRIÈRE (Option B) : ajoute un lien vers le NOUVEL article dans 1-2 anciens
    // articles de la même catégorie → Google découvre + transmet de l'autorité au nouvel article.
    // Append-only (ne touche jamais au corps existant), idempotent, plafonné. Non bloquant.
    const linkedSlugs: string[] = []; // anciens articles modifiés par le maillage arrière (pages à rafraîchir)
    if (articleSlug) {
      try {
        const newUrl = `https://www.mespoilus.com/blog/${articleSlug}`;
        const { data: candidates } = await supabase
          .from('articles')
          .select('id, slug, content')
          .eq('status', 'published')
          .neq('slug', articleSlug)
          .or(`category.eq.${animal},categories.cs.{${animal}}`)
          .order('published_at', { ascending: false })
          .limit(8);
        const targets = (candidates ?? []).filter((a: { content: string | null }) => {
          if (!a.content || a.content.includes(newUrl)) return false;          // déjà lié
          return (a.content.match(/À lire aussi/g) ?? []).length < 3;          // pas surchargé
        }).slice(0, 2);
        for (const t of targets as { id: string; slug: string; content: string }[]) {
          if (t.slug) linkedSlugs.push(t.slug);
          const block = `\n\n> 📖 **À lire aussi :** [${articleTitle}](${newUrl})\n`;
          await supabase.from('articles').update({ content: t.content + block }).eq('id', t.id);
        }
        if (targets.length) console.log(`[Cron1] Maillage arrière: lien ajouté dans ${targets.length} article(s)`);
      } catch (e) { console.warn('[Cron1] Maillage arrière erreur:', e instanceof Error ? e.message : e); }
    }

    // Pages en cache (ISR) : l'article a été retouché après sa création (complément, nettoyage, FAQ, honnêteté,
    // maillage) et le rafraîchissement fait à la création date d'avant ces modifications (07/12/2026)
    if (articleSlug) {
      revalidatePath('/');
      revalidatePath('/blog');
      revalidatePath(`/blog/${articleSlug}`);
      for (const s of linkedSlugs) revalidatePath(`/blog/${s}`);
    }

    // Supersede les anciens article_ready non consommés (évite que le social poste un vieux sujet)
    await supabase.from('cron_state').update({ status: 'superseded' }).eq('status', 'article_ready');

    // Sauvegarde dans cron_state pour que le cron social le lise dans 30min
    // (le social récupère l'image via le slug → save-social-post, garantissant la même image que l'article)
    await supabase.from('cron_state').insert({
      slug: articleSlug,
      title: articleTitle,
      excerpt: articleExcerpt,
      status: 'article_ready',
    });

    await logActivity('thomas', 'Thomas',
      `Cron étape 3 : Marie → article prêt (slug: ${articleSlug})`,
      'success', Date.now() - step3Start,
      { article_slug: articleSlug, article_title: articleTitle }
    );

  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erreur inconnue';
    errors.push(msg);
    console.error('[Cron1] erreur:', msg);
    await logActivity('thomas', 'Thomas', `Cron blog erreur: ${msg}`, 'error', Date.now() - globalStart);
  }

  const totalDuration = Date.now() - globalStart;

  // Incrémenter les stats de Thomas (orchestrateur du cron)
  try {
    const existing = await supabase.from('agent_stats').select('tasks_completed,total_tokens_used').eq('agent_id', 'thomas').maybeSingle();
    if (existing.error) console.error('[thomas-stats] select erreur:', existing.error.message);
    const row = existing.data;
    if (!row) {
      const ins = await supabase.from('agent_stats').insert({ agent_id: 'thomas', tasks_completed: 1, tasks_failed: 0, total_tokens_used: pipelineTokens, last_active: new Date().toISOString() });
      console.log('[thomas-stats] insert:', ins.error ? ins.error.message : 'OK');
    } else {
      const upd = await supabase.from('agent_stats').update({ tasks_completed: (row.tasks_completed ?? 0) + 1, total_tokens_used: (row.total_tokens_used ?? 0) + pipelineTokens, last_active: new Date().toISOString() }).eq('agent_id', 'thomas');
      console.log('[thomas-stats] update:', upd.error ? upd.error.message : 'OK');
    }
  } catch (err) {
    console.error('[thomas-stats] exception:', err instanceof Error ? err.message : err);
  }

  await logActivity('thomas', 'Thomas',
    `[Cron blog] terminé -${articleSlug || 'échec'}`,
    errors.length === 0 ? 'success' : 'error',
    totalDuration,
    { slug: articleSlug, animal, season, errors },
    pipelineTokens
  );

  console.log(`[Cron1] Terminé en ${totalDuration}ms -slug=${articleSlug}`);

  return NextResponse.json({
    success: !!articleSlug,
    duration_ms: totalDuration,
    animal, season, sujet, article_slug: articleSlug,
    ...(errors.length ? { errors } : {}),
  });
}
