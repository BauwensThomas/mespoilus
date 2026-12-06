/**
 * Prénom seul, conservé quand une annonce d'adoption est supprimée (06/12/2026) : l'email, le téléphone
 * et le nom de famille sont effacés (RGPD), le prénom permet de relier un avis à une annonce.
 */
export function firstNameOnly(fullName: string | null | undefined): string {
  const first = (fullName ?? '').trim().split(/\s+/)[0] ?? '';
  return first.slice(0, 60) || 'Anonymisé';
}
