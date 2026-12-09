import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { sendEmail } from '@/lib/resend';
import { checkRateLimit, getClientIP } from '@/lib/rateLimit';
import { isSameOriginRequest } from '@/lib/security';

const ANIMALS = ['chien', 'chat', 'oiseau', 'rongeur', 'reptile'];
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Question d'un visiteur sur une fiche race : stockée, puis signalée par e-mail pour que je cherche la réponse. */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'Origine invalide' }, { status: 403 });
  const ip = getClientIP(req);
  const { allowed } = await checkRateLimit(`breed-question:${ip}`, 3_600_000, 5);
  if (!allowed) return NextResponse.json({ error: 'Trop de questions. Réessayez dans 1h.' }, { status: 429 });

  try {
    const body = await req.json();
    const animal = String(body.animal ?? '');
    const slug = String(body.slug ?? '');
    const question = String(body.question ?? '').trim();
    const email = String(body.email ?? '').trim();
    const honeypot = String(body.website ?? '');

    // Champ piège rempli par les robots : on répond OK sans rien enregistrer
    if (honeypot) return NextResponse.json({ success: true });
    if (!ANIMALS.includes(animal) || !/^[a-z0-9-]{1,100}$/.test(slug)) return NextResponse.json({ error: 'Fiche invalide' }, { status: 400 });
    if (question.length < 10) return NextResponse.json({ error: 'Votre question est trop courte (10 caractères minimum).' }, { status: 400 });
    if (question.length > 1000) return NextResponse.json({ error: 'Votre question est trop longue (1000 caractères maximum).' }, { status: 400 });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Adresse e-mail invalide.' }, { status: 400 });

    const supabase = createAdminClient();
    const { data: breed } = await supabase.from('breeds').select('name').eq('animal', animal).eq('slug', slug).maybeSingle();
    if (!breed) return NextResponse.json({ error: 'Fiche introuvable' }, { status: 404 });

    const { error } = await supabase.from('breed_questions').insert({
      animal, breed_slug: slug, breed_name: breed.name, question, email: email || null,
    });
    if (error) throw error;

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://mespoilus.com';
    const url = `${appUrl}/races/${animal === 'chien' ? 'chiens' : animal === 'chat' ? 'chats' : animal === 'oiseau' ? 'oiseaux' : animal === 'rongeur' ? 'rongeurs' : 'reptiles'}/${slug}`;
    // L'e-mail de notification ne doit pas faire échouer l'envoi : la question est déjà enregistrée.
    try {
      await sendEmail({
        to: 'contact@mespoilus.com',
        replyTo: email || undefined,
        subject: `Question sur la fiche : ${breed.name} (${animal})`,
        html: `<p>Nouvelle question sur la fiche <strong>${escapeHtml(breed.name)}</strong> (${animal}) :</p>
<blockquote style="border-left:3px solid #ea580c;padding:8px 14px;margin:12px 0;white-space:pre-wrap">${escapeHtml(question)}</blockquote>
<p>Fiche : <a href="${url}">${url}</a></p>
<p><a href="${appUrl}/questions-admin" style="color:#ea580c;font-weight:bold">Répondre depuis l'admin</a> (réponse par e-mail et réponse courte pour la fiche).</p>
<p>${email ? `Le visiteur a laissé son adresse : ${escapeHtml(email)}.` : "Le visiteur n'a pas laissé d'adresse e-mail : seule la réponse publiée sur la fiche est possible."}</p>`,
      });
    } catch (e) { console.error('[races:question] e-mail', e); }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[races:question]', err);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}
