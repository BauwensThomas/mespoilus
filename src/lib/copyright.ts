/** Années du copyright : "2026" l'année de création, puis "2026 - 2027", "2026 - 2028"... */
const START_YEAR = 2026;

export function copyrightYears(now = new Date()): string {
  const year = now.getFullYear();
  return year > START_YEAR ? `${START_YEAR} - ${year}` : String(START_YEAR);
}
