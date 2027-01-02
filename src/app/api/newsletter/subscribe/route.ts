import { isValidEmail } from '@/lib/email-valid';
import { NextRequest, NextResponse, after } from 'next/server';
import { checkRateLimit, getClientIP } from '@/lib/rateLimit';
import { sendWelcomeEmail } from '@/lib/welcome-email';
import { createAdminClient } from '@/lib/supabase/server';
import { isSameOriginRequest } from '@/lib/security';

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'Origine invalide' }, { status: 403 });
  // Chaque inscription envoie un email de bienvenue (04/12/2026) : 5 inscriptions par heure et par
  // IP au maximum, pour empêcher d'utiliser le formulaire pour envoyer nos emails en masse
  try {
    const rl = await checkRateLimit(`newsletter:${getClientIP(req)}`, 60 * 60 * 1000, 5);
    if (!rl.allowed) return NextResponse.json({ error: 'Trop de tentatives. Réessayez dans une heure.' }, { status: 429 });
  } catch { /* Redis indisponible : on laisse passer */ }
  try {
    const body = await req.json();
    const { email, firstName } = body;
    // Origine fournie par le formulaire : nettoyée et bornée (article:<slug>, blog:<catégorie>...)
    const source = String(body.source ?? 'landing_page').replace(/[^a-z0-9:_-]/gi, '').slice(0, 120) || 'landing_page';

    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ error: 'Email invalide' }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const supabase = createAdminClient();

    const { data: existing } = await supabase
      .from('newsletter_subscribers')
      .select('id, status')
      .eq('email', normalizedEmail)
      .single();

    if (existing) {
      if (existing.status === 'active') {
        return NextResponse.json({ success: true, message: 'already_subscribed' });
      }
      await supabase
        .from('newsletter_subscribers')
        .update({ status: 'active', unsubscribed_at: null, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      after(() => sendWelcomeEmail(normalizedEmail, String(source)).catch(e => console.error('[newsletter:welcome]', e)));
      return NextResponse.json({ success: true, message: 'resubscribed' });
    }

    const { error } = await supabase.from('newsletter_subscribers').insert({
      email: normalizedEmail,
      first_name: firstName?.trim() || null,
      source,
    });

    if (error) {
      console.error('[newsletter:subscribe]', error);
      return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }

    // Email de bienvenue après la réponse (l'inscription reste instantanée)
    after(() => sendWelcomeEmail(normalizedEmail, String(source)).catch(e => console.error('[newsletter:welcome]', e)));
    return NextResponse.json({ success: true, message: 'subscribed' });
  } catch (err) {
    console.error('[newsletter:subscribe] Exception:', err);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}
