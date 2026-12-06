import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { checkRateLimit, getClientIP } from '@/lib/rateLimit';
import { sendEmail } from '@/lib/resend';
import { isSameOriginRequest } from '@/lib/security';
import { isValidReviewEditToken } from '@/lib/review-token';

/**
 * Modification d'un avis via le lien signé envoyé par Thomas (06/12/2026).
 * L'avis modifié repasse en attente de modération.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'Origine invalide' }, { status: 403 });
  const ip = getClientIP(req);
  const { allowed } = await checkRateLimit(`review-update:${ip}`, 3_600_000, 10);
  if (!allowed) return NextResponse.json({ error: 'Trop de tentatives. Réessayez dans 1h.' }, { status: 429 });

  const { id, token, name, rating, comment } = await req.json();
  if (typeof id !== 'string' || typeof token !== 'string' || !isValidReviewEditToken(id, token))
    return NextResponse.json({ error: 'Lien de modification invalide.' }, { status: 403 });

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 60)
    return NextResponse.json({ error: 'Nom requis (2 à 60 caractères).' }, { status: 400 });
  const ratingNum = Number(rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5)
    return NextResponse.json({ error: 'Note invalide.' }, { status: 400 });
  if (typeof comment !== 'string' || comment.trim().length < 5)
    return NextResponse.json({ error: "Merci d'écrire quelques mots sur Mes Poilus avec votre note." }, { status: 400 });
  if (comment.trim().length > 150)
    return NextResponse.json({ error: 'Commentaire trop long (max. 150 caractères).' }, { status: 400 });

  const supabase = createAdminClient();
  const { data: before } = await supabase.from('reviews').select('rating').eq('id', id).single();
  if (!before) return NextResponse.json({ error: 'Avis introuvable.' }, { status: 404 });

  const { error } = await supabase.from('reviews')
    .update({ name: name.trim(), rating: ratingNum, comment: comment.trim(), status: 'pending' })
    .eq('id', id);
  if (error) return NextResponse.json({ error: 'Erreur serveur.' }, { status: 500 });

  try {
    await sendEmail({
      to: process.env.ADMIN_EMAIL ?? 'contact@mespoilus.com',
      subject: `Avis modifié à modérer - ${before.rating}/5 devient ${ratingNum}/5 (${name.trim()})`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#111">
          <h2 style="color:#ea580c">Avis modifié à modérer</h2>
          <p><strong>Nom :</strong> ${name.trim()}</p>
          <p><strong>Note :</strong> ${before.rating}/5 devient ${ratingNum}/5</p>
          <p><strong>Commentaire :</strong> ${comment.trim()}</p>
          <p><a href="https://www.mespoilus.com/avis-admin" style="color:#ea580c">Accéder à la modération</a></p>
        </div>
      `,
    });
  } catch (mailErr) {
    console.error('[reviews:update] mail admin error:', mailErr);
  }

  return NextResponse.json({ success: true });
}
