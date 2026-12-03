/**
 * Tâches automatiques suivies dans l'admin "Santé du site" (03/12/2026).
 * Chaque tâche est reconnue par un motif dans activity_logs.action (même logique que le récap
 * quotidien, /api/cron/daily-recap). maxDays : au-delà, la tâche est signalée "en retard".
 * Horaires en heure de Bruxelles (vercel.json est en UTC).
 */
export type CronJob = {
  label: string;
  /** Motif recherché dans activity_logs.action (sans accents, insensible à la casse) */
  pattern: string;
  /** Motifs supplémentaires qui signalent un échec, même si status n'est pas 'error' */
  errorPatterns?: string[];
  schedule: string;
  maxDays: number;
};

export const CRON_JOBS: CronJob[] = [
  { label: 'Article du jour (Lucas + Marie)', pattern: '[Cron blog]', errorPatterns: ['Cron blog erreur', 'terminé -échec'], schedule: 'Lun, mer, ven 18h, dim 8h30', maxDays: 3 },
  { label: 'Publication réseaux (Emma)', pattern: '[Cron social', errorPatterns: ['abandon'], schedule: 'Lun, mer, ven 20h, dim 10h30', maxDays: 3 },
  { label: 'Newsletter (Sofia)', pattern: 'Cron newsletter', schedule: 'Vendredi 11h', maxDays: 8 },
  { label: 'Relance des annonces d\'adoption', pattern: '[Adoption followup]', schedule: 'Samedi 20h', maxDays: 8 },
  { label: 'Nettoyage des annonces expirées', pattern: '[Adoption cleanup]', schedule: 'Chaque nuit 4h', maxDays: 2 },
  { label: 'Sauvegarde de la base', pattern: 'Cron backup', schedule: 'Dimanche 4h30', maxDays: 8 },
  { label: 'Fiches races', pattern: 'Cron races', schedule: 'Dimanche 8h', maxDays: 8 },
  { label: 'Catalogue boutique', pattern: '[Catalog sync:', schedule: 'Lundi 3h à 5h', maxDays: 8 },
  { label: 'Traduction du catalogue', pattern: '[Catalog translate]', schedule: 'Lundi 6h et 7h', maxDays: 8 },
  { label: 'Classement des produits', pattern: '[Classify products]', schedule: 'Lundi 8h', maxDays: 8 },
  { label: 'Import Search Console', pattern: '[GSC sync]', schedule: 'Jeudi 8h', maxDays: 8 },
  { label: 'Suggestions SEO (Lucas)', pattern: '[SEO suggestions]', schedule: 'Jeudi 8h30', maxDays: 8 },
  { label: 'Récap quotidien par mail', pattern: '[Récap quotidien]', schedule: 'Chaque soir 21h', maxDays: 2 },
  { label: 'Relance du matin', pattern: '[Morning retry]', schedule: 'Chaque nuit 2h30', maxDays: 2 },
  { label: 'Audit sécurité (Nathalie, Maxime)', pattern: 'Cron sécurité', schedule: '1er du mois 9h', maxDays: 32 },
  { label: 'Prénoms du mois', pattern: 'Cron prénoms', schedule: '1er du mois 8h', maxDays: 32 },
];

export const normAction = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Limites du plan gratuit Supabase (décembre 2026) */
export const SUPABASE_FREE_LIMITS = {
  dbBytes: 500 * 1024 * 1024,
  storageBytes: 1024 * 1024 * 1024,
  egressBytes: 5 * 1024 * 1024 * 1024,
  logBytes: 1024 * 1024 * 1024,
};
