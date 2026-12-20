export type AnimalType = 'chien' | 'chat' | 'oiseau' | 'rongeur' | 'reptile';

export interface BreedSeed {
  name: string;
  slug: string;
  animal: AnimalType;
}

export interface BreedContent {
  excerpt: string;
  description: string;
  origine: string;
  taille: 'petit' | 'moyen' | 'grand' | 'très grand';
  poids: string;
  esperance_vie: string;
  caractere: string[];
  entretien: string;
  alimentation: string;
  sante: string;
  convient_pour: {
    appartement: boolean;
    jardin: boolean;
    enfants: boolean;
    debutants: boolean;
    seniors: boolean;
  };
  niveau_activite: 'faible' | 'modéré' | 'élevé' | 'très élevé';

  // --- Fiche complète (v2), rédigée et relue à la main. Tous les champs sont optionnels : les
  // fiches générées (v1) continuent de s'afficher comme avant. `fiche_complete: true` rend la
  // fiche indexable (voir lib/breed-indexing.ts), SAUF si `a_valider` est true : les fiches du cron
  // restent en noindex tant que la validation n'a pas été faite depuis l'admin des races.
  fiche_complete?: boolean;
  /** Fiche générée par le cron, en attente de validation humaine : noindex partout, hors sitemaps. Passe à false à la validation. */
  a_valider?: boolean;
  /** Raisons pour lesquelles le cron n'a pas pu marquer la fiche complète (affichées dans l'admin). */
  raisons_validation?: string[];
  /** Date ISO de la validation humaine. */
  validee_le?: string;
  /** Genre grammatical du nom de la race en français : 'f' pour la Couleuvre royale, 'm' (défaut) pour le Whippet. */
  genre?: 'm' | 'f';
  /** Trace de l'auteur de la rédaction v2 (ex. 'claude-code-2026-12-06'). */
  redaction?: string;
  /** Date ISO (AAAA-MM-JJ) de la dernière relecture, affichée sur la fiche. */
  mis_a_jour?: string;
  /** Hauteur au garrot en cm (standard officiel), ex. { male: '47 à 51 cm', femelle: '44 à 47 cm' }. */
  taille_cm?: { male?: string; femelle?: string };
  poids_detail?: { male?: string; femelle?: string };
  /** Taille en lignes libres quand elle varie (ex. Caniche : une ligne par variété). Utilisé si taille_cm est absent. */
  taille_texte?: string[];
  /** Pour qui : points concrets, assumés. */
  pour_qui?: string[];
  /** Pas pour qui : limites réelles de la race. */
  pas_pour_qui?: string[];
  /** Points de santé précis (maladies réellement documentées pour la race). */
  sante_points?: string[];
  /** Démarches légales et clubs de race, par pays. Uniquement des faits vérifiés avec source. */
  reglementation?: {
    intro?: string;
    pays?: { nom: string; points: string[]; club?: { nom: string; url?: string } }[];
  };
  /** Sources citées en bas de fiche. */
  sources?: { label: string; url: string }[];
}

export interface Breed {
  id: string;
  animal: AnimalType;
  name: string;
  slug: string;
  content: BreedContent | null;
  photo_url: string | null;
  photo_focus?: string | null;
  status: 'draft' | 'published';
  generated_at: string | null;
  created_at: string;
}

export const ANIMAL_URL_MAP: Record<string, AnimalType> = {
  chiens:   'chien',
  chats:    'chat',
  oiseaux:  'oiseau',
  rongeurs: 'rongeur',
  reptiles: 'reptile',
};

export const ANIMAL_LABEL: Record<AnimalType, string> = {
  chien:   'Chiens',
  chat:    'Chats',
  oiseau:  'Oiseaux',
  rongeur: 'Petits mammifères',
  reptile: 'Reptiles',
};

/** Singulier, pour les phrases ("Aucun chat à l'adoption"). La catégorie "rongeur" regroupe aussi lapins, furets, hérissons : d'où "petit mammifère". */
export const ANIMAL_SINGULAR: Record<AnimalType, string> = {
  chien: 'chien', chat: 'chat', oiseau: 'oiseau', rongeur: 'petit mammifère', reptile: 'reptile',
};

/**
 * Articles d'un nom de race selon son genre (content.genre : 'm' ou 'f', masculin par défaut) :
 * "le Whippet" / "la Couleuvre Royale" / "l'Abyssin", "du" / "de la" / "de l'", "un" / "une".
 */
export function breedGrammar(name: string, genre?: string | null): { le: string; du: string; un: string } {
  const elide = /^[aeiouyàâäéèêëîïôöùûü]/i.test(name) || /^h[ée](risson|térodon)/i.test(name);
  const f = genre === 'f';
  return {
    le: elide ? "l'" : f ? 'la ' : 'le ',
    du: elide ? "de l'" : f ? 'de la ' : 'du ',
    un: f ? 'une ' : 'un ',
  };
}

export const ANIMAL_URL: Record<AnimalType, string> = {
  chien:   'chiens',
  chat:    'chats',
  oiseau:  'oiseaux',
  rongeur: 'rongeurs',
  reptile: 'reptiles',
};

export const ANIMAL_EMOJI: Record<AnimalType, string> = {
  chien:   '🐕',
  chat:    '🐈',
  oiseau:  '🦜',
  rongeur: '🐹',
  reptile: '🦎',
};

export const ANIMAL_GRADIENT: Record<AnimalType, string> = {
  chien:   'from-orange-600 to-amber-800',
  chat:    'from-pink-600 to-rose-800',
  oiseau:  'from-blue-600 to-indigo-800',
  rongeur: 'from-green-600 to-emerald-800',
  reptile: 'from-teal-600 to-cyan-800',
};

/**
 * Races que le cron des fiches ne doit JAMAIS générer (20/12/2026) : pas de source Wikipédia exploitable.
 * Elles restent dans BREEDS_SEED (sauf la mérione, animal sauvage retiré du site), car cette liste alimente
 * aussi les suggestions du formulaire d'adoption. Clés au format "animal:slug".
 */
export const BREEDS_SANS_FICHE: string[] = [
  'rongeur:cochon-d-inde-teddy',
  'rongeur:cochon-d-inde-skinny',
  'rongeur:cochon-d-inde-rex',
  'rongeur:cochon-d-inde-sheltie',
  'rongeur:cochon-d-inde-coronet',
  'rongeur:cochon-d-inde-texel',
  'rongeur:souris-a-epines',
  'rongeur:rat-dumbo',
  'rongeur:merione-de-shaw',
];

export const BREEDS_SEED: BreedSeed[] = [
  // ─── Chiens (50) ──────────────────────────────────────────────────────────────
  { name: 'Labrador Retriever',          slug: 'labrador-retriever',          animal: 'chien' },
  { name: 'Berger Allemand',             slug: 'berger-allemand',             animal: 'chien' },
  { name: 'Golden Retriever',            slug: 'golden-retriever',            animal: 'chien' },
  { name: 'Bouledogue Français',          slug: 'bouledogue-francais',         animal: 'chien' },
  { name: 'Husky Sibérien',              slug: 'husky-siberien',              animal: 'chien' },
  { name: 'Beagle',                      slug: 'beagle',                      animal: 'chien' },
  { name: 'Caniche',                     slug: 'caniche',                     animal: 'chien' },
  { name: 'Yorkshire Terrier',           slug: 'yorkshire-terrier',           animal: 'chien' },
  { name: 'Rottweiler',                  slug: 'rottweiler',                  animal: 'chien' },
  { name: 'Boxer',                       slug: 'boxer',                       animal: 'chien' },
  { name: 'Chihuahua',                   slug: 'chihuahua',                   animal: 'chien' },
  { name: 'Shih Tzu',                    slug: 'shih-tzu',                    animal: 'chien' },
  { name: 'Teckel',                      slug: 'teckel',                      animal: 'chien' },
  { name: 'Dobermann',                   slug: 'dobermann',                   animal: 'chien' },
  { name: 'Border Collie',               slug: 'border-collie',               animal: 'chien' },
  { name: 'Berger Australien',           slug: 'berger-australien',           animal: 'chien' },
  { name: 'Jack Russell Terrier',        slug: 'jack-russell-terrier',        animal: 'chien' },
  { name: 'Cavalier King Charles',       slug: 'cavalier-king-charles',       animal: 'chien' },
  { name: 'Bichon Frisé',               slug: 'bichon-frise',                animal: 'chien' },
  { name: 'Bouledogue Anglais',          slug: 'bouledogue-anglais',          animal: 'chien' },
  { name: 'Malinois Belge',             slug: 'malinois-belge',              animal: 'chien' },
  { name: 'Spitz Nain',                  slug: 'spitz-nain',                  animal: 'chien' },
  { name: 'Cocker Anglais',             slug: 'cocker-anglais',              animal: 'chien' },
  { name: 'Dalmatien',                   slug: 'dalmatien',                   animal: 'chien' },
  { name: 'Setter Irlandais',            slug: 'setter-irlandais',            animal: 'chien' },
  { name: 'Akita Inu',                   slug: 'akita-inu',                   animal: 'chien' },
  { name: 'Samoyède',                    slug: 'samoyede',                    animal: 'chien' },
  { name: 'Chow-Chow',                   slug: 'chow-chow',                   animal: 'chien' },
  { name: 'Dogue Allemand',              slug: 'dogue-allemand',              animal: 'chien' },
  { name: 'Saint-Bernard',               slug: 'saint-bernard',               animal: 'chien' },
  { name: 'Braque de Weimar',            slug: 'braque-de-weimar',            animal: 'chien' },
  { name: 'Staffordshire Bull Terrier',  slug: 'staffordshire-bull-terrier',  animal: 'chien' },
  { name: 'Schnauzer Nain',              slug: 'schnauzer-nain',              animal: 'chien' },
  { name: 'Épagneul Breton',             slug: 'epagneul-breton',             animal: 'chien' },
  { name: 'Greyhound',                   slug: 'greyhound',                   animal: 'chien' },
  { name: 'Basenji',                     slug: 'basenji',                     animal: 'chien' },
  { name: 'Shiba Inu',                   slug: 'shiba-inu',                   animal: 'chien' },
  { name: 'Montagne des Pyrénées',       slug: 'montagne-des-pyrenees',       animal: 'chien' },
  { name: 'Terre-Neuve',                 slug: 'terre-neuve',                 animal: 'chien' },
  { name: 'Leonberg',                    slug: 'leonberg',                    animal: 'chien' },
  { name: 'Bouvier des Flandres',        slug: 'bouvier-des-flandres',        animal: 'chien' },
  { name: 'Braque Allemand',             slug: 'braque-allemand',             animal: 'chien' },
  { name: 'Berger de Shetland',          slug: 'berger-de-shetland',          animal: 'chien' },
  { name: 'Shar Pei',                    slug: 'shar-pei',                    animal: 'chien' },
  { name: 'Pékinois',                    slug: 'pekinois',                    animal: 'chien' },
  { name: 'Whippet',                     slug: 'whippet',                     animal: 'chien' },
  { name: 'Bichon Maltais',              slug: 'bichon-maltais',              animal: 'chien' },
  { name: 'Lhasa Apso',                  slug: 'lhasa-apso',                  animal: 'chien' },
  { name: 'Pointer Anglais',             slug: 'pointer-anglais',             animal: 'chien' },
  { name: 'Mastiff Anglais',             slug: 'mastiff-anglais',             animal: 'chien' },

  // ─── Chats (30) ───────────────────────────────────────────────────────────────
  { name: 'Maine Coon',                  slug: 'maine-coon',                  animal: 'chat' },
  { name: 'Persan',                      slug: 'persan',                      animal: 'chat' },
  { name: 'Siamois',                     slug: 'siamois',                     animal: 'chat' },
  { name: 'Bengal',                      slug: 'bengal',                      animal: 'chat' },
  { name: 'Ragdoll',                     slug: 'ragdoll',                     animal: 'chat' },
  { name: 'Sphynx',                      slug: 'sphynx',                      animal: 'chat' },
  { name: 'Sacré de Birmanie',           slug: 'sacre-de-birmanie',           animal: 'chat' },
  { name: 'Chartreux',                   slug: 'chartreux',                   animal: 'chat' },
  { name: 'Abyssin',                     slug: 'abyssin',                     animal: 'chat' },
  { name: 'British Shorthair',           slug: 'british-shorthair',           animal: 'chat' },
  { name: 'Scottish Fold',               slug: 'scottish-fold',               animal: 'chat' },
  { name: 'Norvégien des Forêts',        slug: 'norvegien-des-forets',        animal: 'chat' },
  { name: 'Burmese',                     slug: 'burmese',                     animal: 'chat' },
  { name: 'Devon Rex',                   slug: 'devon-rex',                   animal: 'chat' },
  { name: 'Cornish Rex',                 slug: 'cornish-rex',                 animal: 'chat' },
  { name: 'Russe Bleu',                  slug: 'russe-bleu',                  animal: 'chat' },
  { name: 'Angora Turc',                 slug: 'angora-turc',                 animal: 'chat' },
  { name: 'Exotic Shorthair',            slug: 'exotic-shorthair',            animal: 'chat' },
  { name: 'Tonkinois',                   slug: 'tonkinois',                   animal: 'chat' },
  { name: 'Somali',                      slug: 'somali',                      animal: 'chat' },
  { name: 'Selkirk Rex',                 slug: 'selkirk-rex',                 animal: 'chat' },
  { name: 'Bombay',                      slug: 'bombay',                      animal: 'chat' },
  { name: 'Munchkin',                    slug: 'munchkin',                    animal: 'chat' },
  { name: 'Savannah',                    slug: 'savannah',                    animal: 'chat' },
  { name: 'Ocicat',                      slug: 'ocicat',                      animal: 'chat' },
  { name: 'American Curl',               slug: 'american-curl',               animal: 'chat' },
  { name: 'Balinais',                    slug: 'balinais',                    animal: 'chat' },
  { name: 'Turc de Van',                 slug: 'turc-de-van',                 animal: 'chat' },
  { name: 'Pixie-Bob',                   slug: 'pixie-bob',                   animal: 'chat' },
  { name: 'Havana Brown',                slug: 'havana-brown',                animal: 'chat' },

  // ─── Oiseaux (15) ─────────────────────────────────────────────────────────────
  { name: 'Perruche Ondulée',            slug: 'perruche-ondulee',            animal: 'oiseau' },
  { name: 'Calopsitte',                  slug: 'calopsitte',                  animal: 'oiseau' },
  { name: 'Perroquet Gris du Gabon',     slug: 'perroquet-gris-du-gabon',     animal: 'oiseau' },
  { name: 'Amazone à Front Bleu',        slug: 'amazone-a-front-bleu',        animal: 'oiseau' },
  { name: 'Grand Ara Bleu',              slug: 'grand-ara-bleu',              animal: 'oiseau' },
  { name: 'Canari Domestique',           slug: 'canari-domestique',           animal: 'oiseau' },
  { name: 'Diamant Mandarin',            slug: 'diamant-mandarin',            animal: 'oiseau' },
  { name: 'Inséparable Masqué',          slug: 'inseparable-masque',          animal: 'oiseau' },
  { name: 'Conure Soleil',               slug: 'conure-soleil',               animal: 'oiseau' },
  { name: 'Perroquet du Sénégal',        slug: 'perroquet-du-senegal',        animal: 'oiseau' },
  { name: 'Perruche Alexandrine',        slug: 'perruche-alexandrine',        animal: 'oiseau' },
  { name: 'Eclectus',                    slug: 'eclectus',                    animal: 'oiseau' },
  { name: 'Lori Multicolore',            slug: 'lori-multicolore',            animal: 'oiseau' },
  { name: 'Ara Macao',                   slug: 'ara-macao',                   animal: 'oiseau' },

  // ─── Rongeurs (15) ────────────────────────────────────────────────────────────
  { name: 'Hamster Doré',               slug: 'hamster-dore',                animal: 'rongeur' },
  { name: 'Hamster Nain de Campbell',    slug: 'hamster-nain-de-campbell',    animal: 'rongeur' },
  { name: 'Cochon d\'Inde',             slug: 'cochon-d-inde',               animal: 'rongeur' },
  { name: 'Lapin Nain',                  slug: 'lapin-nain',                  animal: 'rongeur' },
  { name: 'Souris Domestique',           slug: 'souris-domestique',           animal: 'rongeur' },
  { name: 'Rat Domestique',              slug: 'rat-domestique',              animal: 'rongeur' },
  { name: 'Gerbille de Mongolie',        slug: 'gerbille-de-mongolie',        animal: 'rongeur' },
  { name: 'Chinchilla',                  slug: 'chinchilla',                  animal: 'rongeur' },
  { name: 'Dégus',                       slug: 'degus',                       animal: 'rongeur' },
  { name: 'Écureuil de Corée',           slug: 'ecureuil-de-coree',           animal: 'rongeur' },
  { name: 'Lapin Rex',                   slug: 'lapin-rex',                   animal: 'rongeur' },
  { name: 'Lapin Bélier',               slug: 'lapin-belier',               animal: 'rongeur' },
  { name: 'Lapin Hollandais',            slug: 'lapin-hollandais',            animal: 'rongeur' },
  { name: 'Furet',                       slug: 'furet',                       animal: 'rongeur' },

  // ─── Reptiles (10) ────────────────────────────────────────────────────────────
  { name: 'Pogona (Dragon Barbu)',        slug: 'pogona',                      animal: 'reptile' },
  { name: 'Gecko Léopard',               slug: 'gecko-leopard',               animal: 'reptile' },
  { name: 'Tortue Hermann',              slug: 'tortue-hermann',              animal: 'reptile' },
  { name: 'Tortue de Floride',           slug: 'tortue-de-floride',           animal: 'reptile' },
  { name: 'Boa Constricteur',            slug: 'boa-constricteur',            animal: 'reptile' },
  { name: 'Python Royal',                slug: 'python-royal',                animal: 'reptile' },
  { name: 'Caméléon du Yémen',           slug: 'cameleon-du-yemen',           animal: 'reptile' },
  { name: 'Iguane Vert',                 slug: 'iguane-vert',                 animal: 'reptile' },
  { name: 'Serpent des Blés',            slug: 'serpent-des-bles',            animal: 'reptile' },
  { name: 'Gecko Crêté',                 slug: 'gecko-crete',                 animal: 'reptile' },

  // ─── Semaine 1 ────────────────────────────────────────────────────────────────
  { name: 'Beauceron',                   slug: 'beauceron',                   animal: 'chien'   },
  { name: 'Briard',                      slug: 'briard',                      animal: 'chien'   },
  { name: 'Himalayan',                   slug: 'himalayan',                   animal: 'chat'    },
  { name: 'Manx',                        slug: 'manx',                        animal: 'chat'    },
  { name: 'Perruche de Bourke',          slug: 'perruche-de-bourke',          animal: 'oiseau'  },
  { name: 'Perruche Turquoisine',        slug: 'perruche-turquoisine',        animal: 'oiseau'  },
  { name: 'Hamster de Roborovski',       slug: 'hamster-de-roborovski',       animal: 'rongeur' },
  { name: 'Hamster Russe',               slug: 'hamster-russe',               animal: 'rongeur' },
  { name: 'Scinque à Langue Bleue',      slug: 'scinque-a-langue-bleue',      animal: 'reptile' },
  { name: 'Varan du Nil',                slug: 'varan-du-nil',                animal: 'reptile' },

  // ─── Semaine 2 ────────────────────────────────────────────────────────────────
  { name: 'Bobtail',                     slug: 'bobtail',                     animal: 'chien'   },
  { name: 'Collie à Poil Long',          slug: 'collie-a-poil-long',          animal: 'chien'   },
  { name: 'Japanese Bobtail',            slug: 'japanese-bobtail',            animal: 'chat'    },
  { name: 'Singapura',                   slug: 'singapura',                   animal: 'chat'    },
  { name: 'Rosella Commun',              slug: 'rosella-commun',              animal: 'oiseau'  },
  { name: 'Rosella de Stanley',          slug: 'rosella-de-stanley',          animal: 'oiseau'  },
  { name: 'Lapin Angora',                slug: 'lapin-angora',                animal: 'rongeur' },
  { name: 'Lapin Géant des Flandres',    slug: 'lapin-geant-des-flandres',    animal: 'rongeur' },
  { name: 'Tortue Africaine à Éperon',   slug: 'tortue-africaine-a-eperon',   animal: 'reptile' },
  { name: 'Gecko à Queue de Navet',      slug: 'gecko-a-queue-de-navet',      animal: 'reptile' },

  // ─── Semaine 3 ────────────────────────────────────────────────────────────────
  { name: 'Welsh Corgi Pembroke',        slug: 'welsh-corgi-pembroke',        animal: 'chien'   },
  { name: 'Australian Cattle Dog',       slug: 'australian-cattle-dog',       animal: 'chien'   },
  { name: 'Korat',                       slug: 'korat',                       animal: 'chat'    },
  { name: 'LaPerm',                      slug: 'laperm',                      animal: 'chat'    },
  { name: 'Conure à Front Rouge',        slug: 'conure-a-front-rouge',        animal: 'oiseau'  },
  { name: 'Cacatoès Molucain',           slug: 'cacatoes-molucain',           animal: 'oiseau'  },
  { name: 'Lapin Californien',           slug: 'lapin-californien',           animal: 'rongeur' },
  { name: 'Hérisson Africain',           slug: 'herisson-africain',           animal: 'rongeur' },
  { name: 'Anole Vert',                  slug: 'anole-vert',                  animal: 'reptile' },
  { name: 'Couleuvre Royale',            slug: 'couleuvre-royale',            animal: 'reptile' },

  // ─── Semaine 4 ────────────────────────────────────────────────────────────────
  { name: 'Basset Hound',                slug: 'basset-hound',                animal: 'chien'   },
  { name: 'Dogue de Bordeaux',           slug: 'dogue-de-bordeaux',           animal: 'chien'   },
  { name: 'Nebelung',                    slug: 'nebelung',                    animal: 'chat'    },
  { name: 'Peterbald',                   slug: 'peterbald',                   animal: 'chat'    },
  { name: 'Cacatoès Goffin',             slug: 'cacatoes-goffin',             animal: 'oiseau'  },
  { name: 'Cacatoès à Crête Jaune',      slug: 'cacatoes-a-crete-jaune',      animal: 'oiseau'  },
  { name: 'Chien de Prairie',            slug: 'chien-de-prairie',            animal: 'rongeur' },
  { name: 'Souris Sauteuse',             slug: 'souris-sauteuse',             animal: 'rongeur' },
  { name: 'Tortue Mauresque',            slug: 'tortue-mauresque',            animal: 'reptile' },

  // ─── Semaine 5 ────────────────────────────────────────────────────────────────
  { name: 'Cane Corso',                  slug: 'cane-corso',                  animal: 'chien'   },
  { name: 'Bouvier Bernois',             slug: 'bouvier-bernois',             animal: 'chien'   },
  { name: 'Chausie',                     slug: 'chausie',                     animal: 'chat'    },
  { name: 'Lykoi',                       slug: 'lykoi',                       animal: 'chat'    },
  { name: 'Ara Militaire',               slug: 'ara-militaire',               animal: 'oiseau'  },
  { name: 'Perruche Splendide',          slug: 'perruche-splendide',          animal: 'oiseau'  },

  // ─── Semaine 6 ────────────────────────────────────────────────────────────────
  { name: 'Bichon Havanais',             slug: 'bichon-havanais',             animal: 'chien'   },
  { name: 'Coton de Tuléar',             slug: 'coton-de-tulear',             animal: 'chien'   },
  { name: 'Cymric',                      slug: 'cymric',                      animal: 'chat'    },
  { name: 'Khao Manee',                  slug: 'khao-manee',                  animal: 'chat'    },

  // ─── Semaine 7 ────────────────────────────────────────────────────────────────
  { name: 'Épagneul Nain Continental',   slug: 'epagneul-nain-continental',   animal: 'chien'   },
  { name: 'Berger Hollandais',           slug: 'berger-hollandais',           animal: 'chien'   },
  { name: 'Donskoy',                     slug: 'donskoy',                     animal: 'chat'    },
  { name: 'Chantilly-Tiffany',           slug: 'chantilly-tiffany',           animal: 'chat'    },

  // ─── Semaine 8 ────────────────────────────────────────────────────────────────
  { name: 'West Highland White Terrier', slug: 'west-highland-white-terrier', animal: 'chien'   },
  { name: 'Scottish Terrier',            slug: 'scottish-terrier',            animal: 'chien'   },
  { name: 'Serengeti',                   slug: 'serengeti',                   animal: 'chat'    },

  // ─── Semaines 9–15 (chiens restants) ──────────────────────────────────────────
  { name: 'Bull Terrier',                slug: 'bull-terrier',                animal: 'chien'   },
  { name: 'Boston Terrier',              slug: 'boston-terrier',              animal: 'chien'   },
  { name: 'Cairn Terrier',               slug: 'cairn-terrier',               animal: 'chien'   },
  { name: 'Airedale Terrier',            slug: 'airedale-terrier',            animal: 'chien'   },
  { name: 'Cocker Américain',            slug: 'cocker-americain',            animal: 'chien'   },
  { name: 'Springer Anglais',            slug: 'springer-anglais',            animal: 'chien'   },
  { name: 'Rhodesian Ridgeback',         slug: 'rhodesian-ridgeback',         animal: 'chien'   },
  { name: 'Malamute d\'Alaska',          slug: 'malamute-d-alaska',           animal: 'chien'   },
  { name: 'Dogo Argentino',              slug: 'dogo-argentino',              animal: 'chien'   },
  { name: 'Bullmastiff',                 slug: 'bullmastiff',                 animal: 'chien'   },
  { name: 'Lévrier Afghan',              slug: 'levrier-afghan',              animal: 'chien'   },
  { name: 'Saluki',                      slug: 'saluki',                      animal: 'chien'   },
  { name: 'Berger Blanc Suisse',         slug: 'berger-blanc-suisse',         animal: 'chien'   },
  { name: 'Eurasier',                    slug: 'eurasier',                    animal: 'chien'   },

  // ─── Rotation biweekly — Cycle 1 : Oiseaux ────────────────────────────────────
  { name: 'Perruche à Collier',          slug: 'perruche-a-collier',          animal: 'oiseau'  },
  { name: 'Caique à Tête Noire',         slug: 'caique-tete-noire',           animal: 'oiseau'  },
  { name: 'Diamant de Gould',            slug: 'diamant-de-gould',            animal: 'oiseau'  },
  { name: 'Moineau du Japon',            slug: 'moineau-du-japon',            animal: 'oiseau'  },
  { name: 'Cacatoès Galah',              slug: 'cacatoes-galah',              animal: 'oiseau'  },
  { name: 'Conure de Patagonie',         slug: 'conure-de-patagonie',         animal: 'oiseau'  },
  { name: 'Perruche Moine',              slug: 'perruche-moine',              animal: 'oiseau'  },
  { name: 'Amazone à Front Jaune',       slug: 'amazone-front-jaune',         animal: 'oiseau'  },
  { name: 'Cacatoès Blanc',              slug: 'cacatoes-blanc',              animal: 'oiseau'  },
  { name: 'Tourterelle Diamant',         slug: 'tourterelle-diamant',         animal: 'oiseau'  },

  // ─── Rotation biweekly — Cycle 2 : Reptiles ───────────────────────────────────
  { name: 'Tortue Russe',                slug: 'tortue-russe',                animal: 'reptile' },
  { name: 'Gecko Tokay',                 slug: 'gecko-tokay',                 animal: 'reptile' },
  { name: 'Caméléon de Jackson',         slug: 'chameleon-de-jackson',        animal: 'reptile' },
  { name: 'Lézard à Collerette',         slug: 'lezard-a-collerette',            animal: 'reptile' },
  { name: 'Varan de Savane',             slug: 'varan-de-savane',             animal: 'reptile' },
  { name: 'Agame Barbu Nain',            slug: 'agame-barbu-nain',            animal: 'reptile' },
  { name: 'Couleuvre à Collier',         slug: 'couleuvre-a-collier',         animal: 'reptile' },

  // ─── Rotation biweekly — Cycle 3 : Rongeurs ───────────────────────────────────
  { name: 'Lapin Hotot',                 slug: 'lapin-hotot',                 animal: 'rongeur' },
  { name: 'Sugar Glider',               slug: 'sugar-glider',                animal: 'rongeur' },
  { name: 'Gerbille à Queue Grasse',     slug: 'gerbille-queue-grasse',       animal: 'rongeur' },
  { name: 'Rat Nu',                      slug: 'rat-nu',                      animal: 'rongeur' },
  { name: 'Lapin Mini Rex',              slug: 'lapin-mini-rex',              animal: 'rongeur' },
  { name: 'Lapin Argenté',               slug: 'lapin-argente',               animal: 'rongeur' },
  { name: 'Cochon d\'Inde Angora',       slug: 'cochon-d-inde-angora',        animal: 'rongeur' },
  { name: 'Hamster de Chine',            slug: 'hamster-de-chine',            animal: 'rongeur' },
  { name: 'Lapin Polish',                slug: 'lapin-polish',                animal: 'rongeur' },

  // ─── Rotation biweekly — Cycle 4 : Chats ──────────────────────────────────────
  { name: 'Sibérien',                    slug: 'siberien',                    animal: 'chat'    },
  { name: 'Snowshoe',                    slug: 'snowshoe',                    animal: 'chat'    },
  { name: 'Wirehair Américain',          slug: 'wirehair-americain',          animal: 'chat'    },
  { name: 'Toyger',                      slug: 'toyger',                      animal: 'chat'    },
  { name: 'Australian Mist',             slug: 'australian-mist',             animal: 'chat'    },
  { name: 'York Chocolat',               slug: 'york-chocolat',               animal: 'chat'    },
  { name: 'Sokoke',                      slug: 'sokoke',                      animal: 'chat'    },
  { name: 'Minuet',                      slug: 'minuet',                      animal: 'chat'    },
  { name: 'Scottish Straight',           slug: 'scottish-straight',           animal: 'chat'    },

  // ─── Rotation biweekly — Cycle 5 : Chiens ─────────────────────────────────────
  { name: 'Berger Picard',               slug: 'berger-picard',               animal: 'chien'   },
  { name: 'Vizsla',                      slug: 'vizsla',                      animal: 'chien'   },
  { name: 'Barbet',                      slug: 'barbet',                      animal: 'chien'   },
  { name: 'Bloodhound',                  slug: 'bloodhound',                  animal: 'chien'   },
  { name: 'Flat-Coated Retriever',       slug: 'flat-coated-retriever',       animal: 'chien'   },
  { name: 'Berger Islandais',            slug: 'berger-islandais',            animal: 'chien'   },
  { name: 'Borzoi',                      slug: 'borzoi',                      animal: 'chien'   },

  // ─── Hebdomadaire, cycles 6-7 : Oiseaux ────────────────────────────────────────
  { name: 'Pionus à Tête Bleue',           slug: 'pionus-a-tete-bleue',               animal: 'oiseau'  },
  { name: 'Conure à Joues Vertes',         slug: 'conure-a-joues-vertes',             animal: 'oiseau'  },
  { name: 'Conure Jandaya',                slug: 'conure-jandaya',                    animal: 'oiseau'  },
  { name: 'Ara Chloroptère',               slug: 'ara-chloroptere',                   animal: 'oiseau'  },
  { name: 'Amazone à Nuque Jaune',         slug: 'amazone-a-nuque-jaune',             animal: 'oiseau'  },
  { name: 'Perruche Catherine',            slug: 'perruche-catherine',                animal: 'oiseau'  },
  { name: 'Inséparable Rosegorge',         slug: 'inseparable-rosegorge',             animal: 'oiseau'  },
  { name: 'Inséparable de Fischer',        slug: 'inseparable-de-fischer',            animal: 'oiseau'  },
  { name: 'Perruche à Croupion Rouge',     slug: 'perruche-a-croupion-rouge',         animal: 'oiseau'  },
  { name: 'Perruche Élégante',             slug: 'perruche-elegante',                 animal: 'oiseau'  },
  { name: 'Bengali Moucheté',              slug: 'bengali-mouchete',                  animal: 'oiseau'  },
  { name: 'Cordon-bleu',                   slug: 'cordon-bleu',                       animal: 'oiseau'  },
  { name: 'Serin du Mozambique',           slug: 'serin-du-mozambique',               animal: 'oiseau'  },
  { name: 'Poule Soie',                    slug: 'poule-soie',                        animal: 'oiseau'  },
  { name: 'Poule Pékin',                   slug: 'poule-pekin',                       animal: 'oiseau'  },
  { name: 'Mainate Religieux',             slug: 'mainate-religieux',                 animal: 'oiseau'  },
  { name: 'Kakariki',                      slug: 'kakariki',                          animal: 'oiseau'  },
  { name: 'Perruche Princesse de Galles',  slug: 'perruche-princesse-de-galles',      animal: 'oiseau'  },
  { name: 'Caïque à Ventre Blanc',         slug: 'caique-a-ventre-blanc',             animal: 'oiseau'  },

  // ─── Hebdomadaire, cycles 6-7 : Reptiles ───────────────────────────────────────
  { name: 'Python Tapis',                  slug: 'python-tapis',                      animal: 'reptile' },
  { name: 'Python Vert',                   slug: 'python-vert',                       animal: 'reptile' },
  { name: 'Boa Arc-en-ciel du Brésil',     slug: 'boa-arc-en-ciel-du-bresil',         animal: 'reptile' },
  { name: 'Boa des Sables',                slug: 'boa-des-sables',                    animal: 'reptile' },
  { name: 'Serpent Taureau',               slug: 'serpent-taureau',                   animal: 'reptile' },
  { name: 'Hétérodon',                     slug: 'heterodon',                         animal: 'reptile' },
  { name: 'Couleuvre Rayée',               slug: 'couleuvre-rayee',                   animal: 'reptile' },
  { name: 'Gecko Diurne de Madagascar',    slug: 'gecko-diurne-de-madagascar',        animal: 'reptile' },
  { name: 'Gecko Géant de Nouvelle-Calédonie', slug: 'gecko-geant-de-nouvelle-caledonie', animal: 'reptile' },
  { name: 'Gecko Gargouille',              slug: 'gecko-gargouille',                  animal: 'reptile' },
  { name: 'Gecko à Queue Grasse Africain', slug: 'gecko-a-queue-grasse-africain',     animal: 'reptile' },
  { name: 'Caméléon Panthère',             slug: 'cameleon-panthere',                 animal: 'reptile' },
  { name: 'Uromastyx',                     slug: 'uromastyx',                         animal: 'reptile' },
  { name: 'Basilic Vert',                  slug: 'basilic-vert',                      animal: 'reptile' },
  { name: 'Dragon d\'Eau Chinois',         slug: 'dragon-d-eau-chinois',              animal: 'reptile' },
  { name: 'Tégu Argentin',                 slug: 'tegu-argentin',                     animal: 'reptile' },
  { name: 'Tortue Charbonnière',           slug: 'tortue-charbonniere',               animal: 'reptile' },
  { name: 'Tortue Léopard',                slug: 'tortue-leopard',                    animal: 'reptile' },
  { name: 'Tortue Boîte',                  slug: 'tortue-boite',                      animal: 'reptile' },
  { name: 'Tortue Musquée',                slug: 'tortue-musquee',                    animal: 'reptile' },

  // ─── Hebdomadaire, cycles 6-7 : Rongeurs et petits mammifères ──────────────────
  { name: 'Lapin Tête de Lion',            slug: 'lapin-tete-de-lion',                animal: 'rongeur' },
  { name: 'Lapin Fauve de Bourgogne',      slug: 'lapin-fauve-de-bourgogne',          animal: 'rongeur' },
  { name: 'Lapin Papillon',                slug: 'lapin-papillon',                    animal: 'rongeur' },
  { name: 'Lapin Néo-Zélandais',           slug: 'lapin-neo-zelandais',               animal: 'rongeur' },
  { name: 'Lapin Teddy',                   slug: 'lapin-teddy',                       animal: 'rongeur' },
  { name: 'Lapin Arlequin',                slug: 'lapin-arlequin',                    animal: 'rongeur' },
  { name: 'Lapin Chamois de Thuringe',     slug: 'lapin-chamois-de-thuringe',         animal: 'rongeur' },
  { name: 'Cochon d\'Inde Abyssin',        slug: 'cochon-d-inde-abyssin',             animal: 'rongeur' },
  { name: 'Cochon d\'Inde Péruvien',       slug: 'cochon-d-inde-peruvien',            animal: 'rongeur' },
  { name: 'Cochon d\'Inde Teddy',          slug: 'cochon-d-inde-teddy',               animal: 'rongeur' },
  { name: 'Cochon d\'Inde Skinny',         slug: 'cochon-d-inde-skinny',              animal: 'rongeur' },
  { name: 'Cochon d\'Inde Rex',            slug: 'cochon-d-inde-rex',                 animal: 'rongeur' },
  { name: 'Cochon d\'Inde Sheltie',        slug: 'cochon-d-inde-sheltie',             animal: 'rongeur' },
  { name: 'Cochon d\'Inde Coronet',        slug: 'cochon-d-inde-coronet',             animal: 'rongeur' },
  { name: 'Cochon d\'Inde Texel',          slug: 'cochon-d-inde-texel',               animal: 'rongeur' },
  { name: 'Souris à Épines',               slug: 'souris-a-epines',                   animal: 'rongeur' },
  { name: 'Rat Dumbo',                     slug: 'rat-dumbo',                         animal: 'rongeur' },

  // ─── Hebdomadaire, cycles 6-7 : Chats ──────────────────────────────────────────
  { name: 'Européen',                      slug: 'europeen',                          animal: 'chat'    },
  { name: 'American Shorthair',            slug: 'american-shorthair',                animal: 'chat'    },
  { name: 'Oriental Shorthair',            slug: 'oriental-shorthair',                animal: 'chat'    },
  { name: 'Oriental Longhair',             slug: 'oriental-longhair',                 animal: 'chat'    },
  { name: 'Mau Égyptien',                  slug: 'mau-egyptien',                      animal: 'chat'    },
  { name: 'Thaï',                          slug: 'thai',                              animal: 'chat'    },
  { name: 'Ragamuffin',                    slug: 'ragamuffin',                        animal: 'chat'    },
  { name: 'Burmilla',                      slug: 'burmilla',                          animal: 'chat'    },
  { name: 'Highland Fold',                 slug: 'highland-fold',                     animal: 'chat'    },
  { name: 'British Longhair',              slug: 'british-longhair',                  animal: 'chat'    },
  { name: 'Bobtail Américain',             slug: 'bobtail-americain',                 animal: 'chat'    },
  { name: 'Kurilian Bobtail',              slug: 'kurilian-bobtail',                  animal: 'chat'    },
  { name: 'Colorpoint Shorthair',          slug: 'colorpoint-shorthair',              animal: 'chat'    },
  { name: 'Seychellois',                   slug: 'seychellois',                       animal: 'chat'    },
  { name: 'Neva Masquerade',               slug: 'neva-masquerade',                   animal: 'chat'    },
  { name: 'German Rex',                    slug: 'german-rex',                        animal: 'chat'    },
  { name: 'Ural Rex',                      slug: 'ural-rex',                          animal: 'chat'    },
  { name: 'Javanais',                      slug: 'javanais',                          animal: 'chat'    },
  { name: 'Mekong Bobtail',                slug: 'mekong-bobtail',                    animal: 'chat'    },

  // ─── Hebdomadaire, cycles 6-7 : Chiens ─────────────────────────────────────────
  { name: 'Carlin',                        slug: 'carlin',                            animal: 'chien'   },
  { name: 'Fox Terrier',                   slug: 'fox-terrier',                       animal: 'chien'   },
  { name: 'Pinscher Nain',                 slug: 'pinscher-nain',                     animal: 'chien'   },
  { name: 'Schipperke',                    slug: 'schipperke',                        animal: 'chien'   },
  { name: 'Griffon Bruxellois',            slug: 'griffon-bruxellois',                animal: 'chien'   },
  { name: 'Bearded Collie',                slug: 'bearded-collie',                    animal: 'chien'   },
  { name: 'Petit Basset Griffon Vendéen',  slug: 'petit-basset-griffon-vendeen',      animal: 'chien'   },
  { name: 'Kooikerhondje',                 slug: 'kooikerhondje',                     animal: 'chien'   },
  { name: 'Spitz Allemand',                slug: 'spitz-allemand',                    animal: 'chien'   },
  { name: 'Berger des Pyrénées',           slug: 'berger-des-pyrenees',               animal: 'chien'   },
  { name: 'Bichon Bolonais',               slug: 'bichon-bolonais',                   animal: 'chien'   },
  { name: 'Lagotto Romagnolo',             slug: 'lagotto-romagnolo',                 animal: 'chien'   },
  { name: 'Chien d\'Eau Portugais',        slug: 'chien-d-eau-portugais',             animal: 'chien'   },
  { name: 'Schnauzer Géant',               slug: 'schnauzer-geant',                   animal: 'chien'   },
  { name: 'Akita Américain',               slug: 'akita-americain',                   animal: 'chien'   },
  { name: 'Bouvier de l\'Appenzell',       slug: 'bouvier-de-l-appenzell',            animal: 'chien'   },
  { name: 'Grand Bouvier Suisse',          slug: 'grand-bouvier-suisse',              animal: 'chien'   },
  { name: 'Setter Anglais',                slug: 'setter-anglais',                    animal: 'chien'   },
  { name: 'Berger Belge Tervueren',        slug: 'berger-belge-tervueren',            animal: 'chien'   },
  { name: 'Berger Belge Groenendael',      slug: 'berger-belge-groenendael',          animal: 'chien'   },
];
