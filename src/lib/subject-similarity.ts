/**
 * Anti-doublon des sujets d'articles (cron blog). Extrait et renforcé le 29/11/2026 après la fusion
 * de 3 groupes de doublons ("chien tousse" x3, "chien se gratte" x2, "alimentation perruche" x2).
 *
 * Règles, dans l'ordre :
 *  1. Même animal (même catégorie) + même symptôme : doublon ("chien tousse" = "chien tousse et crache").
 *  2. Même animal + même thème général (alimentation, poils...) + un autre mot significatif commun,
 *     souvent l'espèce ("nourriture perruche" = "alimentation perruche", mais pas "alimentation canari").
 *  3. Même animal : formulations proches (Jaccard > 0.5 ou 3 mots significatifs communs).
 *  4. Tous animaux : formulations presque identiques seulement (3 mots significatifs communs),
 *     pour ne pas bloquer "pogona ne mange plus" à cause de "chat ne mange plus".
 */
export const GENERIC_WORDS = new Set([
  'chien', 'chiens', 'chiot', 'chiots', 'chat', 'chats', 'chaton', 'chatons', 'lapin', 'lapins',
  'oiseau', 'oiseaux', 'rongeur', 'rongeurs', 'reptile', 'reptiles', 'animal', 'animaux',
  'comment', 'pourquoi', 'quand', 'faire', 'votre', 'pour', 'avec', 'sans', 'tout', 'tous', 'toute',
  'meilleur', 'meilleurs', 'meilleure', 'meilleures', 'guide', 'conseils', 'astuces', 'choisir', 'vraiment',
  'causes', 'cause', 'solutions', 'solution', 'remedes', 'remede', 'dangers', 'danger', 'signes', 'symptomes',
  'traitement', 'traitements', 'complet', 'complete', 'pratique', 'quotidien', 'naturels', 'naturel',
  'plus', 'temps', 'quoi', 'comme', 'avait', 'bien', 'tres', 'trop', 'souvent', 'quel', 'quelle', 'quels',
  'urgence', 'consulter', 'veterinaire', 'maison', 'liste', '2026', '2027',
]);
// Mots de l'alimentation trop génériques pour distinguer deux sujets
const FOOD_WORDS = new Set([
  'fruits', 'fruit', 'legumes', 'legume', 'graines', 'graine', 'granules', 'verdure', 'calcium', 'autorises',
  'interdits', 'surs', 'dangereux', 'toxiques', 'quantite', 'sains', 'equilibree', 'friandises', 'friandise',
]);
// Noms qui désignent plusieurs espèces : ne suffisent pas à dire que deux sujets sont identiques
// ("tortue de Floride" et "tortue terrestre", "perruche ondulée" et "perruche à collier")
const GENUS_WORDS = new Set([
  'tortue', 'tortues', 'perruche', 'perruches', 'perroquet', 'perroquets', 'gecko', 'geckos', 'serpent', 'serpents',
  'hamster', 'hamsters', 'lezard', 'lezards', 'cacatoes', 'conure', 'conures', 'python', 'iguane', 'cameleon',
  'pinson', 'diamant', 'souris', 'gerbille', 'grenouille', 'agame',
]);
// Synonymes ramenés à un même mot ("nourriture perruche" = "alimentation perruche")
const SYNONYMS: Record<string, string> = {
  nourriture: 'alimentation', nourrir: 'alimentation', aliments: 'alimentation', aliment: 'alimentation',
  manger: 'alimentation', repas: 'alimentation', toux: 'tousse', tousser: 'tousse', toussent: 'tousse',
  demangeaisons: 'gratte', gratter: 'gratte', grattent: 'gratte', vomissements: 'vomit', vomir: 'vomit',
  vomi: 'vomit', boire: 'boit', boivent: 'boit', soif: 'boit', tremblements: 'tremble', trembler: 'tremble',
  poils: 'poil', plumes: 'plume', eternuements: 'eternue', eternuer: 'eternue', miaulements: 'miaule',
  miauler: 'miaule', aboiements: 'aboie', aboyer: 'aboie', baver: 'bave',
};
// Symptômes : pour un même animal, un seul en commun suffit (même question posée)
const SYMPTOMS = new Set([
  'tousse', 'gratte', 'vomit', 'diarrhee', 'boit', 'tremble', 'bave', 'eternue', 'miaule', 'aboie', 'crie',
  'constipe', 'constipation', 'halete', 'boite', 'urine', 'mord', 'leche',
]);
// Thèmes généraux : il faut en plus un autre mot significatif commun
const THEMES = new Set(['alimentation', 'mange', 'appetit', 'poil', 'plume', 'mue', 'stress', 'peur', 'puces', 'tiques', 'vers']);

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).map(w => SYNONYMS[w] ?? w)
  .filter(w => w.length > 3 && !GENERIC_WORDS.has(w));

/** Titre existant trop proche du sujet proposé, ou null. `sameAnimal` = titres publiés de la même catégorie. */
export function subjectTooSimilar(candidate: string, titles: string[], sameAnimal: string[] = []): string | null {
  const cand = new Set(norm(candidate));
  if (cand.size === 0) return null;
  const candSymptoms = [...cand].filter(w => SYMPTOMS.has(w));
  const candThemes = [...cand].filter(w => THEMES.has(w));

  for (const t of sameAnimal) {
    const tw = new Set(norm(t));
    if (tw.size === 0) continue;
    // 1. Même symptôme
    if (candSymptoms.some(w => tw.has(w))) return t;
    // 2. Même thème + un autre mot significatif (hors mots alimentaires génériques)
    const shared = [...cand].filter(w => tw.has(w));
    if (candThemes.some(w => tw.has(w)) && shared.some(w => !THEMES.has(w) && !FOOD_WORDS.has(w) && !GENUS_WORDS.has(w))) return t;
    // 3. Formulations proches. Seuils exigeants : un nom d'espèce en deux mots ("perruche ondulée",
    // "tortue de Floride") ne doit pas suffire à faire deux sujets identiques.
    const significant = shared.filter(w => !FOOD_WORDS.has(w) && !GENUS_WORDS.has(w));
    const jaccard = shared.length / (cand.size + tw.size - shared.length);
    if (jaccard > 0.5 || significant.filter(w => w.length >= 5).length >= 3) return t;
  }

  // 4. Tous animaux : quasi identique seulement
  for (const t of titles) {
    const tw = new Set(norm(t));
    const shared = [...cand].filter(w => tw.has(w) && !FOOD_WORDS.has(w) && w.length >= 5);
    if (shared.length >= 3) return t;
  }
  return null;
}
