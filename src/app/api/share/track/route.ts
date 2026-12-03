import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIP } from '@/lib/rateLimit';
import { isSameOriginRequest } from '@/lib/security';

// Clics sur les boutons de partage (03/12/2026), table share_clicks (migration_share_clicks.sql).
const NETWORKS = new Set(['facebook', 'whatsapp', 'pinterest', 'email', 'copie', 'natif']);

function pageType(path: string): 'blog' | 'race' | 'adoption' | 'autre' {
  if (path.startsWith('/blog/')) return 'blog';
  if (path.startsWith('/races/')) return 'race';
  if (path.startsWith('/adoption/')) return 'adoption';
  return 'autre';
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
    await createAdminClient().from('share_clicks').insert({ page_path: path, page_type: pageType(path), network });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
