/**
 * Organismes vétérinaires de référence cités en fin d'article ("Pour aller plus loin"), 29/11/2026.
 * Pages d'accueil uniquement, vérifiées : un modèle pourrait inventer une page profonde qui n'existe pas.
 * Même liste que scripts/seo-revise-articles.mjs (révision des anciens articles).
 */
export const VET_SOURCES: { url: string; name: string; scope: string }[] = [
  { url: 'https://icatcare.org/', name: 'International Cat Care', scope: 'chats' },
  { url: 'https://www.wsava.org/', name: 'WSAVA', scope: 'association mondiale des vétérinaires pour animaux de compagnie (chiens, chats, nutrition)' },
  { url: 'https://www.esccap.org/', name: 'ESCCAP', scope: 'parasites des chiens et des chats en Europe' },
  { url: 'https://www.msdvetmanual.com/', name: 'Manuel vétérinaire MSD', scope: 'toutes espèces, maladies et soins' },
  { url: 'https://www.rspca.org.uk/', name: 'RSPCA', scope: 'bien-être animal, lapins, rongeurs, oiseaux, reptiles' },
  { url: 'https://www.pdsa.org.uk/', name: 'PDSA', scope: 'santé des animaux de compagnie' },
];

const HOSTS = VET_SOURCES.map(s => new URL(s.url).hostname.replace(/^www\./, ''));

/** Consigne à insérer dans le prompt de rédaction. */
export const VET_SOURCES_PROMPT = `Termine l'article (après "En résumé") par une section "## Pour aller plus loin" qui cite 2 ou 3 organismes de référence pertinents pour le sujet, choisis UNIQUEMENT dans cette liste, avec EXACTEMENT ces liens (pages d'accueil, aucun autre lien vers ces sites) et une phrase sur ce qu'on y trouve, sans prétendre qu'ils affirment une chose précise :
${VET_SOURCES.map(s => `- [${s.name}](${s.url}) : ${s.scope}`).join('\n')}`;

/**
 * Filet de sécurité : un lien vers un de ces organismes qui n'est pas leur page d'accueil
 * (page inventée par le modèle) est ramené à la page d'accueil.
 */
export function normalizeVetSourceLinks(markdown: string): string {
  return markdown.replace(/\]\((https?:\/\/(?:www\.)?([a-z0-9.-]+)[^)\s]*)\)/gi, (m, url: string, host: string) => {
    const i = HOSTS.indexOf(host.toLowerCase());
    if (i < 0) return m;
    return VET_SOURCES[i].url === url ? m : `](${VET_SOURCES[i].url})`;
  });
}
