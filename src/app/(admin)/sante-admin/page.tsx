import { createAdminClient } from '@/lib/supabase/server';
import { CRON_JOBS, normAction, SUPABASE_FREE_LIMITS } from '@/lib/cron-jobs';
import { Activity, AlertTriangle, CheckCircle2, Clock, Database, XCircle } from 'lucide-react';

export const revalidate = 0;

/**
 * Santé du site (03/12/2026) : état des tâches automatiques (activity_logs) et consommation
 * Supabase (fonction admin_usage_stats : base + Storage ; logs via l'API Management si
 * SUPABASE_ACCESS_TOKEN est défini sur Vercel, sinon lien vers le tableau de bord Supabase).
 */

type Log = { action: string; status: string; created_at: string };

const mb = (b: number) => `${(b / 1024 / 1024).toLocaleString('fr-BE', { maximumFractionDigits: 0 })} Mo`;
const fmt = (d: string) => new Date(d).toLocaleString('fr-BE', { timeZone: 'Europe/Brussels', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const ago = (d: string) => {
  const h = (Date.now() - new Date(d).getTime()) / 3600e3;
  return h < 1 ? "il y a moins d'1 h" : h < 48 ? `il y a ${Math.round(h)} h` : `il y a ${Math.round(h / 24)} j`;
};

async function loadLogs(): Promise<Log[]> {
  const supabase = createAdminClient();
  const since = new Date(Date.now() - 35 * 24 * 3600e3).toISOString();
  const out: Log[] = [];
  for (let from = 0; from < 10000; from += 1000) {
    const { data } = await supabase.from('activity_logs').select('action, status, created_at')
      .gte('created_at', since).order('created_at', { ascending: false }).range(from, from + 999);
    out.push(...((data ?? []) as Log[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Requêtes et volume de logs sur 24 h (API Management Supabase), si un jeton est configuré */
async function loadLogVolume(): Promise<{ total: number; bySource: [string, number][] } | null> {
  const pat = process.env.SUPABASE_ACCESS_TOKEN;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!pat || !url) return null;
  try {
    const ref = new URL(url).host.split('.')[0];
    const end = new Date(), start = new Date(end.getTime() - 24 * 3600e3);
    const u = new URL(`https://api.supabase.com/v1/projects/${ref}/analytics/endpoints/logs`);
    u.searchParams.set('sql', 'select source, count() as n from logs group by source order by n desc limit 20');
    u.searchParams.set('iso_timestamp_start', start.toISOString());
    u.searchParams.set('iso_timestamp_end', end.toISOString());
    const r = await fetch(u, { headers: { Authorization: `Bearer ${pat}` }, cache: 'no-store' });
    const j = await r.json() as { result?: { source: string; n: number }[] };
    if (!j.result) return null;
    const bySource = j.result.map(x => [x.source, Number(x.n)] as [string, number]);
    return { total: bySource.reduce((s, [, n]) => s + n, 0), bySource };
  } catch {
    return null;
  }
}

function Bar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, (used / limit) * 100);
  const color = pct >= 80 ? 'bg-red-500' : pct >= 60 ? 'bg-amber-500' : 'bg-green-500';
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="font-medium text-gray-800">{label}</span><span className={pct >= 80 ? 'font-bold text-red-600' : 'text-gray-600'}>{mb(used)} / {mb(limit)} ({pct.toFixed(0)} %)</span></div>
      <div className="h-2 bg-gray-100 rounded-full mt-1.5"><div className={`h-2 rounded-full ${color}`} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export default async function SanteAdmin() {
  const supabase = createAdminClient();
  const [logs, usageRes, logVolume] = await Promise.all([
    loadLogs(),
    supabase.rpc('admin_usage_stats'),
    loadLogVolume(),
  ]);

  const jobs = CRON_JOBS.map(job => {
    const p = normAction(job.pattern);
    const errs = (job.errorPatterns ?? []).map(normAction);
    const matches = logs.filter(l => normAction(l.action).includes(p));
    const isError = (l: Log) => l.status === 'error' || errs.some(e => normAction(l.action).includes(e));
    const last = matches[0] ?? null;
    const lastOk = matches.find(l => !isError(l)) ?? null;
    const lastErr = matches.find(isError) ?? null;
    const errors7d = matches.filter(l => isError(l) && Date.now() - new Date(l.created_at).getTime() < 7 * 24 * 3600e3).length;
    const late = !lastOk || Date.now() - new Date(lastOk.created_at).getTime() > job.maxDays * 24 * 3600e3;
    const state: 'ok' | 'erreur' | 'retard' = last && isError(last) ? 'erreur' : late ? 'retard' : 'ok';
    return { ...job, lastOk, lastErr, errors7d, state };
  });
  const problems = jobs.filter(j => j.state !== 'ok').length;

  const usage = usageRes.data as { db_bytes: number; storage: { bucket: string; bytes: number; files: number }[]; tables: { table: string; bytes: number }[] } | null;
  const storageTotal = (usage?.storage ?? []).reduce((s, b) => s + Number(b.bytes), 0);
  const dbPct = usage ? usage.db_bytes / SUPABASE_FREE_LIMITS.dbBytes : 0;
  const stPct = storageTotal / SUPABASE_FREE_LIMITS.storageBytes;
  const ref = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host.split('.')[0] : '';

  return (
    <div className="min-h-screen px-6 md:px-8 py-6 space-y-6 max-w-6xl">
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-orange-500 rounded-xl text-white"><Activity size={20} /></div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Santé du site</h1>
          <p className="text-sm text-gray-500">Tâches automatiques et consommation Supabase, d&apos;un coup d&apos;œil.</p>
        </div>
      </div>

      {/* Tâches automatiques */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-gray-900">Tâches automatiques</h2>
          {problems === 0
            ? <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">Tout fonctionne</span>
            : <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">{problems} à vérifier</span>}
        </div>
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600 text-left">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Tâche</th>
                <th className="px-3 py-2.5 font-semibold">Quand</th>
                <th className="px-3 py-2.5 font-semibold">État</th>
                <th className="px-3 py-2.5 font-semibold">Dernière réussite</th>
                <th className="px-3 py-2.5 font-semibold">Dernier échec</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {jobs.map(j => (
                <tr key={j.label} className={j.state === 'ok' ? '' : 'bg-red-50/40'}>
                  <td className="px-4 py-2.5 font-medium text-gray-900">{j.label}</td>
                  <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">{j.schedule}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {j.state === 'ok' && <span className="inline-flex items-center gap-1 text-green-700"><CheckCircle2 size={15} /> OK</span>}
                    {j.state === 'erreur' && <span className="inline-flex items-center gap-1 text-red-700 font-semibold"><XCircle size={15} /> Échec</span>}
                    {j.state === 'retard' && <span className="inline-flex items-center gap-1 text-amber-700 font-semibold"><Clock size={15} /> En retard</span>}
                  </td>
                  <td className="px-3 py-2.5 text-gray-600 whitespace-nowrap">{j.lastOk ? <>{fmt(j.lastOk.created_at)} <span className="text-gray-400">({ago(j.lastOk.created_at)})</span></> : <span className="text-gray-400">aucune sur 35 j</span>}</td>
                  <td className="px-3 py-2.5 text-gray-600 max-w-xs">
                    {j.lastErr ? <><span className="whitespace-nowrap">{fmt(j.lastErr.created_at)}</span>{j.errors7d > 0 && <span className="text-red-600"> · {j.errors7d} sur 7 j</span>}<p className="text-xs text-gray-500 line-clamp-2">{j.lastErr.action}</p></> : <span className="text-gray-400">-</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-400">Basé sur le journal d&apos;activité des 35 derniers jours. « En retard » : pas de réussite depuis plus longtemps que prévu par le calendrier.</p>
      </section>

      {/* Consommation Supabase */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Database size={18} className="text-gray-700" />
          <h2 className="text-lg font-bold text-gray-900">Consommation Supabase (plan gratuit)</h2>
        </div>
        {(dbPct >= 0.8 || stPct >= 0.8) && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <AlertTriangle size={18} className="flex-shrink-0 mt-0.5" /> Plus de 80 % d&apos;une limite du plan gratuit est utilisé : à surveiller avant blocage.
          </div>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4">
            {usage ? (
              <>
                <Bar label="Base de données" used={usage.db_bytes} limit={SUPABASE_FREE_LIMITS.dbBytes} />
                <Bar label="Fichiers (Storage)" used={storageTotal} limit={SUPABASE_FREE_LIMITS.storageBytes} />
              </>
            ) : <p className="text-sm text-gray-500">Mesure indisponible (fonction admin_usage_stats).</p>}
            <div className="text-xs text-gray-500 space-y-1 pt-2 border-t border-gray-100">
              <p className="font-semibold text-gray-700">Plus gros dossiers de fichiers</p>
              {(usage?.storage ?? []).slice(0, 5).map(b => <p key={b.bucket} className="flex justify-between"><span>{b.bucket} ({b.files} fichiers)</span><span>{mb(Number(b.bytes))}</span></p>)}
              <p className="font-semibold text-gray-700 pt-2">Plus grosses tables</p>
              {(usage?.tables ?? []).slice(0, 5).map(t => <p key={t.table} className="flex justify-between"><span>{t.table}</span><span>{mb(Number(t.bytes))}</span></p>)}
            </div>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3 text-sm">
            <p className="font-medium text-gray-800">Logs et bande passante</p>
            {logVolume ? (
              <>
                <p className="text-gray-700"><strong>{logVolume.total.toLocaleString('fr-BE')}</strong> événements de log sur les dernières 24 h <span className="text-gray-400">(référence avant correctif du 03/12/2026 : environ 57 000 par jour)</span></p>
                <ul className="text-xs text-gray-600 space-y-0.5">
                  {logVolume.bySource.slice(0, 6).map(([s, n]) => <li key={s} className="flex justify-between"><span>{s}</span><span>{n.toLocaleString('fr-BE')}</span></li>)}
                </ul>
              </>
            ) : (
              <p className="text-gray-600 text-xs leading-relaxed">Le volume de logs et la bande passante ne sont lisibles qu&apos;avec un jeton de l&apos;API Supabase (variable SUPABASE_ACCESS_TOKEN sur Vercel), non configuré. En attendant, les chiffres officiels sont sur le tableau de bord Supabase.</p>
            )}
            <p className="text-xs text-gray-500">Limites gratuites : logs {mb(SUPABASE_FREE_LIMITS.logBytes)}, bande passante {mb(SUPABASE_FREE_LIMITS.egressBytes)} par cycle de facturation.</p>
            {ref && <a href={`https://supabase.com/dashboard/project/${ref}`} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-orange-700 hover:underline">Ouvrir le tableau de bord Supabase &rarr;</a>}
          </div>
        </div>
      </section>
    </div>
  );
}
