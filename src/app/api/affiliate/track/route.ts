import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIP } from '@/lib/rateLimit';
import { isSameOriginRequest } from '@/lib/security';
import { affiliateTarget } from '@/lib/affiliate-click';
import { browserOf, deviceOf } from '@/lib/user-agent';

// Clics vers les marchands (16/12/2026), table affiliate_clicks. Aucune IP ni identifiant enregistré.
const BOTS = /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|preview|curl|wget|python/i;

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'Origine invalide' }, { status: 403 });
  const ua = req.headers.get('user-agent') ?? '';
  if (!ua || BOTS.test(ua)) return NextResponse.json({ ok: true });
  try {
    const rl = await checkRateLimit(`affiliate:${getClientIP(req)}`, 60 * 60 * 1000, 60);
    if (!rl.allowed) return NextResponse.json({ ok: true });
  } catch { /* Redis indisponible : on enregistre quand même */ }

  try {
    const { path, url, sponsored } = await req.json() as { path?: string; url?: string; sponsored?: boolean };
    const target = typeof url === 'string' && url.length <= 2000 ? affiliateTarget(url, sponsored === true) : null;
    if (typeof path !== 'string' || !/^\/[a-z0-9\-/]{0,200}$/i.test(path) || !target) {
      return NextResponse.json({ error: 'Paramètres invalides' }, { status: 400 });
    }
    // Les clics de l'admin connecté ne sont pas comptés (tests de liens).
    if (req.cookies.getAll().some(c => c.name.startsWith('sb-'))) {
      const { data: { user } } = await (await createClient()).auth.getUser();
      if (user) return NextResponse.json({ ok: true });
    }
    const { error } = await createAdminClient().from('affiliate_clicks').insert({
      page_path: path,
      merchant: target.merchant.slice(0, 120),
      network: target.network,
      device: deviceOf(ua),
      browser: browserOf(ua),
      country: req.headers.get('x-vercel-ip-country')?.slice(0, 2) ?? null,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
