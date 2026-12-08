import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Clé du lien d'aperçu d'un brouillon (/blog/apercu/[slug]?cle=...), dérivée de REVALIDATE_SECRET :
 * rien à stocker, une clé différente par article, impossible à deviner.
 */
export function isValidPreviewKey(slug: string, key: string): boolean {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(`apercu:${slug}`).digest('hex').slice(0, 32));
  const given = Buffer.from(key);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
