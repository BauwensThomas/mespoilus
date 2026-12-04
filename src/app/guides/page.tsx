import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/server';
import type { Metadata } from 'next';
import { fitTitle } from '@/lib/seo-title';
import GuidesGrid from '@/components/guides/GuidesGrid';
import type { PdfGuide } from '@/lib/guides';
import { getMetaOverride } from '@/lib/seo-overrides';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const base: Metadata = {
    title: fitTitle('Guides PDF gratuits pour animaux - À télécharger maintenant'),
    description:
      'Chien, chat, rongeur, oiseau ou reptile : téléchargez gratuitement nos guides pratiques en PDF. Alimentation, soins, éducation — tout ce qu\'il faut savoir en un fichier.',
    robots: { index: true, follow: true },
    alternates: { canonical: '/guides' },
    openGraph: {
      title: 'Guides PDF gratuits pour animaux - À télécharger maintenant',
      description:
        'Chien, chat, rongeur, oiseau ou reptile : téléchargez gratuitement nos guides pratiques en PDF. Alimentation, soins, éducation.',
      type: 'website',
      url: '/guides',
      siteName: 'Mes Poilus',
      locale: 'fr_FR',
    },
  };
  const override = await getMetaOverride('/guides');
  return {
    ...base,
    ...(override?.title ? { title: fitTitle(override.title) } : {}),
    ...(override?.description ? { description: override.description } : {}),
  };
}

async function getGuides(): Promise<PdfGuide[]> {
  try {
    const supabase = createAdminClient();
    const { data } = await supabase
      .from('pdf_guides')
      .select('id, slug, title, description, category, file_path, pages_count')
      .eq('active', true)
      .order('created_at', { ascending: false });
    return (data as PdfGuide[]) ?? [];
  } catch {
    return [];
  }
}

export default async function GuidesPage() {
  const guides = await getGuides();

  return (
    <div className="min-h-screen px-6 md:px-8 py-10">
      <div className="max-w-6xl mx-auto">
        
        {/* Header avec animations */}
        <div className="mb-10 text-center fade-up">
          <span className="inline-block text-xs text-orange-600 font-semibold uppercase tracking-widest mb-3 bg-orange-50 px-3 py-1 rounded-full border border-orange-200 animate-pulse">
            Ressources gratuites
          </span>
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 tracking-tight mb-3 glow-text">
            Guides &amp; Checklists gratuits
          </h1>
          {/* Explication du fonctionnement (04/12/2026) : l'email sert à recevoir le lien de téléchargement */}
          <p className="text-gray-600 text-base max-w-2xl mx-auto">
            {guides.length} guides pratiques pour chiens, chats, oiseaux, rongeurs et reptiles. Choisissez votre guide,
            indiquez votre adresse email et recevez aussitôt le lien pour télécharger le PDF. C&apos;est gratuit.
          </p>
          <h2 className="sr-only">Tous nos guides par catégorie</h2>
        </div>

        {guides.length === 0 ? (
          <div className="text-center py-20 bg-orange-50 rounded-3xl border border-orange-100 fade-up">
            <p className="text-gray-600 font-medium text-lg">
              Les premiers guides arrivent bientôt !
            </p>
          </div>
        ) : (
          <GuidesGrid guides={guides} />
        )}

        {/* Texte éditorial sous les guides (04/12/2026, même style centré et sans cadre que les autres pages) :
            explique le fonctionnement, la fiabilité et renvoie vers le blog et les races */}
        <section className="max-w-4xl mx-auto mt-12 border-t border-gray-100 pt-10 text-center space-y-5" aria-labelledby="guides-infos">
          <h2 id="guides-infos" className="text-lg font-bold text-gray-900">Bien utiliser nos guides</h2>
          <div className="space-y-2">
            <h3 className="font-semibold text-gray-900">Comment recevoir un guide</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              Cliquez sur « Télécharger gratuitement », indiquez votre adresse email et vous recevez dans la minute un lien
              pour télécharger le PDF. Ce lien reste valable 24 heures. Si vous le souhaitez, vous pouvez aussi cocher la case
              pour recevoir notre newsletter du vendredi ; ce n&apos;est jamais obligatoire pour obtenir un guide.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold text-gray-900">Des repères fiables</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              Nos guides s&apos;appuient sur les recommandations d&apos;organisations vétérinaires reconnues (WSAVA, International Cat Care,
              ESCCAP, RSPCA, PDSA, Merck Veterinary Manual), citées à la fin de chaque guide. Ils donnent des repères généraux
              et ne remplacent pas l&apos;avis de votre vétérinaire, qui connaît votre animal.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold text-gray-900">À imprimer, à garder, à partager</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              Les guides sont conçus pour être lus sur téléphone ou imprimés : checklists d&apos;achat avant une adoption, trousse
              de secours, aliments toxiques à afficher sur le frigo. Ils se partagent facilement avec un proche qui accueille
              un nouvel animal, grâce au bouton de partage de chaque guide.
            </p>
          </div>
          <p className="text-sm text-gray-600 leading-relaxed">
            Pour aller plus loin, retrouvez nos conseils sur le blog pour les{' '}
            <Link href="/blog/chiens" className="text-orange-600 hover:underline">chiens</Link>,{' '}
            <Link href="/blog/chats" className="text-orange-600 hover:underline">chats</Link>,{' '}
            <Link href="/blog/oiseaux" className="text-orange-600 hover:underline">oiseaux</Link>,{' '}
            <Link href="/blog/rongeurs" className="text-orange-600 hover:underline">rongeurs</Link> et{' '}
            <Link href="/blog/reptiles" className="text-orange-600 hover:underline">reptiles</Link>, nos{' '}
            <Link href="/races" className="text-orange-600 hover:underline">fiches races</Link> et nos{' '}
            <Link href="/outils" className="text-orange-600 hover:underline">outils gratuits</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}