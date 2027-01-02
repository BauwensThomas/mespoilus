import { safeJsonLd } from '@/lib/json-ld';
import * as Sentry from '@sentry/nextjs';
import type { Metadata } from 'next';
import './globals.css';
import LayoutShell from '@/components/layout/LayoutShell';
import NoelProvider from '@/components/noel/NoelProvider';
import CookieBanner from '@/components/ui/CookieBanner';
import GoogleAnalytics from '@/components/analytics/GoogleAnalytics';
import AdSense from '@/components/analytics/AdSense';
import PinterestTag from '@/components/analytics/PinterestTag';
import ExternalLinks from '@/components/ExternalLinks';
import AffiliateClickTracker from '@/components/AffiliateClickTracker';
import AnalyticsPublic from '@/components/AnalyticsPublic';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { unstable_cache } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/server';
import { isGrilleVisible, isNoelEnabled } from '@/lib/site-settings';
import { isGiftSeason, isNoelSeason } from '@/lib/noel';

// Badge admin "annonces en attente" : compté une fois par heure (aligné sur l'ISR de l'accueil) au lieu d'à chaque rendu
// de page (03/12/2026 : ~8 000 requêtes HEAD par jour, quota de logs Supabase dépassé).
// La Sidebar admin rafraîchit déjà le compteur côté client (/api/admin/pending-count).
const cachedPendingCount = unstable_cache(async (): Promise<number> => {
  const { count, error } = await createAdminClient()
    .from('adoption_posts')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending');
  if (error) throw error;
  return count ?? 0;
}, ['adoption-pending-count'], { revalidate: 3600 });

async function getPendingCount(): Promise<number> {
  try { return await cachedPendingCount(); } catch { return 0; }
}

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL('https://www.mespoilus.com'),
    title: {
      default: 'Mes Poilus - Conseils & guides animaux de compagnie',
      template: '%s | Mes Poilus',
    },
    description: "Conseils santé, guides pratiques, adoption animaux et boutique pour chiens, chats, oiseaux, rongeurs et reptiles. Communauté francophone.",
    robots: { index: true, follow: true },
    // Flux RSS des articles (lu par Make pour Pinterest, et par les lecteurs RSS)
    alternates: { types: { 'application/rss+xml': [{ url: '/rss.xml', title: 'Mes Poilus : articles' }] } },
    openGraph: {
      siteName: 'Mes Poilus',
      locale: 'fr_FR',
      type: 'website',
    },
    other: {
      'google-adsense-account': 'ca-pub-3549294158319032',
      'google-site-verification': 'RjHr4b1Sf6FfVs0bvOXjkteGNw7xDIHyqxKJZSb0dJ8',
      'msvalidate.01': '83EE57CB502C7BC5F3A83EBA319E856B',
      ...Sentry.getTraceData(),
    },
  };
}


export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [pendingCount, grilleVisible, noelEnabled] = await Promise.all([getPendingCount(), isGrilleVisible(), isNoelEnabled()]);

  return (
    <html lang="fr" suppressHydrationWarning data-scroll-behavior="smooth">
      <head>
        <meta name="p:domain_verify" content="20cb928a2f8bfbb6bd7651b7cafde7de" />
        <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} crossOrigin="anonymous" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Organization',
                '@id': 'https://www.mespoilus.com/#organization',
                name: 'Mes Poilus',
                url: 'https://www.mespoilus.com',
                logo: { '@type': 'ImageObject', url: 'https://www.mespoilus.com/icon.svg' },
                sameAs: ['https://www.instagram.com/mespoilusofficiel', 'https://www.facebook.com/mespoilusofficiel', 'https://www.pinterest.com/mespoilus_officiel/'],
              },
              {
                '@type': 'WebSite',
                '@id': 'https://www.mespoilus.com/#website',
                url: 'https://www.mespoilus.com',
                name: 'Mes Poilus',
                description: 'Conseils santé, guides pratiques, adoption animaux et boutique pour chiens, chats, oiseaux, rongeurs et reptiles.',
                publisher: { '@id': 'https://www.mespoilus.com/#organization' },
                inLanguage: 'fr',
              },
            ],
          })}}
        />
      </head>
      <body className="min-h-screen">
        <NoelProvider enabled={noelEnabled} initial={{ decor: noelEnabled && isNoelSeason(), gifts: noelEnabled && isGiftSeason() }}>
          <LayoutShell pendingCount={pendingCount} grilleVisible={grilleVisible}>{children}</LayoutShell>
        </NoelProvider>
        <CookieBanner />
        <GoogleAnalytics />
        <AdSense />
        <PinterestTag />
        <ExternalLinks />
        <AffiliateClickTracker />
        <AnalyticsPublic />
        <SpeedInsights />
      </body>
    </html>
  );
}
