import type { Metadata } from 'next';
import { getMetaOverride } from '@/lib/seo-overrides';
import ShareButtons from '@/components/ui/ShareButtons';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const base: Metadata = {
    title: "Calculateur de nutrition pour animaux",
    description: "Calculez la ration journalière de votre chien ou de votre chat (calories et grammes) selon son poids, son âge, son activité et sa stérilisation.",
    openGraph: {
      title: "Calculateur de nutrition pour animaux | Mes Poilus",
      description: "Calculez la ration journalière de votre chien ou de votre chat.",
      url: 'https://www.mespoilus.com/outils/nutrition',
      siteName: 'Mes Poilus',
    },
    alternates: { canonical: 'https://www.mespoilus.com/outils/nutrition' },
  };
  const override = await getMetaOverride('/outils/nutrition');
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
        <ShareButtons url="https://www.mespoilus.com/outils/nutrition" title="Calculateur de nutrition pour animaux | Mes Poilus" label="Cet outil peut servir à un proche ?" className="justify-center" />
      </div>
      <div className="max-w-6xl mx-auto px-6 pb-16">
        <section className="mt-12 border-t border-gray-100 pt-10 text-center">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Pourquoi calculer la ration de son animal ?</h2>
          <div className="space-y-3 text-sm text-gray-600 leading-relaxed">
            <p>
              Un animal sous-alimenté perd du poids et de l&apos;énergie. Un animal trop nourri prend du poids, et le surpoids fragilise ses articulations, son cœur et favorise d&apos;autres maladies. Pourtant, beaucoup de propriétaires servent la ration à l&apos;œil, ou suivent les indications du paquet, calculées pour un animal moyen.
            </p>
            <p>
              Les besoins d&apos;un chien ou d&apos;un chat varient selon son poids, son âge, son niveau d&apos;activité et sa stérilisation : un animal stérilisé a généralement besoin de moins de calories, et un jeune en croissance de beaucoup plus qu&apos;un adulte.
            </p>
            <p>
              Notre calculateur, pour les chiens et les chats, prend en compte ces critères pour estimer les calories nécessaires chaque jour, puis les convertit en grammes de croquettes ou de pâtée. C&apos;est une base de travail à ajuster selon la silhouette de votre animal et à affiner avec votre vétérinaire, en particulier s&apos;il suit un régime ou souffre d&apos;une maladie (diabète, maladie rénale, allergie alimentaire).
            </p>
            <p>
              Chez le chat d&apos;intérieur peu actif, le surpoids est un facteur de risque important, notamment pour le diabète. Peser son animal régulièrement et ajuster la ration ne prend que quelques minutes et peut faire une grande différence sur sa santé à long terme.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
