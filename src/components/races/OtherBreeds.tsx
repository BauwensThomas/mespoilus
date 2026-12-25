import Image from 'next/image';
import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/server';
import { frameStyle } from '@/lib/image-focus';
import { ANIMAL_URL_MAP, type AnimalType } from '@/lib/breeds-list';

const NOMBRE = 4;

/**
 * « D'autres races à découvrir » : maillage entre fiches (16/12/2026).
 * On prend les 4 fiches qui suivent la fiche courante dans l'ordre alphabétique (en boucle) :
 * chaque fiche reçoit ainsi exactement 4 liens, sans en oublier, y compris les prochaines.
 * Les fiches non validées (noindex) sont exclues.
 */
export default async function OtherBreeds({ animal, slug }: { animal: AnimalType; slug: string }) {
  const urlAnimal = Object.keys(ANIMAL_URL_MAP).find(k => ANIMAL_URL_MAP[k] === animal);
  let breeds: { slug: string; name: string; photo_url: string | null; photo_focus: string | null; av: string | null }[] = [];
  try {
    const { data } = await createAdminClient()
      .from('breeds')
      .select('slug, name, photo_url, photo_focus, av:content->>a_valider')
      .eq('animal', animal)
      .order('slug');
    breeds = ((data ?? []) as typeof breeds).filter(b => b.av !== 'true');
  } catch { /* le bloc est simplement omis */ }

  // Position de la fiche courante, même si elle n'est pas encore validée
  const suivantes = [...breeds.filter(b => b.slug > slug), ...breeds.filter(b => b.slug < slug)].slice(0, NOMBRE);
  if (!urlAnimal || suivantes.length === 0) return null;

  return (
    <div className="space-y-3 pb-4 fade-up">
      <h2 className="text-lg font-bold text-gray-900">D&apos;autres races à découvrir</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {suivantes.map(b => (
          <Link key={b.slug} href={`/races/${urlAnimal}/${b.slug}`} className="bg-white border border-gray-200 rounded-xl overflow-hidden hover:shadow-md hover:-translate-y-1 transition-all duration-300">
            <div className="relative aspect-[4/3] overflow-hidden bg-orange-50">
              {b.photo_url && (
                <Image src={b.photo_url} alt={b.name} fill unoptimized className="object-cover" style={frameStyle(b.photo_focus)} sizes="(max-width: 640px) 50vw, 200px" />
              )}
            </div>
            <p className="p-2.5 text-sm font-semibold text-gray-900">{b.name}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
