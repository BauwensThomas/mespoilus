import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Lien de modification d'un avis (06/12/2026) : jeton HMAC dérivé de l'id de l'avis.
 * Aucun changement de base de données ; seul Thomas génère le lien (scripts) pour l'envoyer à l'auteur.
 */
function secret(): string {
  const s = process.env.CRON_SECRET;
  if (!s) throw new Error('CRON_SECRET manquant');
  return s;
}

export function reviewEditToken(reviewId: string): string {
  return createHmac('sha256', secret()).update(`review-edit:${reviewId}`).digest('base64url').slice(0, 32);
}

export function isValidReviewEditToken(reviewId: string, token: string): boolean {
  if (!reviewId || !token) return false;
  const expected = Buffer.from(reviewEditToken(reviewId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
