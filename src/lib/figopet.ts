/**
 * Figopet BE (Awin 40178, 25/12/2026) : assurance santé chien, chat, lapin, oiseau, Belgique uniquement.
 * Conditions : lien Awin, aucun visuel Figo fait maison, aucun prix cité, pas d'enchère sur "Figo".
 * L'encadré n'apparaît qu'aux visiteurs belges (voir FigopetBox), sur les fiches races de ces animaux
 * et sur les articles santé listés ici.
 */
export const FIGOPET_URL = 'https://www.awin1.com/cread.php?awinmid=40178&awinaffid=2885973';

export type FigopetAnimal = 'chien' | 'chat' | 'lapin' | 'oiseau';

export const FIGOPET_ARTICLES: Record<string, FigopetAnimal> = {
  'mon-chat-tousse-causes-dangers': 'chat',
  'puces-tiques-chat-mai-protection': 'chat',
  'meilleur-antiparasitaire-chat': 'chat',
  'mon-chat-bave-causes-dangers-solutions': 'chat',
  'mon-chat-ne-mange-plus-causes-solutions': 'chat',
  'chat-vomit-bile-causes-solutions': 'chat',
  'chat-perd-poils-causes-solutions-alimentation': 'chat',
  'chat-vomit-croquettes-causes-solutions': 'chat',
  'mon-chat-boit-beaucoup-causes-solutions': 'chat',
  'mon-chien-se-leche-les-pattes-causes-signes-alerte': 'chien',
  'meilleur-antiparasitaire-chien': 'chien',
  'mon-chien-se-frotte-les-fesses-par-terre': 'chien',
  'mon-chien-a-la-diarrhee-causes-solutions': 'chien',
  'mon-chien-a-mange-des-raisins-que-faire': 'chien',
  'mon-chien-se-gratte-remedes-naturels-protection-durable': 'chien',
  'mon-chien-tremble-causes-dangers-que-faire': 'chien',
  'mon-chien-boit-beaucoup-causes-solutions': 'chien',
  'mon-chien-vomit-jaune-causes-dangers-que-faire': 'chien',
  'chien-tousse-truc-coince-gorge-causes': 'chien',
  'aliments-noel-dangereux-chien-reveillon': 'chien',
  'oiseau-gonfle-en-boule-causes-urgences': 'oiseau',
  'oiseau-arrache-plumes-picage-traitement': 'oiseau',
  'perroquet-jaco-arrache-plumes-solutions': 'oiseau',
  'psittacose-oiseau-compagnie-symptomes-traitement': 'oiseau',
  'oiseau-qui-tremble-causes-dangers': 'oiseau',
  'plantes-noel-toxiques-oiseaux-perruche': 'oiseau',
  'lapin-belier-noel-dangers-sapin-reveillon': 'lapin',
};

/** Animal d'une fiche race couvert par Figopet (lapins seulement parmi les rongeurs). */
export function figopetAnimalForBreed(animal: string, slug: string): FigopetAnimal | null {
  if (animal === 'chien' || animal === 'chat' || animal === 'oiseau') return animal;
  if (animal === 'rongeur' && slug.startsWith('lapin')) return 'lapin';
  return null;
}
