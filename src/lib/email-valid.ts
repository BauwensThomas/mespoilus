/**
 * Adresse email acceptable pour un formulaire public. Refuse les domaines réservés aux exemples et tests
 * (RFC 2606 / 6761), qui ne reçoivent jamais d'email : un abonné "@example.com" faisait échouer la
 * newsletter du 01/01/2027.
 */
const RESERVED = /@(?:[^@]+\.)?(?:example\.(?:com|net|org)|example|test|invalid|localhost|local)$/i;

export function isValidEmail(email: string): boolean {
  const e = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !RESERVED.test(e);
}
