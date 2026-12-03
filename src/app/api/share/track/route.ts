import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIP } from '@/lib/rateLimit';
import { isSameOriginRequest } from '@/lib/security';

// Clics sur les boutons de partage (03/12/2026), table share_clicks (migration_share_clicks.sql).
const NETWORKS = new Set(['facebook', 'whatsapp', 'pinterest', 'instagram', 'email', 'copie', 'natif']);

function pageType(path: string): 'blog' | 'race' | 'adoption' | 'outil' | 'guide' | 'autre' {
  if (path.startsWith('/blog/')) return 'blog';
  if (path.startsWith('/races/')) return 'race';
  if (path.startsWith('/adoption/')) return 'adoption';
  if (path.startsWith('/outils/')) return 'outil';
  if (path.startsWith('/guides/')) return 'guide';
  return 'autre';
}

function deviceOf(ua: string): string {
  if (/iPad|Tablet|(Android(?!.*Mobile))/i.test(ua)) return 'tablette';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'mobile';
  return 'ordinateur';
}

function browserOf(ua: string): string {
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'Facebook (appli)';
  if (/Instagram/.test(ua)) return 'Instagram (appli)';
  if (/Edg\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Firefox|FxiOS/.test(ua)) return 'Firefox';
  if (/Chrome|CriOS/.test(ua)) return 'Chrome';
  if (/Safari/.test(ua)) return 'Safari';
  return 'Autre';
}

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'Origine invalide' }, { status: 403 });
  try {
    const rl = await checkRateLimit(`share:${getClientIP(req)}`, 60 * 60 * 1000, 30);
    if (!rl.allowed) return NextResponse.json({ ok: true }); // silencieux : pas d'erreur visible
  } catch { /* Redis indisponible : on enregistre quand même */ }

  try {
    const { path, network } = await req.json() as { path?: string; network?: string };
    if (typeof path !== 'string' || !/^\/[a-z0-9\-/]{1,200}$/i.test(path) || !network || !NETWORKS.has(network)) {
      return NextResponse.json({ error: 'Paramètres invalides' }, { status: 400 });
    }
    // Détail (03/12/2026) : appareil, navigateur, pays, ville. Aucune IP enregistrée.
    const ua = req.headers.get('user-agent') ?? '';
    const city = req.headers.get('x-vercel-ip-city');
    await createAdminClient().from('share_clicks').insert({
      page_path: path, page_type: pageType(path), network,
      device: deviceOf(ua), browser: browserOf(ua),
      country: req.headers.get('x-vercel-ip-country')?.slice(0, 2) ?? null,
      city: city ? decodeURIComponent(city).slice(0, 80) : null,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
