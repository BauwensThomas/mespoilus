// Reconnaissance des liens marchands, partagée par le suivi côté navigateur et l'API (16/12/2026).

const AWIN = /(^|\.)awin1\.com$/;
const CJ = /(^|\.)(jdoqocy\.com|dpbolvw\.net|anrdoezrs\.net|tkqlhce\.com|kqzyfj\.com)$/;
const AMAZON = /(^|\.)(amazon\.[a-z.]{2,6}|amzn\.to)$/;
const SHAREASALE = /(^|\.)shareasale\.com$/;

// Annonceurs Awin sans `ued` dans le lien : nom lisible dans la page Clics marchands
const AWIN_MERCHANTS: Record<string, string> = { '40178': 'figopet.be', '12878': 'zooplus.be', '59149': 'tuftandpaw.com', '30279': 'dogfydiet.com' };

export type AffiliateTarget = { network: string; merchant: string };

function hostOf(raw: string | null): string | null {
  if (!raw) return null;
  try { return new URL(raw).hostname.replace(/^www\./, ''); } catch { return null; }
}

/** `sponsored` = le lien porte rel="sponsored" (partenariat direct, hors plateformes connues). */
export function affiliateTarget(href: string, sponsored = false): AffiliateTarget | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.toLowerCase();

  if (AWIN.test(host)) {
    const mid = u.searchParams.get('awinmid') ?? u.searchParams.get('v') ?? '?';
    return { network: 'Awin', merchant: hostOf(u.searchParams.get('ued')) ?? AWIN_MERCHANTS[mid] ?? `annonceur ${mid}` };
  }
  if (CJ.test(host)) return { network: 'CJ', merchant: hostOf(u.searchParams.get('url')) ?? 'annonceur CJ' };
  if (AMAZON.test(host)) return { network: 'Amazon', merchant: host.replace(/^www\./, '') };
  if (SHAREASALE.test(host)) return { network: 'ShareASale', merchant: 'annonceur ShareASale' };
  if (sponsored) return { network: 'Direct', merchant: host.replace(/^www\./, '') };
  return null;
}
