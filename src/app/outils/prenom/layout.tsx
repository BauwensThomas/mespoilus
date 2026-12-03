import type { Metadata } from 'next';
import { getMetaOverride } from '@/lib/seo-overrides';
import ShareButtons from '@/components/ui/ShareButtons';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const base: Metadata = {
    title: "Générateur de prénoms pour animaux",
    description: "Trouvez le prénom parfait pour votre animal. Plus de deux cents idées de noms pour chiens, chats, lapins, oiseaux et rongeurs.",
    openGraph: {
      title: "Générateur de prénoms pour animaux | Mes Poilus",
      description: "Plus de deux cents idées de noms pour chiens, chats, lapins, oiseaux et rongeurs.",
      url: 'https://www.mespoilus.com/outils/prenom',
      siteName: 'Mes Poilus',
    },
    alternates: { canonical: 'https://www.mespoilus.com/outils/prenom' },
  };
  const override = await getMetaOverride('/outils/prenom');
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
        <ShareButtons url="https://www.mespoilus.com/outils/prenom" title="Générateur de prénoms pour animaux | Mes Poilus" label="Cet outil peut servir à un proche ?" className="justify-center" />
      </div>
      <div className="max-w-6xl mx-auto px-6 pb-16">
        <section className="mt-12 border-t border-gray-100 pt-10 text-center">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Comment choisir le prénom de son animal ?</h2>
          <div className="space-y-3 text-sm text-gray-600 leading-relaxed">
            <p>
              Le prénom d&apos;un animal de compagnie s&apos;utilise des dizaines de fois par jour pendant de nombreuses années. Un bon prénom est court (une ou deux syllabes), facile à prononcer clairement et différent des mots que vous utilisez pour l&apos;éduquer, comme &laquo;&nbsp;assis&nbsp;&raquo; ou &laquo;&nbsp;non&nbsp;&raquo;, ou du prénom d&apos;un autre membre du foyer.
            </p>
            <p>
              Notre générateur propose plus de deux cents idées au total, pour les chiens, les chats, les lapins, les oiseaux et les rongeurs, réparties en quatre styles : mignon, classique, nature et rigolo. Choisissez l&apos;animal et le style, puis relancez autant de fois que vous le souhaitez.
            </p>
            <p>
              Pour un perroquet ou une perruche, un prénom court qu&apos;il pourra peut-être apprendre à répéter est un choix amusant. Pour un lapin ou un rongeur, choisissez un prénom que vous aurez plaisir à prononcer d&apos;une voix douce : c&apos;est surtout le ton qui compte.
            </p>
            <p>
              Une fois votre choix fait, utilisez le prénom dès les premiers jours, de préférence associé à des moments agréables (repas, caresses, jeu). La répétition et la constance aident l&apos;animal à reconnaître son nom.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
