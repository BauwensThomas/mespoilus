import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/server';
import { Share2 } from 'lucide-react';

export const revalidate = 0;

// Clics sur les boutons de partage (03/12/2026), table share_clicks.
// Ce sont des clics sur nos boutons, pas des partages confirmés par les réseaux.

const NETWORK_LABEL: Record<string, string> = {
  facebook: 'Facebook', whatsapp: 'WhatsApp', pinterest: 'Pinterest', instagram: 'Instagram',
  email: 'Email', copie: 'Lien copié', natif: 'Partage du téléphone',
};
const TYPE_LABEL: Record<string, string> = { blog: 'Article', race: 'Fiche race', adoption: 'Annonce', outil: 'Outil', guide: 'Guide', autre: 'Autre' };
const COUNTRY_LABEL: Record<string, string> = { BE: 'Belgique', FR: 'France', CH: 'Suisse', CA: 'Canada', LU: 'Luxembourg', US: 'États-Unis', MA: 'Maroc', NL: 'Pays-Bas', DE: 'Allemagne' };

type Row = {
  page_path: string; page_type: string; network: string; created_at: string;
  device: string | null; browser: string | null; country: string | null; city: string | null;
};

function tally<T extends string>(rows: Row[], key: (r: Row) => T | null): [string, number][] {
  const m: Record<string, number> = {};
  for (const r of rows) { const k = key(r) ?? 'Inconnu'; m[k] = (m[k] ?? 0) + 1; }
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

function Breakdown({ title, items, label }: { title: string; items: [string, number][]; label?: (k: string) => string }) {
  const total = items.reduce((s, [, n]) => s + n, 0) || 1;
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <p className="text-sm font-semibold text-gray-900 mb-3">{title}</p>
      {items.length === 0 ? <p className="text-sm text-gray-400">Aucune donnée</p> : (
        <ul className="space-y-2">
          {items.slice(0, 8).map(([k, n]) => (
            <li key={k}>
              <div className="flex justify-between text-sm text-gray-700"><span>{label ? label(k) : k}</span><span className="font-semibold">{n}</span></div>
              <div className="h-1.5 bg-gray-100 rounded-full mt-1"><div className="h-1.5 bg-orange-500 rounded-full" style={{ width: `${(n / total) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function PartagesAdminPage({ searchParams }: { searchParams: Promise<{ jours?: string }> }) {
  const { jours } = await searchParams;
  const days = [7, 30, 90, 365].includes(Number(jours)) ? Number(jours) : 30;
  const since = new Date(Date.now() - days * 24 * 3600e3).toISOString();

  const { data } = await createAdminClient()
    .from('share_clicks')
    .select('page_path, page_type, network, created_at, device, browser, country, city')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(5000);
  const rows = (data ?? []) as Row[];

  const byPage = new Map<string, { type: string; total: number; networks: Record<string, number>; last: string }>();
  for (const r of rows) {
    const p = byPage.get(r.page_path) ?? { type: r.page_type, total: 0, networks: {}, last: r.created_at };
    p.total++;
    p.networks[r.network] = (p.networks[r.network] ?? 0) + 1;
    byPage.set(r.page_path, p);
  }
  const pages = [...byPage.entries()].sort((a, b) => b[1].total - a[1].total);
  const fmt = (d: string) => new Date(d).toLocaleString('fr-BE', { timeZone: 'Europe/Brussels', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="min-h-screen px-6 md:px-8 py-6 space-y-6 max-w-6xl">
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-orange-500 rounded-xl text-white"><Share2 size={20} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Partages</h1>
          <p className="text-sm text-gray-500">Clics sur le menu « Partager » (articles, fiches races, annonces). Un clic ne garantit pas que la personne a publié. Aucune adresse IP n&apos;est enregistrée.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {[7, 30, 90, 365].map(d => (
          <Link key={d} href={`/partages-admin?jours=${d}`}
            className={`text-sm px-3 py-1.5 rounded-lg border ${d === days ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-gray-700 border-gray-300 hover:border-orange-500'}`}>
            {d === 365 ? '1 an' : `${d} jours`}
          </Link>
        ))}
        <Link href="/stats-pages-admin" className="ml-auto text-sm text-orange-700 hover:underline">Statistiques par page &rarr;</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 max-w-md">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs text-gray-500">Total des clics</p>
          <p className="text-2xl font-bold text-gray-900">{rows.length}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs text-gray-500">Pages partagées</p>
          <p className="text-2xl font-bold text-gray-900">{pages.length}</p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Breakdown title="Réseau" items={tally(rows, r => r.network)} label={k => NETWORK_LABEL[k] ?? k} />
        <Breakdown title="Appareil" items={tally(rows, r => r.device)} label={k => k.charAt(0).toUpperCase() + k.slice(1)} />
        <Breakdown title="Navigateur" items={tally(rows, r => r.browser)} />
        <Breakdown title="Pays" items={tally(rows, r => r.country)} label={k => COUNTRY_LABEL[k] ?? k} />
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900">Par page</h2>
        {pages.length === 0 ? (
          <p className="text-gray-500 bg-white border border-gray-200 rounded-xl p-6 text-center">Aucun clic de partage sur cette période.</p>
        ) : (
          <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Page</th>
                  <th className="px-4 py-2.5 font-semibold">Type</th>
                  <th className="px-4 py-2.5 font-semibold">Réseaux</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Clics</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pages.map(([path, p]) => (
                  <tr key={path} className="align-top">
                    <td className="px-4 py-2.5">
                      <a href={path} target="_blank" rel="noopener noreferrer" className="text-orange-700 hover:underline break-all">{path}</a>
                      <p className="text-xs text-gray-400">Dernier : {fmt(p.last)}</p>
                    </td>
                    <td className="px-4 py-2.5 text-gray-600 whitespace-nowrap">{TYPE_LABEL[p.type] ?? p.type}</td>
                    <td className="px-4 py-2.5 text-gray-600">
                      {Object.entries(p.networks).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${NETWORK_LABEL[n] ?? n} ${c}`).join(' · ')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-gray-900">{p.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-gray-900">Tous les clics</h2>
        {rows.length === 0 ? (
          <p className="text-gray-500 bg-white border border-gray-200 rounded-xl p-6 text-center">Aucun clic.</p>
        ) : (
          <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Date et heure</th>
                  <th className="px-4 py-2.5 font-semibold">Page</th>
                  <th className="px-4 py-2.5 font-semibold">Réseau</th>
                  <th className="px-4 py-2.5 font-semibold">Appareil</th>
                  <th className="px-4 py-2.5 font-semibold">Navigateur</th>
                  <th className="px-4 py-2.5 font-semibold">Lieu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.slice(0, 500).map((r, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{fmt(r.created_at)}</td>
                    <td className="px-4 py-2"><a href={r.page_path} target="_blank" rel="noopener noreferrer" className="text-orange-700 hover:underline break-all">{r.page_path}</a></td>
                    <td className="px-4 py-2 text-gray-700 whitespace-nowrap">{NETWORK_LABEL[r.network] ?? r.network}</td>
                    <td className="px-4 py-2 text-gray-600">{r.device ?? '-'}</td>
                    <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{r.browser ?? '-'}</td>
                    <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{[r.city, r.country ? (COUNTRY_LABEL[r.country] ?? r.country) : null].filter(Boolean).join(', ') || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > 500 && <p className="text-xs text-gray-400 px-4 py-2">500 derniers clics affichés sur {rows.length}.</p>}
          </div>
        )}
      </section>
    </div>
  );
}
