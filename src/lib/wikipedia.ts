import type { AnimalType } from '@/lib/breeds-list';

/**
 * Recherche de la page Wikipédia d'une race, pour le cron des fiches : la page sert de source affichée
 * ET de texte de référence donné à l'IA (elle n'a pas le droit d'inventer des chiffres hors de ce texte).
 * Pages d'homonymie rejetées, et la page doit parler du bon type d'animal.
 */

export type WikiPage = { title: string; url: string; lang: 'fr' | 'en'; extract: string };

const KW: Record<AnimalType, RegExp> = {
  chien: /\bchiens?\b|dog breed|breed of dog|\bdog\b/i,
  chat: /\bchats?\b|cat breed|breed of cat|\bcat\b/i,
  oiseau: /oiseau|perroquet|perruche|psittac|passereau|canari|pigeon|colombid|poule|coq|gallus|gallin|conure|\bara\b|cacato|serin|diamant|tourterelle|\bbird|parrot|parakeet|finch|\bdove|chicken|lorikeet|estrild|inséparable|mainate/i,
  rongeur: /rongeur|cobaye|hamster|gerbille|\brat\b|souris|lapin|chinchilla|furet|octodon|dègue|rodent|guinea pig|mouse|rabbit|ferret|degu|squirrel|écureuil|lagomorph|mustél|hérisson|hedgehog|marsupial|phalanger|cavia/i,
  reptile: /reptile|lézard|serpent|tortue|gecko|iguane|caméléon|python|\bboa\b|agame|varan|scinque|couleuvre|anolis|anole|lizard|snake|turtle|tortoise|chameleon|skink|dragon|pogona|squamate|monitor|tegu|basilic|uromastyx/i,
};

const HOMONYMIE = /homonymie|est employé pour|est nom de|peut désigner|peut faire référence|may refer to/i;

const suffixes = (animal: AnimalType): string[] =>
  animal === 'chien' ? ['(chien)', '(race de chien)']
  : animal === 'chat' ? ['(chat)', '(race de chat)']
  : animal === 'oiseau' ? ['(oiseau)', '(race de poule)']
  : animal === 'reptile' ? ['(reptile)']
  : ['(rongeur)', '(lapin)'];

function candidates(name: string, animal: AnimalType): string[] {
  const sentence = name.charAt(0) + name.slice(1).toLowerCase();
  const base = [...new Set([name, sentence])];
  return [...base.flatMap(n => suffixes(animal).map(s => `${n} ${s}`)), ...base];
}

let lastCall = 0;
let chain: Promise<unknown> = Promise.resolve();
const nk = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Requêtes espacées d'au moins 700 ms (une seule à la fois) : Wikipédia répond 429 sinon. */
function api(lang: 'fr' | 'en', params: string): Promise<any | null> {
  const run = async (): Promise<any | null> => {
    for (let i = 0; i < 4; i++) {
      const wait = lastCall + 700 - Date.now();
      if (wait > 0) await new Promise(res => setTimeout(res, wait));
      lastCall = Date.now();
      const r = await fetch(`https://${lang}.wikipedia.org/w/api.php?format=json&redirects=1&${params}`, {
        headers: { 'User-Agent': 'mespoilus-fiches/1.0 (fiches races)' },
      });
      if (r.status === 429) { await new Promise(res => setTimeout(res, 5000 * (i + 1))); continue; }
      if (!r.ok) return null;
      return r.json();
    }
    return null;
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

/** Texte intégral (tronqué) d'une page déjà identifiée. */
async function fullText(lang: 'fr' | 'en', title: string): Promise<string> {
  const j = await api(lang, `action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(title)}`);
  const p: any = Object.values(j?.query?.pages ?? {})[0];
  return String(p?.extract ?? '').replace(/\n{3,}/g, '\n\n').slice(0, 9000);
}

export async function findWikipediaPage(name: string, animal: AnimalType): Promise<WikiPage | null> {
  for (const lang of ['fr', 'en'] as const) {
    const titles = candidates(name, animal);
    const j = await api(lang, `action=query&prop=extracts%7Cpageprops&exintro=1&explaintext=1&exchars=500&ppprop=disambiguation&titles=${encodeURIComponent(titles.join('|'))}`);
    const pages: any[] = Object.values(j?.query?.pages ?? {});
    const redirects: any[] = j?.query?.redirects ?? [];
    const normalized: any[] = j?.query?.normalized ?? [];
    const norm = (x: string) => x.replace(/_/g, ' ');
    for (const t of titles) {
      const n1 = normalized.find(x => x.from === t)?.to ?? t;
      const red = redirects.find(x => norm(x.from) === norm(n1));
      const target = red ? red.to : n1;
      const p = pages.find(x => x.title === target && x.missing === undefined && !x.pageprops?.disambiguation);
      if (!p) continue;
      const intro = String(p.extract ?? '');
      if (HOMONYMIE.test(intro.slice(0, 160)) || !KW[animal].test(`${p.title} ${intro}`)) continue;
      const extract = await fullText(lang, p.title);
      if (extract.length < 400) continue;
      return { title: p.title, lang, extract, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(p.title).replace(/ /g, '_'))}` };
    }
  }
  // Repli : recherche plein texte (titre trouvé seulement s'il commence comme le nom de la race)
  for (const lang of ['fr', 'en'] as const) {
    const j = await api(lang, `action=query&list=search&srlimit=5&srsearch=${encodeURIComponent(name)}`);
    for (const h of j?.query?.search ?? []) {
      if (!nk(h.title).startsWith(nk(name).slice(0, 6))) continue;
      const m = await api(lang, `action=query&prop=extracts%7Cpageprops&exintro=1&explaintext=1&exchars=500&ppprop=disambiguation&titles=${encodeURIComponent(h.title)}`);
      const p: any = Object.values(m?.query?.pages ?? {})[0];
      if (!p || p.missing !== undefined || p.pageprops?.disambiguation) continue;
      const intro = String(p.extract ?? '');
      if (HOMONYMIE.test(intro.slice(0, 160)) || !KW[animal].test(`${p.title} ${intro}`)) continue;
      const extract = await fullText(lang, p.title);
      if (extract.length < 400) continue;
      return { title: p.title, lang, extract, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(p.title).replace(/ /g, '_'))}` };
    }
  }
  return null;
}
