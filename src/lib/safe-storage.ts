/**
 * Accès protégé au stockage du navigateur (03/12/2026, Sentry JAVASCRIPT-NEXTJS-2A/2F).
 * Certains navigateurs refusent l'accès (navigation privée stricte, cookies bloqués, page ouverte
 * dans une iframe d'une autre application) : localStorage lève alors une SecurityError qui faisait
 * planter le composant. Ici, une lecture impossible renvoie null et une écriture impossible est ignorée.
 */
function store(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function lsGet(key: string): string | null {
  try { return store('local')?.getItem(key) ?? null; } catch { return null; }
}
export function lsSet(key: string, value: string): void {
  try { store('local')?.setItem(key, value); } catch { /* stockage indisponible */ }
}
export function lsRemove(key: string): void {
  try { store('local')?.removeItem(key); } catch { /* stockage indisponible */ }
}
export function ssGet(key: string): string | null {
  try { return store('session')?.getItem(key) ?? null; } catch { return null; }
}
export function ssSet(key: string, value: string): void {
  try { store('session')?.setItem(key, value); } catch { /* stockage indisponible */ }
}
