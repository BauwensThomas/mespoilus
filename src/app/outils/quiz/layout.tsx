import type { Metadata } from 'next';
import { getMetaOverride } from '@/lib/seo-overrides';
import ShareButtons from '@/components/ui/ShareButtons';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const base: Metadata = {
    title: "Quiz : quel animal me correspond ?",
    description: "Répondez à notre quiz pour découvrir quel animal de compagnie correspond le mieux à votre mode de vie : chien, chat, lapin, oiseau ou rongeur.",
    openGraph: {
      title: "Quiz : quel animal me correspond ? | Mes Poilus",
      description: "Découvrez quel animal correspond à votre mode de vie en quelques questions.",
      url: 'https://www.mespoilus.com/outils/quiz',
      siteName: 'Mes Poilus',
    },
    alternates: { canonical: 'https://www.mespoilus.com/outils/quiz' },
  };
  const override = await getMetaOverride('/outils/quiz');
  return {
    ...base,
    ...(override?.title ? { title: override.title } : {}),
    ...(override?.description ? { description: override.description } : {}),
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      {/* Partage de l'outil (03/12/2026) */}
      <div className="max-w-6xl mx-auto px-6 mt-10 flex justify-center">
        <ShareButtons url="https://www.mespoilus.com/outils/quiz" title="Quiz : quel animal me correspond ? | Mes Poilus" label="Cet outil peut servir à un proche ?" className="justify-center" />
      </div>
      <div className="max-w-6xl mx-auto px-6 pb-16">
        <section className="mt-12 border-t border-gray-100 pt-10 text-center">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Quel animal me correspond vraiment ?</h2>
          <div className="space-y-3 text-sm text-gray-600 leading-relaxed">
            <p>
              Choisir un animal de compagnie engage pour de nombreuses années : souvent dix à quinze ans pour un chien ou un chat, huit à douze ans pour un lapin nain, et plusieurs décennies pour certains perroquets. Adopter sur un coup de cœur, sans évaluer sa situation réelle, conduit parfois à des abandons.
            </p>
            <p>
              Notre quiz pose six questions : votre logement, votre niveau d&apos;activité, le temps disponible chaque jour, la présence d&apos;enfants, votre budget mensuel et le type de relation que vous recherchez. Il vous oriente vers la famille d&apos;animaux la plus compatible avec votre quotidien : chien, chat, lapin, oiseau ou rongeur.
            </p>
            <p>
              Au sein d&apos;une même espèce, les besoins varient beaucoup. Un appartement sans extérieur convient mal à un chien de berger très énergique, mais peut convenir à une race de compagnie calme, à un chat d&apos;intérieur ou à un couple de cochons d&apos;Inde. Une personne qui voyage souvent doit aussi penser à la garde de son animal avant d&apos;adopter.
            </p>
            <p>
              Ce quiz est un point de départ, pas une décision. Après le quiz, consultez nos fiches races pour comparer le caractère, l&apos;entretien et la santé des races qui vous intéressent.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
