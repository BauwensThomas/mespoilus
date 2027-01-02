/**
 * JSON-LD sûr à placer dans <script type="application/ld+json">. JSON.stringify n'échappe pas "<" :
 * un texte de visiteur contenant "</script>" (annonce d'adoption) sortirait du bloc. Audit du 01/01/2027.
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
