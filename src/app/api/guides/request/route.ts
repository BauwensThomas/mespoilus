import { isValidEmail } from '@/lib/email-valid';
import { NextRequest, NextResponse, after } from 'next/server';
import { sendWelcomeEmail } from '@/lib/welcome-email';
import { createAdminClient } from '@/lib/supabase/server';
import { sendEmail } from '@/lib/resend';
import { emailWrapper } from '@/lib/cron-email';
import { isSameOriginRequest } from '@/lib/security';
import { checkRateLimit, getClientIP } from '@/lib/rateLimit';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.mespoilus.com';

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'Origine invalide' }, { status: 403 });
  try {
    const { email, guide_id, newsletter_consent } = await req.json();

    // 1. Validate email
    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ error: 'Email invalide.' }, { status: 400 });
    }

    // Limites (audit 01/01/2027) : 5 demandes par heure par IP, 3 par jour par adresse, contre l'envoi d'emails à des tiers
    try {
      const byIp = await checkRateLimit(`guide:${getClientIP(req)}`, 60 * 60 * 1000, 5);
      const byEmail = await checkRateLimit(`guide-email:${String(email).trim().toLowerCase()}`, 24 * 60 * 60 * 1000, 3);
      if (!byIp.allowed || !byEmail.allowed) return NextResponse.json({ error: 'Trop de demandes. Réessayez plus tard.' }, { status: 429 });
    } catch { /* Redis indisponible : on laisse passer */ }

    if (!guide_id) {
      return NextResponse.json({ error: 'Guide introuvable.' }, { status: 400 });
    }

    const normalizedEmail = (email as string).toLowerCase().trim();
    const supabase = createAdminClient();

    // 2. Check guide exists
    const { data: guide, error: guideError } = await supabase
      .from('pdf_guides')
      .select('id, title, slug, file_path')
      .eq('id', guide_id)
      .eq('active', true)
      .maybeSingle();

    if (guideError || !guide) {
      return NextResponse.json({ error: 'Guide introuvable.' }, { status: 404 });
    }

    // 3. Generate token & expiry
    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    // 4. Insert into pdf_downloads
    const { error: downloadError } = await supabase.from('pdf_downloads').insert({
      guide_id: guide.id,
      email: normalizedEmail,
      token,
      expires_at: expiresAt,
    });

    if (downloadError) {
      console.error('[guides/request] pdf_downloads insert:', downloadError);
      return NextResponse.json({ error: 'Erreur serveur.' }, { status: 500 });
    }

    // 5. Insert into pdf_consents
    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      req.headers.get('x-real-ip') ??
      null;

    await supabase.from('pdf_consents').insert({
      email: normalizedEmail,
      guide_id: guide.id,
      newsletter_consent: Boolean(newsletter_consent),
      ip_address: ipAddress,
    });

    // 6. Newsletter upsert if consent given
    if (newsletter_consent) {
      // Origine "guide:<slug>" (03/12/2026, avant : "landing_page" par erreur) ; un abonné existant
      // garde son origine d'inscription, il est seulement réactivé
      const { data: existingSub } = await supabase
        .from('newsletter_subscribers').select('id').eq('email', normalizedEmail).maybeSingle();
      if (existingSub) {
        await supabase.from('newsletter_subscribers')
          .update({ status: 'active', unsubscribed_at: null, updated_at: new Date().toISOString() })
          .eq('id', existingSub.id);
      } else {
        await supabase.from('newsletter_subscribers')
          .insert({ email: normalizedEmail, status: 'active', source: `guide:${guide.slug}` });
        // Nouvel abonné via un guide : email de bienvenue avec CE guide uniquement (04/12/2026)
        after(() => sendWelcomeEmail(normalizedEmail, `guide:${guide.slug}`).catch(e => console.error('[guides:welcome]', e)));
      }
    }

    // 7. Build download URL and send email
    const downloadUrl = `${APP_URL}/api/guides/download/${token}`;

    await sendEmail({
      to: normalizedEmail,
      subject: `Votre guide PDF : ${guide.title}`,
      html: emailWrapper('Votre guide est pret !', `
        <p>Bonjour,</p>
        <p>Merci pour votre interet ! Voici votre lien pour telecharger <strong>${guide.title}</strong> :</p>
        <p style="text-align:center;margin:24px 0">
          <a href="${downloadUrl}" style="display:inline-block;background:#ea580c;color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:15px">Télécharger mon guide PDF</a>
        </p>
        <p style="color:#6b7280;font-size:13px">Ce lien est valable 24 heures.</p>
      `),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[guides/request] Exception:', err);
    return NextResponse.json({ error: 'Erreur serveur.' }, { status: 500 });
  }
}
