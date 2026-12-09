import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/server';

interface Source { label: string; url: string }

/**
 * « Questions de nos lecteurs » : questions anonymisées et réponses courtes publiées depuis /questions-admin.
 * Invisible tant qu'aucune question n'est publiée pour la fiche ; les nouvelles s'ajoutent en dessous (09/12/2026).
 */
export default async function BreedReaderQuestions({ animal, slug }: { animal: string; slug: string }) {
  let rows: { id: string; question_publique: string | null; reponse_site: string | null; sources: Source[] | null; publiee_le: string | null; article_slug: string | null }[] = [];
  const articles: Record<string, string> = {};
  try {
    const { data } = await createAdminClient()
      .from('breed_questions')
      .select('id, question_publique, reponse_site, sources, publiee_le, article_slug')
      .eq('animal', animal).eq('publiee', true)
      .or(`breed_slug.eq.${slug},portee.eq.espece`)
      .order('publiee_le', { ascending: true });
    rows = (data ?? []).filter(r => r.question_publique && r.reponse_site);
    const slugs = [...new Set(rows.map(r => r.article_slug).filter(Boolean))] as string[];
    if (slugs.length > 0) {
      const { data: arts } = await createAdminClient().from('articles').select('slug, title').in('slug', slugs).eq('status', 'published');
      for (const a of arts ?? []) articles[a.slug] = a.title;
    }
  } catch { /* le bloc est simplement omis */ }
  if (rows.length === 0) return null;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5 mb-6 fade-up">
      <h2 className="font-semibold text-gray-900">Questions de nos lecteurs</h2>
      {rows.map(r => (
        <details key={r.id} className="group border-t border-gray-100 pt-4 first:border-t-0 first:pt-0">
          <summary className="flex items-start justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h3 className="text-sm font-semibold text-gray-900">{r.question_publique}</h3>
            <span aria-hidden="true" className="text-orange-600 text-lg leading-none transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="mt-2">
          <p className="text-sm text-gray-700 leading-relaxed mt-1 whitespace-pre-line">{r.reponse_site}</p>
          {r.article_slug && articles[r.article_slug] && <p className="text-sm text-gray-700 mt-2">Pour aller plus loin : <Link href={`/blog/${r.article_slug}`} className="underline text-orange-700 hover:text-orange-600">{articles[r.article_slug]}</Link></p>}
          {r.publiee_le && <p className="text-xs text-gray-600 mt-2">Question publiée le {new Date(r.publiee_le).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
          {r.sources && r.sources.length > 0 && (
            <p className="text-xs text-gray-700 mt-1">Sources : {r.sources.map((s, i) => (
              <span key={s.url}>{i > 0 && ', '}<a href={s.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-orange-600">{s.label}</a></span>
            ))}</p>
          )}
          </div>
        </details>
      ))}
    </div>
  );
}
