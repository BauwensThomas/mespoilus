import { withSentryConfig } from '@sentry/nextjs';
const isDevelopment = process.env.NODE_ENV !== 'production';
/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  staticPageGenerationTimeout: 120,
  serverExternalPackages: ['@anthropic-ai/sdk'],
  experimental: { viewTransition: true },
  // Police Nunito des bandeaux texte sur les images Facebook/Instagram (src/lib/social-overlay.tsx, 06/12/2026)
  outputFileTracingIncludes: { '/api/**/*': ['./src/assets/fonts/**'] },
  images: {
    // Optimisation Vercel désactivée → 0 transformation (plan gratuit limité à 5000/mois).
    // Sûr car les images sont déjà compressées en amont : Pexels servi en 'large' (940px),
    // buckets blog-images/hero-photos recompressés (~150 KB). Servies directement depuis
    // Supabase/Pexels → egress faible (petites images) et aucune transformation Vercel.
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'images.pexels.com' },
      { protocol: 'https', hostname: '*.supabase.co' },
      { protocol: 'https', hostname: 'cdn.shopify.com' },
      { protocol: 'https', hostname: 'flagcdn.com' },
    ],
  },
  async redirects() {
    return [
      { source: '/favicon.ico', destination: '/favicon.svg', permanent: true },
      // 404 vues par Google (export GSC du 10/11/2026) : URL inexistantes mais demandées
      // (liens externes ou inventés). Redirigées vers la page la plus proche plutôt que perdues.
      { source: '/accessoires/:animal(chiens|chats|oiseaux|rongeurs|reptiles)/:rest*', destination: '/boutique?category=:animal', permanent: true },
      { source: '/accessoires/:rest*', destination: '/boutique', permanent: true },
      { source: '/blog/bien-etre-oiseau-en-cage', destination: '/blog/oiseaux', permanent: true },
      // Fusion des articles en doublon (29/11/2026) : même question, ils se concurrençaient sur Google.
      // Le contenu utile a été intégré à l'article le plus performant ; les anciens sont en brouillon.
      { source: '/blog/mon-chien-tousse-causes-remedes-veterinaire', destination: '/blog/chien-tousse-truc-coince-gorge-causes', permanent: true },
      { source: '/blog/mon-chien-tousse-essaye-cracher-causes-solutions', destination: '/blog/chien-tousse-truc-coince-gorge-causes', permanent: true },
      { source: '/blog/mon-chien-se-gratte-beaucoup-causes-remedes', destination: '/blog/mon-chien-se-gratte-remedes-naturels-protection-durable', permanent: true },
      { source: '/blog/nourriture-perruche-ondulee-aliments-surs-interdits', destination: '/blog/alimentation-perruche-ondule-guide-complet', permanent: true },
      { source: '/blog/nourriture-perruche-ondul', destination: '/blog/alimentation-perruche-ondule-guide-complet', permanent: true },
      { source: '/blog/meilleure-cage-perruche-onduleee-2026', destination: '/blog/meilleure-cage-perruche-ondulee', permanent: true },
      // Année retirée des adresses des articles (06/12/2026, audit lot B)
      { source: '/blog/meilleure-cage-lapin-nain-2026', destination: '/blog/meilleure-cage-lapin-nain', permanent: true },
      { source: '/blog/meilleur-terrarium-tortue-hermann-2026', destination: '/blog/meilleur-terrarium-tortue-hermann', permanent: true },
      { source: '/blog/meilleur-aliment-chien-2026-croquettes-patees-repas-frais', destination: '/blog/meilleur-aliment-chien-croquettes-patees-repas-frais', permanent: true },
      { source: '/blog/meilleure-cage-calopsitte-2026', destination: '/blog/meilleure-cage-calopsitte', permanent: true },
      { source: '/blog/meilleur-harnais-chien-2026', destination: '/blog/meilleur-harnais-chien', permanent: true },
      { source: '/blog/meilleur-antiparasitaire-chien-2026', destination: '/blog/meilleur-antiparasitaire-chien', permanent: true },
      { source: '/blog/meilleure-litiere-pour-chat-2026', destination: '/blog/meilleure-litiere-pour-chat', permanent: true },
      { source: '/blog/calopsitte-prix-budget-2026', destination: '/blog/calopsitte-prix-budget', permanent: true },
      { source: '/blog/meilleur-lit-pour-chien-2026-guide-taille-morphologie', destination: '/blog/meilleur-lit-pour-chien-guide-taille-morphologie', permanent: true },
      { source: '/blog/meilleur-antiparasitaire-chat-2026', destination: '/blog/meilleur-antiparasitaire-chat', permanent: true },
      { source: '/blog/meilleure-cage-perroquet-gris-gabon-2026', destination: '/blog/meilleure-cage-perroquet-gris-gabon', permanent: true },
      { source: '/blog/meilleure-litiere-hamster-2026', destination: '/blog/meilleure-litiere-hamster', permanent: true },
      { source: '/blog/meilleure-cage-perruche-ondulee-2026', destination: '/blog/meilleure-cage-perruche-ondulee', permanent: true },
      { source: '/blog/meilleur-substrat-gecko-leopard-2026', destination: '/blog/meilleur-substrat-gecko-leopard', permanent: true },
      { source: '/blog/bien-etre-animal-2026-checklist-complete', destination: '/blog/bien-etre-animal-checklist-complete', permanent: true },
      // Fusions d'articles (06/12/2026, audit lot B)
      { source: '/blog/meilleur-terrarium-gecko-leopard-2026', destination: '/blog/terrarium-gecko-leopard-guide-complet', permanent: true },
      { source: '/blog/gecko-leopard-setup-terrarium-temperature-humidite', destination: '/blog/terrarium-gecko-leopard-guide-complet', permanent: true },
      { source: '/blog/chat-siamois-perd-ses-poils-causes-solutions', destination: '/blog/chat-perd-poils-causes-solutions-alimentation', permanent: true },
      // Les 5 articles archivés sont déjà redirigés en 301 par src/middleware.ts (ARTICLE_REDIRECTS)
      { source: '/races/chiens/bulldog-francais', destination: '/races/chiens/bouledogue-francais', permanent: true },
      // Adresses de fiches races corrigées (06/12/2026) : faute de frappe et nom exact de l'espèce
      { source: '/races/rongeurs/lapin-elier', destination: '/races/rongeurs/lapin-belier', permanent: true },
      { source: '/races/reptiles/lezard-a-collier', destination: '/races/reptiles/lezard-a-collerette', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=()' },
          { key: 'Document-Policy', value: 'js-profiling' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              `script-src 'self' ${isDevelopment ? "'unsafe-eval'" : ''} 'unsafe-inline' https://www.googletagmanager.com https://pagead2.googlesyndication.com https://www.google-analytics.com https://googleads.g.doubleclick.net https://fundingchoicesmessages.google.com https://maps.googleapis.com https://maps.gstatic.com https://s.pinimg.com https://ct.pinterest.com https://va.vercel-scripts.com`,
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://maps.googleapis.com",
              "object-src 'none'",
              "base-uri 'self'",
              "frame-ancestors 'self'",
              "img-src 'self' data: https:",
              "connect-src 'self' https://*.supabase.co https://api.anthropic.com https://www.google-analytics.com https://analytics.google.com https://region1.google-analytics.com https://stats.g.doubleclick.net https://pagead2.googlesyndication.com https://api.unsplash.com https://maps.googleapis.com https://*.googleapis.com https://nominatim.openstreetmap.org https://fundingchoicesmessages.google.com https://*.ingest.de.sentry.io https://*.ingest.sentry.io https://csi.gstatic.com https://ct.pinterest.com https://s.pinimg.com https://va.vercel-scripts.com https://vitals.vercel-insights.com",
              "font-src 'self' https://fonts.gstatic.com",
              "frame-src https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://ct.pinterest.com",
              "worker-src blob:",
            ].join('; '),
          },
        ],
      },
    ];
  },
  // Cache disque webpack desactive en dev : evite la corruption recurrente
  // "__webpack_modules__[moduleId] is not a function" (race d'ecriture des
  // .pack.gz sur Windows, frequente lors de sessions avec beaucoup de hot-reload).
  // N'affecte pas le build de production.
  webpack: (config, { dev }) => {
    if (dev) config.cache = false;
    return config;
  },
};

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "mes-poilus",

  project: "javascript-nextjs",

  silent: true,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  sourcemaps: {
    filesToDeleteAfterUpload: ['.next/static/**/*.js.map'],
  },

  // Uncomment to route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  // Activé le 15/11/2026 : les bloqueurs de pub (extensions, protection anti-suivi d'Edge)
  // bloquaient les envois vers *.ingest.de.sentry.io (ERR_BLOCKED_BY_CLIENT), donc les erreurs
  // des visiteurs équipés d'un bloqueur n'arrivaient jamais. /monitoring est exclu du middleware.
  tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
