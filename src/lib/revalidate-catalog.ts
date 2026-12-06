import { revalidatePath } from 'next/cache';

/**
 * Rafraîchit les pages en cache (ISR, 1 h) qui affichent le catalogue boutique : la boutique, la page de chaque
 * produit, et le bloc produits des fiches races. À appeler après toute écriture sur products_catalog ou
 * product_offers faite dans une route Next.js (règle du 07/12/2026, voir MD/CONTEXT.md).
 *
 * - sans identifiant : modification en masse (cron, import), toute la boutique est rafraîchie ;
 * - avec identifiants : seules la liste et les pages de ces produits le sont.
 * Le bloc produits des fiches races (/races) est toujours rafraîchi : il lit le même catalogue.
 */
export function revalidateCatalogPages(catalogIds: string[] = []): void {
  try {
    if (catalogIds.length === 0) {
      revalidatePath('/boutique', 'layout');
    } else {
      revalidatePath('/boutique');
      for (const id of catalogIds) revalidatePath(`/boutique/${id}`);
    }
    revalidatePath('/races', 'layout');
  } catch (e) {
    // Hors contexte Next (cas improbable) : ne jamais faire échouer l'écriture déjà faite
    console.warn('[revalidate-catalog]', e instanceof Error ? e.message : e);
  }
}
