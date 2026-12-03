import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/server';
import { BarChart3 } from 'lucide-react';

export const revalidate = 0;

/**
 * Statistiques par page (03/12/2026). Sources :
 * - gsc_weekly_stats : clics / impressions / position Google par page et par requête, importés
 *   chaque semaine depuis Search Console (décalage habituel de 2 à 3 jours chez Google) ;
 * - share_clicks : clics sur le menu Partager ;
 * - article_comments : commentaires approuvés.
 * Vercel Analytics (visiteurs par page) n'est pas lisible par API sur le plan Hobby : ces chiffres-là
 * restent dans le tableau de bord Vercel.
 */

type Gsc = { page: string; query: string; page_type: string; clicks: number; impressions: number; position: number; week_start: string };
type PageStat = {
  path: string; type: string; title?: string; clicks: number; impressions: number; posWeighted: number;
  topQuery: { q: string; impressions: number } | null; shares: number; comments: number;
};

const TYPE_LABEL: Record<string, string> = { blog: 'Article', race: 'Fiche race', adoption: 'Annonce', other: 'Autre', autre: 'Autre' };
const SORTS: Record<string, string> = { clics: 'Clics Google', impressions: 'Impressions', partages: 'Partages', commentaires: 'Commentaires' };

async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data } = await build(from, from + 999);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export default async function StatsPagesAdmin({ searchParams }: { searchParams: Promise<{ semaines?: string; type?: string; tri?: string }> }) {
  const sp = await searchParams;
  const weeks = [4, 8, 12, 26].includes(Number(sp.semaines)) ? Number(sp.semaines) : 4;
  const type = ['blog', 'race', 'other'].includes(sp.type ?? '') ? sp.type! : 'all';
  const sort = sp.tri && SORTS[sp.tri] ? sp.tri : 'clics';
  const sinceDate = new Date(Date.now() - weeks * 7 * 24 * 3600e3);
  const since = sinceDate.toISOString().slice(0, 10);

  const supabase = createAdminClient();
  const [gsc, shares, comments, articles] = await Promise.all([
    fetchAll<Gsc>((a, b) => supabase.from('gsc_weekly_stats')
      .select('page, query, page_type, clicks, impressions, position, week_start')
      .gte('week_start', since).range(a, b)),
    supabase.from('share_clicks').select('page_path').gte('created_at', sinceDate.toISOString()).limit(10000),
    supabase.from('article_comments').select('article_slug').eq('status', 'approved').limit(10000),
    supabase.from('articles').select('slug, title, published_at').eq('status', 'published'),
  ]);

  const map = new Map<string, PageStat & { queries: Map<string, number> }>();
  const get = (path: string, t: string) => {
    let s = map.get(path);
    if (!s) { s = { path, type: t, clicks: 0, impressions: 0, posWeighted: 0, topQuery: null, shares: 0, comments: 0, queries: new Map() }; map.set(path, s); }
    return s;
  };

  for (const r of gsc) {
    const s = get(r.page, r.page_type ?? 'other');
    s.clicks += r.clicks ?? 0;
    s.impressions += r.impressions ?? 0;
    s.posWeighted += (r.position ?? 0) * (r.impressions ?? 0);
    if (r.query) s.queries.set(r.query, (s.queries.get(r.query) ?? 0) + (r.impressions ?? 0));
  }
  for (const r of (shares.data ?? []) as { page_path: string }[]) {
    const t = r.page_path.startsWith('/blog/') ? 'blog' : r.page_path.startsWith('/races/') ? 'race' : 'other';
    get(r.page_path, t).shares++;
  }
  for (const r of (comments.data ?? []) as { article_slug: string }[]) get(`/blog/${r.article_slug}`, 'blog').comments++;

  // Tous les articles publiés apparaissent, même sans aucune donnée (pour repérer ceux que Google ignore)
  const titles = new Map<string, string>();
  for (const a of (articles.data ?? []) as { slug: string; title: string }[]) {
    titles.set(`/blog/${a.slug}`, a.title);
    get(`/blog/${a.slug}`, 'blog');
  }

  let rows: PageStat[] = [...map.values()].map(s => {
    let top: PageStat['topQuery'] = null;
    for (const [q, n] of s.queries) if (!top || n > top.impressions) top = { q, impressions: n };
    return { ...s, title: titles.get(s.path), topQuery: top };
  });
  if (type !== 'all') rows = rows.filter(r => (type === 'other' ? !['blog', 'race'].includes(r.type) : r.type === type));
  const key: Record<string, (r: PageStat) => number> = {
    clics: r => r.clicks * 1e6 + r.impressions, impressions: r => r.impressions, partages: r => r.shares, commentaires: r => r.comments,
  };
  rows.sort((a, b) => key[sort](b) - key[sort](a));

  const tot = rows.reduce((t, r) => ({ clicks: t.clicks + r.clicks, impressions: t.impressions + r.impressions, shares: t.shares + r.shares, comments: t.comments + r.comments }), { clicks: 0, impressions: 0, shares: 0, comments: 0 });
  const silentArticles = rows.filter(r => r.type === 'blog' && titles.has(r.path) && r.impressions === 0).length;
  const href = (p: Record<string, string | number>) => {
    const q = new URLSearchParams({ semaines: String(weeks), type, tri: sort, ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])) });
    return `/stats-pages-admin?${q.toString()}`;
  };
  const pill = (active: boolean) => `text-sm px-3 py-1.5 rounded-lg border ${active ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-gray-700 border-gray-300 hover:border-orange-500'}`;

  return (
    <div className="min-h-screen px-8 py-8 space-y-5">
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-orange-500 rounded-xl text-white"><BarChart3 size={20} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Statistiques par page</h1>
          <p className="text-sm text-gray-500">Google (Search Console, importé chaque semaine, 2 à 3 jours de décalage), partages et commentaires. Les visiteurs par page (Vercel Analytics) restent dans le tableau de bord Vercel : ils ne sont pas lisibles par API sur le plan gratuit.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {[4, 8, 12, 26].map(w => <Link key={w} href={href({ semaines: w })} className={pill(w === weeks)}>{w} semaines</Link>)}
        <span className="w-px h-6 bg-gray-200 mx-1" />
        {[['all', 'Tout'], ['blog', 'Articles'], ['race', 'Races'], ['other', 'Autres']].map(([t, l]) => <Link key={t} href={href({ type: t })} className={pill(t === type)}>{l}</Link>)}
        <span className="w-px h-6 bg-gray-200 mx-1" />
        <span className="text-sm text-gray-500">Trier par</span>
        {Object.entries(SORTS).map(([k, l]) => <Link key={k} href={href({ tri: k })} className={pill(k === sort)}>{l}</Link>)}
        <Link href="/partages-admin" className="ml-auto text-sm text-orange-700 hover:underline">Détail des partages &rarr;</Link>
      </div>

      <EngagementByWeek />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[['Clics Google', tot.clicks], ['Impressions Google', tot.impressions], ['Partages', tot.shares], ['Commentaires', tot.comments], ['Articles sans impression', silentArticles]].map(([l, v]) => (
          <div key={l as string} className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500">{l}</p>
            <p className="text-2xl font-bold text-gray-900">{(v as number).toLocaleString('fr-BE')}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 text-left">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Page</th>
              <th className="px-3 py-2.5 font-semibold">Type</th>
              <th className="px-3 py-2.5 font-semibold text-right">Clics</th>
              <th className="px-3 py-2.5 font-semibold text-right">Impressions</th>
              <th className="px-3 py-2.5 font-semibold text-right">CTR</th>
              <th className="px-3 py-2.5 font-semibold text-right">Position</th>
              <th className="px-3 py-2.5 font-semibold">Requête principale</th>
              <th className="px-3 py-2.5 font-semibold text-right">Partages</th>
              <th className="px-3 py-2.5 font-semibold text-right">Comm.</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.slice(0, 400).map(r => (
              <tr key={r.path} className={`align-top ${r.impressions === 0 ? 'bg-gray-50/60' : ''}`}>
                <td className="px-4 py-2 max-w-md">
                  <a href={r.path} target="_blank" rel="noopener noreferrer" className="text-gray-900 hover:text-orange-700 font-medium">{r.title ?? r.path}</a>
                  {r.title && <p className="text-xs text-gray-400 break-all">{r.path}</p>}
                </td>
                <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{TYPE_LABEL[r.type] ?? r.type}</td>
                <td className="px-3 py-2 text-right font-semibold text-gray-900">{r.clicks}</td>
                <td className="px-3 py-2 text-right text-gray-700">{r.impressions}</td>
                <td className="px-3 py-2 text-right text-gray-600">{r.impressions ? `${((r.clicks / r.impressions) * 100).toFixed(1)} %` : '-'}</td>
                <td className="px-3 py-2 text-right text-gray-600">{r.impressions ? (r.posWeighted / r.impressions).toFixed(1) : '-'}</td>
                <td className="px-3 py-2 text-gray-600 max-w-xs">{r.topQuery?.q ?? <span className="text-gray-400">{r.impressions === 0 ? 'Aucune impression' : '-'}</span>}</td>
                <td className="px-3 py-2 text-right text-gray-700">{r.shares || '-'}</td>
                <td className="px-3 py-2 text-right text-gray-700">{r.comments || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 400 && <p className="text-xs text-gray-400 px-4 py-2">400 premières pages affichées sur {rows.length}.</p>}
      </div>
    </div>
  );
}

/**
 * Engagement par semaine (12 dernières semaines, lundi → dimanche) : inscriptions newsletter, avis,
 * commentaires et clics de partage. Sert à voir l'effet des changements du 03/12/2026 (encadré
 * newsletter, partage, bouton Commenter, demande d'avis après adoption).
 */
async function EngagementByWeek() {
  const WEEKS = 12;
  const monday = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; };
  const start = monday(new Date());
  start.setUTCDate(start.getUTCDate() - 7 * (WEEKS - 1));
  const since = start.toISOString();
  const supabase = createAdminClient();
  const [subs, reviews, comments, shares] = await Promise.all([
    supabase.from('newsletter_subscribers').select('created_at').gte('created_at', since).limit(10000),
    supabase.from('reviews').select('created_at').gte('created_at', since).limit(10000),
    supabase.from('article_comments').select('created_at').gte('created_at', since).limit(10000),
    supabase.from('share_clicks').select('created_at').gte('created_at', since).limit(10000),
  ]);
  const weeks = Array.from({ length: WEEKS }, (_, i) => { const d = new Date(start); d.setUTCDate(d.getUTCDate() + 7 * i); return d; });
  const bucket = (rows: { created_at: string }[] | null) => {
    const c = new Array(WEEKS).fill(0);
    for (const r of rows ?? []) { const i = Math.floor((new Date(r.created_at).getTime() - start.getTime()) / (7 * 24 * 3600e3)); if (i >= 0 && i < WEEKS) c[i]++; }
    return c;
  };
  const series = [
    { label: 'Inscriptions newsletter', data: bucket(subs.data) },
    { label: 'Avis', data: bucket(reviews.data) },
    { label: 'Commentaires', data: bucket(comments.data) },
    { label: 'Clics de partage', data: bucket(shares.data) },
  ];
  return (
    <section className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
      <div className="px-4 pt-3">
        <h2 className="text-sm font-bold text-gray-900">Engagement par semaine</h2>
        <p className="text-xs text-gray-500">Semaines du lundi au dimanche. Repère : encadré newsletter, menu Partager, bouton Commenter et demande d&apos;avis après adoption ajoutés le 03/12/2026.</p>
      </div>
      <table className="w-full text-sm mt-2">
        <thead className="text-gray-500 text-xs">
          <tr>
            <th className="px-4 py-2 text-left font-semibold align-bottom">Semaine</th>
            {weeks.map((w, i) => {
              // Intervalle lundi → dimanche ; dernière colonne = semaine en cours (03/12/2026)
              const end = new Date(w); end.setUTCDate(end.getUTCDate() + 6);
              const d = (x: Date) => x.toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
              const current = i === weeks.length - 1;
              return (
                <th key={w.toISOString()} className={`px-2 py-2 text-right font-semibold whitespace-nowrap ${current ? 'bg-orange-50 text-orange-700' : ''}`}>
                  <span className="block">{d(w)}</span>
                  <span className="block font-normal">au {d(end)}</span>
                  {current && <span className="block text-[10px] uppercase tracking-wide">En cours</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {series.map(s => (
            <tr key={s.label}>
              <td className="px-4 py-2 text-gray-700 whitespace-nowrap">{s.label}</td>
              {s.data.map((n, i) => <td key={i} className={`px-2 py-2 text-right ${i === s.data.length - 1 ? 'bg-orange-50' : ''} ${n > 0 ? 'font-semibold text-gray-900' : 'text-gray-300'}`}>{n}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
