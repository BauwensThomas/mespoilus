/**
 * Titres de page limités à 70 caractères (Bing signale "Titre trop long" au-delà, Google tronque).
 * Le layout ajoute " | Mes Poilus" (template '%s | Mes Poilus') :
 *  1. titre + suffixe <= 70  -> titre tel quel (le suffixe est ajouté par le template) ;
 *  2. titre seul <= 70       -> titre absolu, sans suffixe ;
 *  3. sinon                  -> titre absolu raccourci au dernier séparateur (" - ", " : ", ", ")
 *                               ou au dernier mot avant 70 caractères.
 * Un " | Mes Poilus" déjà présent en fin de titre est retiré (évite le doublon).
 */
const SUFFIX = ' | Mes Poilus';
const MAX = 70;

function shorten(t: string, max: number): string {
  if (t.length <= max) return t;
  // Coupe au séparateur le plus tardif qui laisse au plus max caractères
  const head = t.slice(0, max + 3);
  let cut = -1;
  for (const sep of [' - ', ' : ', ', ']) {
    const i = head.lastIndexOf(sep);
    if (i <= max && i > cut) cut = i;
  }
  if (cut >= max * 0.5) return t.slice(0, cut).trim();
  const head2 = t.slice(0, max + 1);
  const sp = head2.lastIndexOf(' ');
  return (sp > 0 ? t.slice(0, sp) : t.slice(0, max)).replace(/[\s,;:\-]+$/, '').trim();
}

export function fitTitle(raw: string): string | { absolute: string } {
  const t = raw.replace(/\s*\|\s*Mes Poilus\s*$/i, '').trim();
  if (t.length + SUFFIX.length <= MAX) return t;
  return { absolute: shorten(t, MAX) };
}

