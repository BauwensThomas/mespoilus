import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/server';
import { Share2 } from 'lucide-react';

export const revalidate = 0;

// Clics sur les boutons de partage (03/12/2026), table share_clicks.
// Ce sont des clics sur nos boutons, pas des partages confirmés par les réseaux.

const NETWORK_LABEL: Record<string, string> = {
  facebook: 'Facebook', whatsapp: 'WhatsApp', pinterest: 'Pinterest',
  email: 'Email', copie: 'Lien copié', natif: 'Partage du téléphone',
};
const TYPE_LABEL: Record<string, string> = { blog: 'Article', race: 'Fiche race', adoption: 'Annonce', autre: 'Autre' };

type Row = { page_path: string; page_type: string; network: string; created_at: string };

export default async function PartagesAdminPage({ searchParams }: { searchParams: Promise<{ jours?: string }> }) {
  const { jours } = await searchParams;
  const days = [7, 30, 90, 365].includes(Number(jours)) ? Number(jours) : 30;
  const since = new Date(Date.now() - days * 24 * 3600e3).toISOString();

  const { data } = await createAdminClient()
    .from('share_clicks')
    .select('page_path, page_type, network, created_at')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(5000);
  const rows = (data ?? []) as Row[];

  // Par page : total + détail par réseau
  const byPage = new Map<string, { type: string; total: number; networks: Record<string, number>; last: string }>();
  const byNetwork: Record<string, number> = {};
  for (const r of rows) {
    const p = byPage.get(r.page_path) ?? { type: r.page_type, total: 0, networks: {}, last: r.created_at };
    p.total++;
    p.networks[r.network] = (p.networks[r.network] ?? 0) + 1;
    byPage.set(r.page_path, p);
    byNetwork[r.network] = (byNetwork[r.network] ?? 0) + 1;
  }
  const pages = [...byPage.entries()].sort((a, b) => b[1].total - a[1].total);

  return (
    <div className="min-h-screen px-6 md:px-8 py-6 space-y-6 max-w-5xl">
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-orange-500 rounded-xl text-white"><Share2 size={20} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Partages</h1>
          <p className="text-sm text-gray-500">Clics sur les boutons de partage (articles, fiches races, annonces). Un clic ne garantit pas que la personne a publié.</p>
        </div>
      </div>

      <div className="flex gap-2">
        {[7, 30, 90, 365].map(d => (
          <Link key={d} href={`/partages-admin?jours=${d}`}
            className={`text-sm px-3 py-1.5 rounded-lg border ${d === days ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-gray-700 border-gray-300 hover:border-orange-500'}`}>
            {d === 365 ? '1 an' : `${d} jours`}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs text-gray-500">Total des clics</p>
          <p className="text-2xl font-bold text-gray-900">{rows.length}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs text-gray-500">Pages partagées</p>
          <p className="text-2xl font-bold text-gray-900">{pages.length}</p>
        </div>
        {Object.entries(byNetwork).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, c]) => (
          <div key={n} className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs text-gray-500">{NETWORK_LABEL[n] ?? n}</p>
            <p className="text-2xl font-bold text-gray-900">{c}</p>
          </div>
        ))}
      </div>

      {pages.length === 0 ? (
        <p className="text-gray-500 bg-white border border-gray-200 rounded-xl p-6 text-center">Aucun clic de partage sur cette période.</p>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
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
                    <p className="text-xs text-gray-400">Dernier : {new Date(p.last).toLocaleDateString('fr-BE')}</p>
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
    </div>
  );
}
