import { BREEDS_SEED, type AnimalType, type BreedSeed } from '@/lib/breeds-list';

/**
 * Races "demandées" par les annonces d'adoption (06/12/2026) : quand une annonce approuvée indique une race
 * qui n'a pas encore de fiche, le cron du dimanche la génère EN PRIORITÉ, avant la rotation habituelle.
 * Aucune table : on lit simplement adoption_posts. Une fois la fiche créée, la race n'est plus "demandée".
 */

const ANIMALS: AnimalType[] = ['chien', 'chat', 'oiseau', 'rongeur', 'reptile'];
// Réponses qui ne désignent pas une race
const GENERIQUE = /^(croise|croisee|croises|batard|batarde|inconnu|inconnue|race inconnue|non precise|sans race|aucune|autre|n a pas de race|europeen|chat de gouttiere|chat de maison|chien errant|je ne sais pas|je ne connais pas la race)$/;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’-]/g, ' ').replace(/\s+/g, ' ').trim();
export const slugOf = (s: string) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titleCase = (s: string) => s.trim().replace(/\s+/g, ' ').split(' ').map(w => (w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join(' ').replace(/^./, c => c.toUpperCase());

export type AdoptionBreedRow = { animal_type: string | null; breed: string | null };

/** Races à créer en priorité, dans l'ordre d'arrivée des annonces, sans doublon. */
export function pickRequestedBreeds(rows: AdoptionBreedRow[], existingKeys: Set<string>): BreedSeed[] {
  const seedBySlug = new Map(BREEDS_SEED.map(b => [`${b.animal}:${b.slug}`, b]));
  const out: BreedSeed[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const animal = r.animal_type as AnimalType;
    const raw = (r.breed ?? '').trim();
    if (!ANIMALS.includes(animal) || raw.length < 3 || raw.length > 40) continue;
    if (!/^[\p{L}][\p{L}\s'’.-]*$/u.test(raw) || GENERIQUE.test(norm(raw))) continue;
    const slug = slugOf(raw);
    if (!slug) continue;
    const key = `${animal}:${slug}`;
    if (existingKeys.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(seedBySlug.get(key) ?? { name: titleCase(raw), slug, animal });
  }
  return out;
}

export async function loadRequestedBreeds(
  supabase: { from: (t: string) => any },
  existingKeys: Set<string>,
): Promise<BreedSeed[]> {
  try {
    const { data } = await supabase
      .from('adoption_posts')
      .select('animal_type, breed')
      .eq('status', 'approved')
      .is('deleted_at', null)
      .not('breed', 'is', null)
      .order('created_at', { ascending: true });
    return pickRequestedBreeds((data ?? []) as AdoptionBreedRow[], existingKeys);
  } catch {
    return [];
  }
}
