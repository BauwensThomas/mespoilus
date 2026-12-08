/**
 * Jours (UTC) sans article automatique ni publication de cet article sur les réseaux, pour laisser la place
 * à une annonce faite à la main (concours, partenariat). Les autres crons tournent normalement.
 */
const JOURS_SANS_PUBLICATION = [
  '2026-12-09', // lancement du concours Mon Animal Fantastique
];

export function publicationEnPause(date = new Date()): boolean {
  return JOURS_SANS_PUBLICATION.includes(date.toISOString().slice(0, 10));
}
