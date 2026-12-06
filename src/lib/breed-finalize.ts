import type { AnimalType, BreedContent } from '@/lib/breeds-list';

/**
 * Finalisation des fiches races générées par le cron (format v2, comme la fiche Whippet).
 *
 * - Le bloc "démarches par pays" n'est PAS écrit par l'IA : c'est un texte vérifié (sources en bas),
 *   ajouté tel quel aux chiens et aux chats. Pour les autres animaux rien n'est ajouté tant que ce n'est pas vérifié.
 * - Aucun prix, budget ni éleveur n'est conservé (décision du 06/12/2026).
 * - `fiche_complete` reste false : une fiche générée ne devient indexable Google qu'après relecture humaine
 *   (passer `content.fiche_complete` à true).
 */

export const REGLEMENTATION_CHIEN: NonNullable<BreedContent['reglementation']> = {
  intro: "Les démarches pour adopter un chien dépendent du pays où vous vivez. Voici celles que nous avons vérifiées ; ailleurs, renseignez-vous auprès des autorités de votre pays.",
  pays: [
    {
      nom: 'Belgique',
      // Club générique : la Société Royale Saint-Hubert est le club canin national belge. Un club de race précis
      // (champ `clubs` de la fiche) le remplace quand il a été vérifié.
      club: { nom: 'Société Royale Saint-Hubert (club canin national belge)', url: 'https://www.srsh.be/fr/' },
      points: [
        "Le chien doit être identifié par une puce électronique posée par un vétérinaire, puis enregistré dans la base DogID, avant l'âge de huit semaines.",
        "Lors d'une cession, le changement de propriétaire doit être signalé à DogID dans les huit jours.",
        "Les règles complémentaires varient selon la Région (Wallonie, Bruxelles, Flandre) : consultez le portail du bien-être animal de votre Région.",
      ],
    },
    {
      nom: 'France',
      points: [
        "L'identification par puce électronique est obligatoire pour les chiens à partir de 4 mois, et avant toute cession (don ou vente), quel que soit l'âge du chiot.",
        "Le vétérinaire enregistre le numéro de puce et vos coordonnées dans le fichier I-CAD. Lors d'une cession, le changement de détenteur se déclare en ligne à l'I-CAD.",
        "Proposer à la cession un chiot de 8 semaines ou moins est puni d'une amende.",
      ],
    },
  ],
};

export const SOURCES_CHIEN_LEGAL: NonNullable<BreedContent['sources']> = [
  { label: 'Police fédérale belge : identification et enregistrement', url: 'https://www.police.be/5308/questions/animaux/lidentification-et-lenregistrement-de-mon-chien-ou-de-mon-chat-sont-ils' },
  { label: 'Justice.fr : vendre ou donner un chien', url: 'https://www.justice.fr/fiche/particulier-vendre-donner-chiens-chats' },
  { label: 'I-CAD', url: 'https://www.i-cad.fr' },
];

export const REGLEMENTATION_CHAT: NonNullable<BreedContent['reglementation']> = {
  intro: "Les démarches pour adopter un chat dépendent du pays où vous vivez. Voici celles que nous avons vérifiées ; ailleurs, renseignez-vous auprès des autorités de votre pays.",
  pays: [
    {
      nom: 'Belgique',
      points: [
        "Le chat doit être identifié par une puce électronique posée par un vétérinaire, puis enregistré dans la base CatID, avant l'âge de douze semaines et en tout cas avant d'être vendu ou donné.",
        "Le vétérinaire enregistre le chat et son responsable au plus tard huit jours après l'identification. Un chat identifié à l'étranger doit être enregistré dans les huit jours de son arrivée.",
        "Les règles complémentaires, notamment sur la stérilisation avant une cession, varient selon la Région : consultez les informations de votre Région.",
      ],
    },
    {
      nom: 'France',
      points: [
        "L'identification par puce électronique est obligatoire pour les chats à partir de 7 mois, et avant toute cession (don ou vente), même pour un chaton plus jeune.",
        "Le vétérinaire enregistre le numéro de puce et vos coordonnées dans le fichier I-CAD. Un chat ne peut pas être cédé avant l'âge de 8 semaines.",
        "L'offre de cession d'un chat doit comporter des mentions précises (race ou mention « n'appartient pas à une race », numéro d'identification, âge, lieu de naissance).",
      ],
    },
  ],
};

export const SOURCES_CHAT_LEGAL: NonNullable<BreedContent['sources']> = [
  { label: "CatID : base belge d'identification des chats", url: 'https://catid.be/fr' },
  { label: 'Wallonie.be : identifier ou enregistrer son chien ou son chat', url: 'https://wallonie.be/fr/demarches/identifier-ou-enregistrer-son-chien-ou-son-chat' },
  { label: 'Justice.fr : vendre ou donner un chien ou un chat', url: 'https://www.justice.fr/fiche/particulier-vendre-donner-chiens-chats' },
  { label: 'I-CAD', url: 'https://www.i-cad.fr' },
];

/** Savannah et autres hybrides de chat sauvage : point France verifie dans l'arrete du 8 octobre 2018 (AIDA). */
export const POINT_HYBRIDE_FRANCE = "Selon l'arrêté du 8 octobre 2018, un hybride dont l'ascendance compte, dans les quatre générations précédentes, au moins un spécimen d'une espèce non domestique (comme le serval) est considéré comme non domestique, et c'est le régime de détention du parent non domestique qui s'applique. Les premières générations d'un Savannah peuvent donc être soumises à autorisation : renseignez-vous auprès de la DDPP de votre département avant toute adoption.";
export const POINTS_HYBRIDE_BELGIQUE = [
  "En Wallonie, selon la réponse de la ministre au Parlement de Wallonie (question écrite n° 378, session 2022-2023), les Savannah (comme les Bengal) ne figurent pas sur la liste des mammifères pouvant être détenus (arrêté du Gouvernement wallon du 18 juillet 2018, article 3), car ils ne sont pas considérés comme des chats domestiques : leur détention et leur élevage sont soumis à un agrément.",
  "À Bruxelles, les chats issus d'un croisement avec une espèce féline sauvage (Savannah, Chausie, Safari) demandent un agrément obligatoire, à demander à Bruxelles Environnement avec une annexe propre aux chats hybrides. Le texte consulté ne distingue pas les générations F1 à F4 pour le Savannah : renseignez-vous auprès de votre Région avant toute adoption. Les règles flamandes n'ont pas été vérifiées.",
];
export const SOURCES_HYBRIDE_BELGIQUE = [
  { label: 'Parlement de Wallonie : question écrite n° 378 (2022-2023) sur les chats hybrides', url: 'https://www.parlement-wallonie.be/pwpages?p=interp-questions-voir&type=28&iddoc=118866' },
  { label: 'Bruxelles Environnement : quel animal puis-je détenir (chats hybrides)', url: 'https://environnement.brussels/thematiques/bien-etre-animal/acquisition-dun-animal/quel-animal-puis-je-detenir' },
];
export const SOURCE_HYBRIDE_FRANCE = { label: "AIDA : arrêté du 8 octobre 2018 (détention d'animaux d'espèces non domestiques, règle des hybrides)", url: 'https://aida.ineris.fr/node/28660' };

export const REGLEMENTATION_PERROQUET: NonNullable<BreedContent['reglementation']> = {
  intro: "Presque tous les perroquets (perroquets, perruches, aras, cacatoès) sont protégés par la convention CITES, et les règles dépendent de l'espèce et du pays. Vérifiez d'abord le statut de votre espèce (annexe A ou B du règlement européen) avant toute adoption. Voici ce que nous avons vérifié ; ailleurs, renseignez-vous auprès des autorités de votre pays.",
  pays: [
    {
      nom: 'Belgique',
      points: [
        "Seules quelques espèces très courantes échappent à la CITES : la perruche callopsitte, la perruche ondulée, la perruche à collier et l'inséparable rosegorge. Tous les autres perroquets sont protégés.",
        "Pour un perroquet de l'annexe A, un certificat européen original est nécessaire pour chaque oiseau acheté ou vendu. Il suit l'oiseau à chaque changement de propriétaire, et le numéro de bague doit y figurer.",
        "Pour un perroquet de l'annexe B, une preuve d'origine légale est nécessaire (facture ou déclaration de cession reprenant l'origine et l'identification de l'oiseau).",
        "Pour ces espèces, un registre des entrées et des sorties doit être tenu et conservé au moins 5 ans après la dernière inscription. Un permis d'environnement peut aussi être exigé pour la détention : renseignez-vous auprès de votre commune.",
      ],
    },
    {
      nom: 'France',
      points: [
        "Pour les oiseaux de l'annexe A du règlement CITES, la vente exige un certificat intracommunautaire (CIC) : mettre en vente un tel oiseau sans CIC est un délit.",
        "Ces oiseaux doivent porter une bague fermée sans soudure, posée dans le mois qui suit la naissance, avec une déclaration de marquage (Cerfa n° 12446).",
        "Ils doivent être achetés en animalerie ou auprès d'un établissement d'élevage, qui remet l'original du CIC, la déclaration de marquage, le bon de cession (Cerfa n° 14367) et la facture.",
      ],
    },
  ],
};

export const SOURCES_PERROQUET_LEGAL: NonNullable<BreedContent['sources']> = [
  { label: 'SPF Santé publique (Belgique) : règles CITES pour les perroquets', url: 'https://www.health.belgium.be/fr/themes/animaux-vegetaux/cites-belgique/regles-cites-mises/perroquets' },
  { label: 'Ministère de la Transition écologique (France) : CITES', url: 'https://www.ecologie.gouv.fr/politiques-publiques/commerce-international-especes-sauvages-cites' },
  { label: 'DREAL Auvergne-Rhône-Alpes : plaquette CITES (identification et cession)', url: 'https://www.auvergne-rhone-alpes.developpement-durable.gouv.fr/IMG/pdf/plaquette_cites_eleveurs_d_agrement.pdf' },
  { label: 'Species+ : statut CITES de chaque espèce', url: 'https://speciesplus.net' },
];

export const REGLEMENTATION_OISEAU: NonNullable<BreedContent['reglementation']> = {
  intro: "Les règles pour détenir un oiseau dépendent de l'espèce et du pays. Voici ce que nous avons vérifié ; ailleurs, renseignez-vous auprès des autorités de votre pays.",
  pays: [
    {
      nom: 'Belgique',
      points: [
        "Les oiseaux protégés par la convention CITES (la plupart des perroquets, et d'autres espèces comme le mainate) demandent des documents pour être achetés, vendus ou détenus. Vérifiez le statut de votre espèce sur Species+.",
        "Quelques perroquets très courants ne sont pas protégés : la perruche callopsitte, la perruche ondulée, la perruche à collier et l'inséparable rosegorge.",
        "À Bruxelles, les listes positives d'animaux que l'on peut détenir couvrent les mammifères et les reptiles. Pour les oiseaux, renseignez-vous auprès de votre Région (Wallonie, Bruxelles, Flandre) avant l'adoption.",
      ],
    },
    {
      nom: 'France',
      points: [
        "Les variétés domestiques d'espèces figurant sur la liste de l'arrêté du 11 août 2006 (par exemple les canaris, la perruche ondulée, la calopsitte, les inséparables, le diamant mandarin, le moineau du Japon, les races de poules) ne demandent aucune autorisation administrative au titre de la protection de la nature.",
        "Les oiseaux d'espèces non domestiques relèvent des règles générales de détention de l'arrêté du 8 octobre 2018 : renseignez-vous auprès de la direction départementale de la protection des populations.",
        "Pour les espèces protégées par la CITES, des documents supplémentaires sont exigés (certificat intracommunautaire pour les espèces de l'annexe A).",
      ],
    },
  ],
};

export const SOURCES_OISEAU_LEGAL: NonNullable<BreedContent['sources']> = [
  { label: "AIDA : arrêté du 11 août 2006 fixant la liste des animaux domestiques", url: 'https://aida.ineris.fr/reglementation/arrete-110806-fixant-liste-especes-races-varietes-danimaux-domestiques' },
  { label: "AIDA : arrêté du 8 octobre 2018 sur la détention d'animaux d'espèces non domestiques", url: 'https://aida.ineris.fr/node/28660' },
  { label: 'Bruxelles Environnement : quel animal puis-je détenir', url: 'https://environnement.brussels/citoyen/agir-pour-lenvironnement/veiller-au-bien-etre-animal/quel-animal-pouvez-vous-adopter-ou-detenir' },
  { label: 'SPF Santé publique (Belgique) : règles CITES pour les perroquets', url: 'https://www.health.belgium.be/fr/themes/animaux-vegetaux/cites-belgique/regles-cites-mises/perroquets' },
  { label: 'Species+ : statut CITES de chaque espèce', url: 'https://speciesplus.net' },
];

type ListeWallonie = 'oui' | 'non' | 'envahissante';
type ListeFrance = 'domestique' | 'non' | 'envahissante';

/** Démarches pour un mammifère de compagnie (rongeurs, furet, hérisson, sugar glider) : texte vérifié, adapté à l'espèce. */
export function reglementationMammifere(wallonie: ListeWallonie, france: ListeFrance): NonNullable<BreedContent['reglementation']> {
  const be: string[] = [];
  if (wallonie === 'oui') be.push("En Wallonie, cette espèce figure sur la liste positive des mammifères qui peuvent être détenus (arrêté du Gouvernement wallon du 24 juillet 2018).");
  else if (wallonie === 'non') be.push("En Wallonie, cette espèce ne figure pas sur la liste positive des mammifères qui peuvent être détenus : la détenir demande un agrément du ministre du Bien-être animal.");
  else be.push("Cette espèce est classée parmi les espèces exotiques envahissantes préoccupantes pour l'Union européenne : sa vente et sa détention sont interdites. En Wallonie, seuls les animaux déjà détenus avant l'entrée en vigueur de la règle peuvent être gardés, sous conditions (identification et stérilisation).");
  be.push("À Bruxelles et en Flandre, des listes positives de mammifères existent aussi et peuvent être différentes : consultez-les avant l'adoption.");
  const fr: string[] = [];
  if (france === 'domestique') fr.push("Cette espèce figure sur la liste des animaux domestiques de l'arrêté du 11 août 2006 : sa détention ne demande aucune autorisation administrative au titre de la protection de la nature.");
  else if (france === 'non') fr.push("Cette espèce ne figure pas sur la liste des animaux domestiques de l'arrêté du 11 août 2006 : elle relève des règles générales de détention des espèces non domestiques (arrêté du 8 octobre 2018). Renseignez-vous auprès de la direction départementale de la protection des populations avant l'adoption.");
  else fr.push("Cette espèce est interdite aux particuliers en France métropolitaine (détention, transport, vente, achat), sauf pour les animaux déjà détenus avant l'interdiction et déclarés dans les délais (arrêté du 14 février 2018).");
  return {
    intro: "Les règles pour détenir un mammifère de compagnie dépendent du pays, de la Région et de l'espèce. Voici ce que nous avons vérifié ; ailleurs, renseignez-vous auprès des autorités de votre pays.",
    pays: [{ nom: 'Belgique', points: be }, { nom: 'France', points: fr }],
  };
}

export const SOURCES_MAMMIFERE_LEGAL: NonNullable<BreedContent['sources']> = [
  { label: 'Wallex : arrêté du Gouvernement wallon fixant la liste des mammifères qui peuvent être détenus', url: 'https://wallex.wallonie.be/eli/arrete/2018/07/24/2018204736/2019/01/01' },
  { label: 'Bruxelles Environnement : quel animal puis-je détenir', url: 'https://environnement.brussels/citoyen/agir-pour-lenvironnement/veiller-au-bien-etre-animal/quel-animal-pouvez-vous-adopter-ou-detenir' },
  { label: 'AIDA : arrêté du 11 août 2006 fixant la liste des animaux domestiques', url: 'https://aida.ineris.fr/reglementation/arrete-110806-fixant-liste-especes-races-varietes-danimaux-domestiques' },
  { label: "AIDA : arrêté du 8 octobre 2018 sur la détention d'animaux d'espèces non domestiques", url: 'https://aida.ineris.fr/node/28660' },
];
export const SOURCES_EEE_LEGAL: NonNullable<BreedContent['sources']> = [
  { label: 'AIDA : arrêté du 14 février 2018 sur les espèces animales exotiques envahissantes', url: 'https://aida.ineris.fr/node/33362' },
  { label: 'OFB : le tamia de Sibérie', url: 'https://ofb.gouv.fr/especes/tamia-de-siberie-tamias-sibiricus' },
];

/** Démarches pour un reptile : texte vérifié ; `cas` = 'hermann' (annexe A) ou 'eee' (tortue de Floride, espèce exotique envahissante). */
export function reglementationReptile(cas?: 'hermann' | 'eee'): NonNullable<BreedContent['reglementation']> {
  const be = [
    "En Wallonie, la liste positive des reptiles (arrêté du 10 décembre 2020) a été annulée par le Conseil d'État en 2024 : renseignez-vous auprès du Service public de Wallonie sur les règles actuelles avant l'adoption.",
    "À Bruxelles et en Flandre, des listes positives de reptiles existent : une espèce absente de la liste demande un agrément. Consultez la liste de votre Région avant l'adoption.",
    "Beaucoup de reptiles sont protégés par la convention CITES (de nombreuses tortues terrestres, pythons, boas, varans, caméléons) : des documents sont alors exigés pour acheter, vendre ou détenir l'animal. Vérifiez le statut de votre espèce sur Species+.",
  ];
  const fr = [
    "Les reptiles ne figurent pas sur la liste des animaux domestiques : ce sont des espèces non domestiques, soumises aux règles générales de détention de l'arrêté du 8 octobre 2018.",
    "Selon l'espèce et le nombre d'animaux, trois régimes existent : aucune formalité, une déclaration de détention, ou un certificat de capacité et une autorisation d'ouverture d'établissement. Renseignez-vous auprès de la direction départementale de la protection des populations avant l'adoption.",
  ];
  if (cas === 'hermann') {
    fr.push("La tortue d'Hermann est inscrite à l'annexe A du règlement européen CITES : elle doit être identifiée par micropuce, avec une déclaration de marquage (Cerfa n° 12446), et achetée en animalerie ou auprès d'un établissement d'élevage, qui remet l'original du certificat intracommunautaire, le bon de cession (Cerfa n° 14367) et la facture.");
    fr.push("Une autorisation préfectorale de détention peut être exigée, avec un nombre maximal d'animaux. L'acquisition sans les autorisations requises est un délit.");
    be.push("En Belgique, une espèce de l'annexe A demande aussi un certificat européen pour chaque animal acheté ou vendu.");
  }
  if (cas === 'eee') {
    be.unshift("La tortue de Floride (Trachemys scripta elegans) est classée espèce exotique envahissante préoccupante pour l'Union européenne depuis 2016 : sa vente et sa détention sont interdites, sauf pour les animaux déjà détenus avant l'interdiction.");
    fr.unshift("La tortue de Floride est classée espèce exotique envahissante : sa détention, sa vente et son achat sont interdits aux particuliers en France métropolitaine, sauf pour les animaux déjà détenus avant l'interdiction et déclarés dans les délais (arrêté du 14 février 2018).");
  }
  return {
    intro: "Les règles pour détenir un reptile dépendent du pays, de la Région et de l'espèce, et elles changent souvent. Voici ce que nous avons vérifié ; ailleurs, renseignez-vous auprès des autorités de votre pays.",
    pays: [{ nom: 'Belgique', points: be }, { nom: 'France', points: fr }],
  };
}

export const SOURCES_REPTILE_LEGAL: NonNullable<BreedContent['sources']> = [
  { label: 'Bruxelles Environnement : quel animal puis-je détenir', url: 'https://environnement.brussels/citoyen/agir-pour-lenvironnement/veiller-au-bien-etre-animal/quel-animal-pouvez-vous-adopter-ou-detenir' },
  { label: "UVCW : annulation par le Conseil d'État de l'arrêté wallon sur les reptiles", url: 'https://uvcw.be/environnement/actus/art-5249' },
  { label: 'SPF Santé publique (Belgique) : quels documents CITES ai-je besoin ?', url: 'https://www.health.belgium.be/fr/themes/animaux-vegetaux/cites-belgique/documents-cites/quels-documents-cites-ai-je-besoin' },
  { label: "AIDA : arrêté du 8 octobre 2018 sur la détention d'animaux d'espèces non domestiques", url: 'https://aida.ineris.fr/reglementation/arrete-081018-fixant-regles-generales-detention-danimaux-despeces-non-domestiques' },
  { label: 'Ministère de la Transition écologique : faune sauvage captive', url: 'https://www.ecologie.gouv.fr/politiques-publiques/faune-sauvage-captive' },
  { label: 'Species+ : statut CITES de chaque espèce', url: 'https://speciesplus.net' },
];
export const SOURCES_HERMANN_LEGAL: NonNullable<BreedContent['sources']> = [
  { label: 'DREAL Auvergne-Rhône-Alpes : plaquette CITES (identification et cession)', url: 'https://www.auvergne-rhone-alpes.developpement-durable.gouv.fr/IMG/pdf/plaquette_cites_eleveurs_d_agrement.pdf' },
];

// Une phrase qui parle de prix, de budget ou d'éleveurs est écartée (faits non vérifiables).
export const INTERDIT = /€|\bprix\b|\bcoûte|\bcoute|\bbudget\b|\btarif|éleveur|eleveur|élevage|elevage|pedigree|LOF\b/i;

const asStrings = (v: unknown, max: number): string[] =>
  Array.isArray(v)
    ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 15 && !INTERDIT.test(x))
        .map(x => x.trim()).slice(0, max)
    : [];

const asRange = (v: unknown): string | undefined =>
  typeof v === 'string' && /\d/.test(v) && v.length < 30 && !INTERDIT.test(v) ? v.trim() : undefined;

type Club = { nom: string; url?: string };

/**
 * `opts.trusted` = contenu rédigé et vérifié à la main (scripts/import-fiches.mts) : on garde alors les
 * `sources` propres à la race et les `clubs` par pays ({ Belgique: {nom, url?}, France: {...} }).
 * Pour du contenu généré par l'IA (cron), ils sont ignorés : jamais de source ni de club inventés.
 */
export function finalizeBreedContent(raw: Record<string, unknown>, animal: AnimalType, opts: { trusted?: boolean } = {}): Record<string, unknown> {
  const content: Record<string, unknown> = { ...raw };

  // Champs v2 : on garde uniquement ce qui est propre ; ce qui manque est simplement omis.
  const tc = (raw.taille_cm ?? {}) as Record<string, unknown>;
  // En mode trusted (rédigé à la main), le texte libre est accepté ("un peu moins que le mâle").
  const range = (v: unknown) => opts.trusted ? (typeof v === 'string' && v.length < 40 && !INTERDIT.test(v) ? v.trim() : undefined) : asRange(v);
  const male = range(tc.male), femelle = range(tc.femelle);
  if (male && femelle) content.taille_cm = { male, femelle }; else delete content.taille_cm;
  const tt = opts.trusted && Array.isArray(raw.taille_texte)
    ? (raw.taille_texte as unknown[]).filter((x): x is string => typeof x === 'string' && x.length < 60 && !INTERDIT.test(x))
    : [];
  if (tt.length) content.taille_texte = tt; else delete content.taille_texte;

  for (const [key, max] of [['pour_qui', 4], ['pas_pour_qui', 4], ['sante_points', 4]] as const) {
    const list = asStrings(raw[key], max);
    if (list.length) content[key] = list; else delete content[key];
  }

  // Jamais écrits par l'IA : bloc légal vérifié et sources
  const ownSources = opts.trusted && Array.isArray(raw.sources)
    ? (raw.sources as { label?: unknown; url?: unknown }[]).filter(x => typeof x?.label === 'string' && typeof x?.url === 'string' && /^https:\/\//.test(x.url as string)) as { label: string; url: string }[]
    : [];
  const clubs = (opts.trusted ? raw.clubs : undefined) as Record<string, Club> | undefined;
  delete content.reglementation;
  delete content.sources;
  delete content.belgique;
  delete content.clubs;
  if (animal === 'chien') {
    content.reglementation = {
      ...REGLEMENTATION_CHIEN,
      pays: REGLEMENTATION_CHIEN.pays?.map(p => (clubs?.[p.nom] ? { ...p, club: clubs[p.nom] } : p)),
    };
    content.sources = [...ownSources, ...SOURCES_CHIEN_LEGAL];
  } else if (animal === 'chat') {
    const hybride = raw.hybride_non_domestique === true;
    content.reglementation = {
      ...REGLEMENTATION_CHAT,
      pays: REGLEMENTATION_CHAT.pays?.map(p => {
        const withClub = clubs?.[p.nom] ? { ...p, club: clubs[p.nom] } : p;
        if (!hybride) return withClub;
        if (p.nom === 'France') return { ...withClub, points: [...(withClub.points ?? []), POINT_HYBRIDE_FRANCE] };
        if (p.nom === 'Belgique') return { ...withClub, points: [...(withClub.points ?? []), ...POINTS_HYBRIDE_BELGIQUE] };
        return withClub;
      }),
    };
    content.sources = [...ownSources, ...SOURCES_CHAT_LEGAL, ...(hybride ? [...SOURCES_HYBRIDE_BELGIQUE, SOURCE_HYBRIDE_FRANCE] : [])];
  } else if (animal === 'oiseau' && opts.trusted && raw.cites_perroquet === true) {
    content.reglementation = REGLEMENTATION_PERROQUET;
    content.sources = [...ownSources, ...SOURCES_PERROQUET_LEGAL];
  } else if (animal === 'oiseau' && opts.trusted) {
    content.reglementation = REGLEMENTATION_OISEAU;
    content.sources = [...ownSources, ...SOURCES_OISEAU_LEGAL];
  } else if ((animal === 'rongeur') && opts.trusted && (raw.liste_wallonie || raw.liste_france)) {
    const w = (raw.liste_wallonie ?? 'non') as ListeWallonie, fr = (raw.liste_france ?? 'non') as ListeFrance;
    content.reglementation = reglementationMammifere(w, fr);
    content.sources = [...ownSources, ...SOURCES_MAMMIFERE_LEGAL, ...(w === 'envahissante' || fr === 'envahissante' ? SOURCES_EEE_LEGAL : [])];
  } else if (animal === 'reptile' && opts.trusted) {
    const cas = (raw.reptile_cas ?? undefined) as 'hermann' | 'eee' | undefined;
    content.reglementation = reglementationReptile(cas);
    content.sources = [...ownSources, ...SOURCES_REPTILE_LEGAL, ...(cas === 'hermann' ? SOURCES_HERMANN_LEGAL : []), ...(cas === 'eee' ? SOURCES_EEE_LEGAL : [])];
  } else if (ownSources.length) {
    content.sources = ownSources;
  }
  delete content.reptile_cas;
  delete content.cites_perroquet; delete content.hybride_non_domestique; delete content.liste_wallonie; delete content.liste_france;

  if (content.genre !== 'm' && content.genre !== 'f') delete content.genre;
  content.fiche_complete = false;
  content.mis_a_jour = new Date().toISOString().slice(0, 10);
  return content;
}
