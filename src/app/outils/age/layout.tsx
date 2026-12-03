import type { Metadata } from 'next';
import { getMetaOverride } from '@/lib/seo-overrides';
import ShareButtons from '@/components/ui/ShareButtons';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const base: Metadata = {
    title: "Calculateur d'âge animal",
    description: "Convertissez l'âge de votre animal en années humaines. Calculateur gratuit pour chiens, chats, oiseaux, rongeurs et reptiles.",
    openGraph: {
      title: "Calculateur d'âge animal | Mes Poilus",
      description: "Convertissez l'âge de votre animal en années humaines. Gratuit pour chiens, chats, oiseaux, rongeurs et reptiles.",
      url: 'https://www.mespoilus.com/outils/age',
      siteName: 'Mes Poilus',
    },
    alternates: { canonical: 'https://www.mespoilus.com/outils/age' },
  };
  const override = await getMetaOverride('/outils/age');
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
        <ShareButtons url="https://www.mespoilus.com/outils/age" title="Calculateur d'âge animal | Mes Poilus" label="Cet outil peut servir à un proche ?" className="justify-center" />
      </div>
      <div className="max-w-6xl mx-auto px-6 pb-16">
        <section className="mt-12 border-t border-gray-100 pt-10 text-center">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Pourquoi convertir l&apos;âge de son animal ?</h2>
          <div className="space-y-3 text-sm text-gray-600 leading-relaxed">
            <p>
              L&apos;espérance de vie varie considérablement selon les espèces et le gabarit. Les chiens de très grande taille vieillissent plus vite et vivent en moyenne moins longtemps que les petits chiens. Un chat peut vivre une quinzaine d&apos;années, et souvent davantage. Un perroquet gris du Gabon peut vivre plusieurs décennies.
            </p>
            <p>
              Avoir une idée de cet équivalent aide à prendre les bonnes décisions. Un chien de 7 ou 8 ans n&apos;est pas &laquo;&nbsp;vieux&nbsp;&raquo; en apparence, mais il entre souvent dans sa période senior : c&apos;est le moment de penser à un bilan vétérinaire annuel, à une alimentation adaptée et à la surveillance de ses articulations.
            </p>
            <p>
              Notre calculateur utilise des repères simplifiés, détaillés plus haut : pour les chiens, la taille est prise en compte ; pour les oiseaux, les rongeurs et les reptiles, il s&apos;agit d&apos;un ordre de grandeur, car la longévité varie énormément d&apos;une espèce à l&apos;autre. Le résultat est indicatif.
            </p>
            <p>
              Parmi les signes courants du vieillissement chez le chien et le chat : museau qui grisonne, activité réduite, sommeil plus long, raideurs au lever. Chez les rongeurs, dont la vie est courte, ces changements arrivent vite. Chez les reptiles, ils sont discrets : un suivi vétérinaire régulier aide à les repérer.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
