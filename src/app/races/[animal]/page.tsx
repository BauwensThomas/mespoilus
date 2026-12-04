import Link from 'next/link';
import { notFound } from 'next/navigation';
import { normalizeSearch } from '@/lib/search';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { createAdminClient } from '@/lib/supabase/server';
import { ANIMAL_URL_MAP, ANIMAL_LABEL, ANIMAL_EMOJI, ANIMAL_URL } from '@/lib/breeds-list';
import BreedsList from '@/components/races/BreedsList';
import BreedsSearchBar from '@/components/races/BreedsSearchBar';
import { RACE_HUB_INTROS } from '@/lib/race-hub-intros';

export const revalidate = 3600;

interface Props {
  params: Promise<{ animal: string }>;
  searchParams: Promise<{ q?: string; view?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { animal } = await params;
  const animalType = ANIMAL_URL_MAP[animal];
  if (!animalType) return {};
  return {
    title: `Races de ${ANIMAL_LABEL[animalType].toLowerCase()} - fiches complètes`,
    description: `Toutes nos fiches races ${ANIMAL_LABEL[animalType].toLowerCase()} : caractère, santé, entretien, et les bonnes questions à se poser avant d'adopter.`,
    alternates: { canonical: `https://www.mespoilus.com/races/${animal}` },
  };
}

export default async function AnimalRacesPage({ params, searchParams }: Props) {
  const { animal } = await params;
  const { q: qParam, view } = await searchParams;
  const animalType = ANIMAL_URL_MAP[animal];
  if (!animalType) notFound();

  const q = qParam?.trim() ?? '';
  const supabase = createAdminClient();

  let query = supabase
    .from('breeds')
    .select('name, slug, content, photo_url, photo_focus')
    .eq('animal', animalType)
    .eq('status', 'published')
    .not('content', 'is', null)
    .order('name', { ascending: true });

  if (q) query = query.ilike('name_search', `%${normalizeSearch(q)}%`);

  const [{ data: breeds }, { count: total }] = await Promise.all([
    query,
    supabase
      .from('breeds')
      .select('*', { count: 'exact', head: true })
      .eq('animal', animalType)
      .eq('status', 'published')
      .not('content', 'is', null),
  ]);

  const totalCount = total ?? 0;
  const intro = RACE_HUB_INTROS[animalType];

  return (
    <div className="min-h-screen px-6 md:px-8 py-6 space-y-5">

      {/* Header avec animation */}
      <div className="fade-up">
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight mb-1">
          Races de {ANIMAL_LABEL[animalType].toLowerCase()}
        </h1>
        <p className="text-gray-500 text-sm">Fiches races : caractère, santé, entretien</p>
        <p className="text-gray-700 text-[15px] leading-relaxed mt-3">{intro.lead}</p>
      </div>

      {/* Onglets filtres avec stagger */}
      <div className="flex flex-wrap gap-2 stagger-container">
        <span className="stagger-child px-4 py-1.5 rounded-full text-sm font-medium bg-orange-500 border border-orange-500 text-white">
          Toutes
        </span>
        {[
          { href: `/races/${animal}/appartement`, label: 'Appartement' },
          { href: `/races/${animal}/enfants`,     label: 'Enfants' },
          { href: `/races/${animal}/debutants`,   label: 'Débutants' },
          { href: `/races/${animal}/seniors`,     label: 'Seniors' },
        ].map(({ href, label }) => (
          <Link key={href} href={href}
            className="stagger-child px-4 py-1.5 rounded-full text-sm font-medium border border-gray-200 text-gray-600 hover:border-orange-400 hover:text-orange-600 hover:bg-orange-50 transition-all duration-200">
            {label}
          </Link>
        ))}
      </div>

      {/* Search bar avec animation */}
      <div className="fade-up">
        <Suspense>
          <BreedsSearchBar defaultValue={q} />
        </Suspense>
      </div>

      {/* Banner avec animation */}
      <div className="fade-up reveal-color">
        <div className="h-16 md:h-20 rounded-2xl bg-gradient-to-r from-orange-600 to-gray-900 shadow flex items-center px-6 md:px-8 justify-between">
          <div>
            <p className="text-white/60 text-[10px] uppercase tracking-widest font-semibold">Fiches races</p>
            <p className="text-white font-bold text-lg md:text-xl">{ANIMAL_LABEL[animalType]}</p>
          </div>
          <p className="text-white/60 text-sm">
            {totalCount > 0 ? `${totalCount} race${totalCount > 1 ? 's' : ''}` : 'En cours…'}
          </p>
        </div>
      </div>

      {/* Lien retour avec animation */}
      <Link href="/races" className="inline-block text-sm text-orange-600 hover:underline fade-up">
        &larr; Toutes les catégories
      </Link>

      {/* Contenu principal */}
      {totalCount === 0 ? (
        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-12 text-center fade-up">
          <p className="text-4xl mb-3">{ANIMAL_EMOJI[animalType]}</p>
          <p className="text-gray-600 font-medium">Fiches en cours de génération</p>
          <p className="text-gray-400 text-sm mt-1">Revenez bientôt !</p>
        </div>
      ) : (
        <BreedsList
          breeds={breeds ?? []}
          animalUrl={ANIMAL_URL[animalType]}
          search={q || undefined}
          view={view === 'list' ? 'list' : 'grid'}
        />
      )}

      {/* Guide de choix : contenu éditorial propre à chaque espèce (indexation Google) */}
      {/* Même largeur que la grille des races (demande de Thomas 04/12/2026), en carte comme sur /guides */}
      <section className="mt-6 bg-white border border-gray-200 rounded-2xl p-6 md:p-8 space-y-5" aria-labelledby="guide-choix">
        <h2 id="guide-choix" className="text-xl font-bold text-gray-900">
          {intro.title}
        </h2>
        {intro.sections.map(s => (
          <div key={s.h} className="space-y-2">
            <h3 className="font-semibold text-gray-900">{s.h}</h3>
            {s.p.map((p, i) => <p key={i} className="text-gray-700 text-[15px] leading-relaxed">{p}</p>)}
          </div>
        ))}
        <p className="text-gray-700 text-[15px] leading-relaxed">
          Pour affiner votre choix, filtrez les races adaptées à{' '}
          <Link href={`/races/${animal}/appartement`} className="text-orange-600 hover:underline">la vie en appartement</Link>,{' '}
          <Link href={`/races/${animal}/enfants`} className="text-orange-600 hover:underline">une famille avec enfants</Link>,{' '}
          <Link href={`/races/${animal}/debutants`} className="text-orange-600 hover:underline">un premier animal</Link> ou{' '}
          <Link href={`/races/${animal}/seniors`} className="text-orange-600 hover:underline">des personnes âgées</Link>, et retrouvez{' '}
          <Link href={`/blog/${animal}`} className="text-orange-600 hover:underline">{intro.blogLabel.toLowerCase()}</Link> sur le blog.
        </p>
      </section>

    </div>
  );
}