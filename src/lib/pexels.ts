const BASE_URL = 'https://api.pexels.com/v1';

const CATEGORY_QUERIES: Record<string, string> = {
  chiens:   'dog puppy cute',
  chats:    'cat kitten cute',
  oiseaux:  'bird parrot pet',
  rongeurs: 'rabbit hamster guinea pig',
  reptiles: 'lizard gecko reptile',
  general:  'pet animal cute',
};

/**
 * Espèce citée dans le sujet de l'article (23/12/2026) : sans elle, un article "Tortue d'eau à Noël" (catégorie
 * reptiles) recevait la photo d'un gecko ("lizard gecko reptile christmas"). L'espèce remplace la requête de la
 * catégorie, et la photo retenue doit la nommer dans sa description quand c'est possible.
 * Ordre : les noms les plus précis d'abord (le premier trouvé gagne).
 */
const SPECIES: { fr: RegExp; query: string; alt: RegExp }[] = [
  { fr: /tortue (d.eau|aquatique|de floride)/, query: 'water turtle', alt: /turtle|terrapin/ },
  { fr: /tortue/, query: 'tortoise', alt: /tortoise|turtle/ },
  { fr: /dragon barbu|pogona/, query: 'bearded dragon', alt: /bearded dragon|pogona/ },
  { fr: /cam[ée]l[ée]on/, query: 'chameleon', alt: /chameleon/ },
  { fr: /gecko/, query: 'leopard gecko', alt: /gecko/ },
  { fr: /python|boa|serpent|couleuvre/, query: 'snake', alt: /snake|python|boa/ },
  { fr: /iguane/, query: 'iguana', alt: /iguana/ },
  { fr: /cochon d.inde|cobaye/, query: 'guinea pig', alt: /guinea pig|cavy/ },
  { fr: /lapin/, query: 'rabbit', alt: /rabbit|bunny/ },
  { fr: /hamster/, query: 'hamster', alt: /hamster/ },
  { fr: /chinchilla/, query: 'chinchilla', alt: /chinchilla/ },
  { fr: /furet/, query: 'ferret', alt: /ferret/ },
  { fr: /gerbille/, query: 'gerbil', alt: /gerbil/ },
  { fr: /\brats?\b/, query: 'pet rat', alt: /\brats?\b/ },
  { fr: /souris/, query: 'pet mouse', alt: /mouse|mice/ },
  { fr: /perruche|calopsitte|inséparable/, query: 'budgie parakeet', alt: /budgie|parakeet|cockatiel|lovebird/ },
  { fr: /perroquet|gris du gabon|ara\b|cacato[eè]s|conure/, query: 'parrot', alt: /parrot|macaw|cockatoo|conure/ },
  { fr: /canari/, query: 'canary bird', alt: /canary/ },
  { fr: /chiot/, query: 'puppy', alt: /puppy|dog/ },
  { fr: /chaton/, query: 'kitten', alt: /kitten|cat/ },
];

function speciesOf(subject?: string) {
  if (!subject) return null;
  const s = subject.toLowerCase();
  return SPECIES.find(sp => sp.fr.test(s)) ?? null;
}

interface PexelsPhoto {
  id: number;
  alt: string;
  photographer: string;
  photographer_url: string;
  src: { large2x: string; large: string; square: string };
}

interface PexelsResponse {
  photos: PexelsPhoto[];
}

export interface CategoryPhoto {
  url: string;
  alt: string;
  credit: string;
  creditUrl: string;
}

/** subject : sujet ou titre complet de l'article, sert seulement à reconnaître l'espèce (voir SPECIES). */
export async function getPhotoForCategory(category: string, title?: string, orientation: 'landscape' | 'square' = 'landscape', subject?: string): Promise<CategoryPhoto | null> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) {
    console.log('[pexels] PEXELS_API_KEY absent');
    return null;
  }

  const sp = speciesOf(subject);
  const base = sp?.query ?? CATEGORY_QUERIES[category] ?? CATEGORY_QUERIES.general;
  const titleWords = title
    ? title.toLowerCase().replace(/[^\wÀ-ÿ\s]/g, '').split(/\s+/).filter(w => w.length > 4).slice(0, 2).join(' ')
    : '';
  // Avec une espèce reconnue : page 1 ou 2 seulement (résultats les plus pertinents), puis requête sans les
  // mots du titre si elle ne donne rien (ex. "water turtle christmas" -> "water turtle")
  const queries = [...new Set([titleWords ? `${base} ${titleWords}` : base, base])];

  try {
    let photos: PexelsPhoto[] = [];
    for (const query of queries) {
      const page = Math.ceil(Math.random() * (sp ? 2 : 5));
      const res = await fetch(
        `${BASE_URL}/search?query=${encodeURIComponent(query)}&per_page=15&page=${page}&orientation=${orientation}`,
        { headers: { Authorization: key }, cache: 'no-store' }
      );
      if (!res.ok) {
        console.error('[pexels] API erreur:', res.status, res.statusText);
        return null;
      }
      const data = await res.json() as PexelsResponse;
      photos = data.photos ?? [];
      // Espèce : seulement les photos dont la description la nomme (s'il y en a)
      if (sp) { const named = photos.filter(p => sp.alt.test((p.alt ?? '').toLowerCase())); if (named.length) { photos = named; break; } if (query !== base) { photos = []; continue; } }
      if (photos.length) break;
      console.log('[pexels] aucun résultat pour:', query);
    }
    if (!photos.length) return null;
    const photo = photos[Math.floor(Math.random() * photos.length)];
    return {
      // 'large' (940px) au lieu de 'large2x' (1880px) : les images s'affichent au max à ~940px,
      // donc large2x doublait le poids pour rien → réduit fortement le Cached Egress Supabase.
      url: orientation === 'square' ? (photo.src.square || photo.src.large) : (photo.src.large || photo.src.large2x),
      alt: photo.alt || `Photo ${category}`,
      credit: photo.photographer,
      creditUrl: photo.photographer_url,
    };
  } catch (err) {
    console.error('[pexels] exception:', err instanceof Error ? err.message : err);
    return null;
  }
}
