import type { AnimalType } from '@/lib/breeds-list';
import type { WikiPage } from '@/lib/wikipedia';
import { finalizeBreedContent, INTERDIT } from '@/lib/breed-finalize';

/**
 * Fiche générée par le cron (06/12/2026) : mise au même format que les fiches rédigées à la main
 * (taille, démarches par pays, sources dont Wikipédia), puis contrôlée. `fiche_complete` ne passe à true
 * (donc indexable par Google) que si TOUS les contrôles réussissent ; sinon la fiche est enregistrée en
 * `fiche_complete: false` avec la liste des raisons, à valider à la main.
 */

const PERROQUET = /perroquet|perruche|psittac|cacato|conure|\bara\b|\bamazone\b|\blori|inséparable|youyou|kakapo|calopsitte|ondulée/i;
const CHIEN_CATEGORIE = /pit.?bull|american staffordshire|staffordshire|tosa|mastiff|rottweiler|boerboel/i;
const CHAT_HYBRIDE = /savannah|chausie|bengal|serval|caracal|safari|jungle|cheetoh|toyger/i;
const TORTUE = /tortue|testudo|trachemys|floride|emyd|chelon/i;

const plain = (html: unknown) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const num = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => n.replace(',', '.'));

export type AutoResult = { content: Record<string, unknown>; complete: boolean; reasons: string[] };

export function prepareAutoBreed(raw: Record<string, unknown>, animal: AnimalType, name: string, wiki: WikiPage): AutoResult {
  const reasons: string[] = [];
  const intro = wiki.extract.slice(0, 600);
  const input: Record<string, unknown> = {
    ...raw,
    sources: [{ label: wiki.lang === 'fr' ? `Wikipédia : ${wiki.title}` : `Wikipédia (anglais) : ${wiki.title}`, url: wiki.url }],
  };

  // Blocs légaux : uniquement ceux qui ont été vérifiés pour ce cas, sinon la fiche reste à valider.
  if (animal === 'chien' && CHIEN_CATEGORIE.test(`${name} ${wiki.title}`)) reasons.push('chien pouvant relever des catégories 1 ou 2 : règles à vérifier');
  if (animal === 'chat' && CHAT_HYBRIDE.test(`${name} ${wiki.title}`)) reasons.push('chat hybride (sauvage x domestique) : règles à vérifier');
  if (animal === 'oiseau' && PERROQUET.test(`${name} ${wiki.title} ${intro}`)) { input.cites_perroquet = true; reasons.push('perroquet : statut CITES de l’espèce à vérifier'); }
  if (animal === 'rongeur') {
    if (/lapin/i.test(name)) { input.liste_wallonie = 'oui'; input.liste_france = 'domestique'; }
    else reasons.push('rongeur ou petit mammifère : listes wallonne et française à vérifier');
  }
  if (animal === 'reptile' && TORTUE.test(`${name} ${wiki.title}`)) reasons.push('tortue : annexe CITES ou espèce exotique envahissante à vérifier');

  if (wiki.lang === 'en') reasons.push('source Wikipédia en anglais seulement : chercher une source en français ou officielle');

  const content = finalizeBreedContent(input, animal, { trusted: true });

  // Contrôles de qualité
  const text = [content.excerpt, content.description, content.entretien, content.alimentation, content.sante].map(plain).join(' ');
  const str = (k: string) => typeof content[k] === 'string' ? (content[k] as string).trim() : '';
  const arr = (k: string) => Array.isArray(content[k]) ? (content[k] as unknown[]) : [];
  const tc = content.taille_cm as { male?: string; femelle?: string } | undefined;
  if (!(tc?.male && tc?.femelle) && arr('taille_texte').length === 0) reasons.push('taille en cm absente');
  if (!str('poids')) reasons.push('poids absent');
  if (!str('esperance_vie')) reasons.push('espérance de vie absente');
  if (!str('origine')) reasons.push('origine absente');
  if (plain(content.description).length < 500 || (String(content.description).match(/<p>/g) ?? []).length < 3) reasons.push('description trop courte');
  if (plain(content.excerpt).length < 60) reasons.push('résumé trop court');
  if (arr('caractere').length < 4) reasons.push('caractère incomplet');
  for (const k of ['pour_qui', 'pas_pour_qui', 'sante_points']) if (arr(k).length < 2) reasons.push(`${k} incomplet`);
  for (const k of ['entretien', 'alimentation', 'sante']) if (str(k).length < 40) reasons.push(`${k} trop court`);
  if (!content.reglementation) reasons.push('démarches par pays absentes');
  if (content.genre !== 'm' && content.genre !== 'f') reasons.push('genre grammatical absent');
  if (INTERDIT.test(text)) reasons.push('mot interdit (prix, éleveur, pedigree...)');
  if (/\p{Extended_Pictographic}|—|–/u.test(JSON.stringify(content))) reasons.push('emoji ou tiret long');
  // limites Unicode : avec \b, « boîtes » était lu comme « tes »
  if (/(?<!\p{L})(tu|ton|ta|tes|toi)(?!\p{L})/iu.test(text)) reasons.push('tutoiement');
  // La fiche ne doit jamais parler de sa propre source, ni décrire un animal légendaire (dragon d'eau, 14/12/2026)
  if (/texte de référence|texte source|fiche de référence|le texte ne |cette fiche ne |mythologi|créature (légendaire|imaginaire)/i.test(text)) reasons.push('phrase interne ou mauvais sujet (source à vérifier)');
  if (/\b(j'ai|nous avons (testé|essayé)|mon chien|mon chat|notre chien|notre chat)\b/i.test(text)) reasons.push('faux vécu possible');

  // Chaque chiffre de taille, poids et durée de vie doit figurer dans le texte Wikipédia.
  const wikiNums = new Set(num(wiki.extract));
  for (const k of ['poids', 'esperance_vie']) {
    const bad = num(str(k)).filter(n => !wikiNums.has(n));
    if (bad.length) reasons.push(`${k} : ${bad.join(', ')} absent de Wikipédia`);
  }
  const sizeNums = [...num(tc?.male ?? ''), ...num(tc?.femelle ?? ''), ...arr('taille_texte').flatMap(x => num(String(x)))];
  const badSize = sizeNums.filter(n => !wikiNums.has(n));
  if (badSize.length) reasons.push(`taille : ${badSize.join(', ')} absent de Wikipédia`);

  const complete = reasons.length === 0;
  content.fiche_complete = complete;
  // Toute fiche du cron attend la validation humaine avant d'être indexée (décision du 07/12/2026)
  content.a_valider = true;
  content.raisons_validation = reasons;
  content.redaction = 'cron-wikipedia-' + new Date().toISOString().slice(0, 10);
  return { content, complete, reasons };
}
