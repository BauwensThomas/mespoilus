import { runAgent, MODELS } from '@/lib/anthropic';

/**
 * Garde-fou vouvoiement (29/11/2026). Le site vouvoie ses lecteurs ; 50 articles tutoyaient
 * (consigne de Marie qui donnait un exemple tutoyé). Détection des pronoms et des impératifs
 * tutoyés les plus courants, puis réécriture phrase par phrase au vouvoiement.
 */
const PRONOUN = /(?<![\p{L}'’])(tu|ton|ta|tes|toi|te|t['’](?=[aeiouyhéèêà]))(?![\p{L}])/iu;
const IMPERATIVE = new RegExp(
  `(^|[.!?;]\\s+|^\\s*(?:[-*]|\\d+\\.)\\s+(?:\\*\\*)?)(privilégie|pense|vérifie|évite|choisis|fais|donne|place|ajoute|n'oublie|sois|installe|prévois|prends|mets|laisse|garde|commence|regarde|consulte|retire|nettoie|utilise|essaie|respecte|surveille|note|investis|opte|attends|mesure|teste|demande|assure-toi|renseigne-toi|n'hésite|découvre|retrouve|partage|raconte|imagine|limite|alterne|remplace|pèse|renouvelle|réduis|lave|ouvre)(?![\\p{L}])`, 'iu');

// "un ton calme", "le ton de la voix" : le nom "ton", pas le possessif (faux signalement du 26/12/2026)
const strip = (s: string) => s.replace(/\[[^\]]*\]\([^)]*\)/g, '').replace(/«[^»]*»|"[^"]*"/g, '')
  .replace(/(?<![\p{L}])(un|le|du|au|ce|cet|même|bon|mauvais|quel|son|leur|votre|notre)\s+ton(?![\p{L}])/giu, '');

/** Lignes tutoyées (hors citations et encadrés "À lire aussi"). */
export function findTutoiement(markdown: string): string[] {
  return markdown.split('\n').filter(l => l.trim() && !/^>/.test(l) && (PRONOUN.test(strip(l)) || IMPERATIVE.test(strip(l))))
    // "s'est tu" (verbe se taire) n'est pas un tutoiement
    .filter(l => !/s['’]est(-il|-elle)? tu\b/i.test(l) || PRONOUN.test(strip(l).replace(/s['’]est(-il|-elle)? tu\b/gi, '')));
}

const links = (s: string) => [...s.matchAll(/\]\(([^)\s]+)\)/g)].map(m => m[1]).join('|');

/** Réécrit les lignes tutoyées au vouvoiement. Renvoie le contenu corrigé et les lignes non corrigées. */
export async function fixTutoiement(content: string): Promise<{ content: string; fixed: number; remaining: string[] } | null> {
  const lines = findTutoiement(content);
  if (!lines.length) return null;
  let rewrites: unknown[] = [];
  try {
    const res = await runAgent(
      'Tu réécris des lignes d\'un article en français. Tu réponds uniquement par un tableau JSON de chaînes.',
      `Réécris chaque ligne ci-dessous au VOUVOIEMENT (vous, votre, vos, impératifs en -ez), sans rien changer d'autre : même sens, même longueur, mêmes liens Markdown à l'identique, même mise en forme (titres #, listes, gras). Aucun emoji, aucun tiret long.
Réponds par un tableau JSON de ${lines.length} chaîne(s), dans le même ordre.

${JSON.stringify(lines)}`,
      MODELS.haiku, 3000,
    );
    const json = res.content.match(/\[[\s\S]*\]/);
    const parsed: unknown = json ? JSON.parse(json[0]) : [];
    if (Array.isArray(parsed) && parsed.length === lines.length) rewrites = parsed;
  } catch (err) {
    console.warn('[vouvoiement] réécriture échouée :', err instanceof Error ? err.message : err);
  }
  let out = content, fixed = 0;
  const remaining: string[] = [];
  lines.forEach((line, i) => {
    const r = rewrites[i];
    const ok = typeof r === 'string' && r.trim().length > 0 && links(r) === links(line) && !/[—–]/.test(r)
      && findTutoiement(r).length === 0 && r.length < line.length * 1.6 + 40;
    if (ok) { out = out.split(line).join(r as string); fixed++; } else remaining.push(line);
  });
  return { content: out, fixed, remaining };
}
