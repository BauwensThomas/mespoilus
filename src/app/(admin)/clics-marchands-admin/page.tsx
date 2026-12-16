import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/server';
import { ExternalLink } from 'lucide-react';

export const revalidate = 0;

// Clics vers les marchands (16/12/2026), table affiliate_clicks. Comptés seulement quand le navigateur
// exécute le site : un écart important avec Awin ou CJ indique des clics automatiques.

type Row = { page_path: string | null; merchant: string | null; network: string | null; device: string | null; country: string | null; clicked_at: string };

const TZ = 'Europe/Brussels';
const day = (d: string) => new Date(d).toLocaleDateString('fr-BE', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
const fmt = (d: string) => new Date(d).toLocaleString('fr-BE', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function tally(rows: Row[], key: (r: Row) => string | null): [string, number][] {
  const m = new Map<string, number>();
  for (const r of rows) { const k = key(r) ?? 'Inconnu'; m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()];
}
const byCount = (a: [string, number], b: [string, number]) => b[1] - a[1];

function Table({ title, items }: { title: string; items: [string, number][] }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4">
      <p className="text-sm font-semibold text-gray-900 mb-3">{title}</p>
      {items.length === 0 ? <p className="text-sm text-gray-400">Aucune donnée</p> : (
        <ul className="space-y-1.5 max-h-96 overflow-y-auto">
          {items.map(([k, n]) => (
            <li key={k} className="flex justify-between gap-3 text-sm text-gray-700"><span className="break-all">{k}</span><span className="font-semibold">{n}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function ClicsMarchandsAdminPage({ searchParams }: { searchParams: Promise<{ jours?: string }> }) {
  const { jours } = await searchParams;
  const days = [7, 30, 90, 365].includes(Number(jours)) ? Number(jours) : 30;
  const since = new Date(Date.now() - days * 24 * 3600e3).toISOString();

  const { data, error } = await createAdminClient()
    .from('affiliate_clicks')
    .select('page_path, merchant, network, device, country, clicked_at')
    .gte('clicked_at', since)
    .order('clicked_at', { ascending: false })
    .limit(5000);
  const rows = (data ?? []) as Row[];

  return (
    <div className="min-h-screen px-8 py-8 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-orange-500 rounded-xl text-white"><ExternalLink size={20} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Clics marchands</h1>
          <p className="text-sm text-gray-500">Clics vers les marchands, comptés depuis le 16/12/2026. Vos clics en étant connecté et les robots reconnus sont exclus.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[7, 30, 90, 365].map(d => (
          <Link key={d} href={`/clics-marchands-admin?jours=${d}`}
            className={`text-sm px-3 py-1.5 rounded-lg border ${d === days ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-gray-700 border-gray-300 hover:border-orange-500'}`}>
            {d === 365 ? '1 an' : `${d} jours`}
          </Link>
        ))}
      </div>

      {error && <p className="text-red-600 text-sm">Lecture impossible : {error.message}</p>}
      <p className="text-gray-900"><span className="text-2xl font-bold">{rows.length}</span> clics</p>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <Table title="Par jour (à comparer avec Awin)" items={tally(rows, r => day(r.clicked_at))} />
        <Table title="Par page" items={tally(rows, r => r.page_path).sort(byCount)} />
        <Table title="Par marchand" items={tally(rows, r => r.merchant && `${r.merchant} (${r.network})`).sort(byCount)} />
        <Table title="Par pays" items={tally(rows, r => r.country).sort(byCount)} />
        <Table title="Par appareil" items={tally(rows, r => r.device).sort(byCount)} />
        <Table title="50 derniers clics" items={rows.slice(0, 50).map((r, i) => [`${fmt(r.clicked_at)} · ${r.page_path} → ${r.merchant}`, i + 1])} />
      </div>
    </div>
  );
}
