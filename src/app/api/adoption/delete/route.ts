import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/server';
import { firstNameOnly } from '@/lib/first-name';
import { removeAdoptionPhotos } from '@/lib/adoption-photos';
import { checkRateLimit, getClientIP } from '@/lib/rateLimit';
import { isSameOriginRequest } from '@/lib/security';

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'Origine invalide' }, { status: 403 });
  const ip = getClientIP(req);
  const { allowed } = await checkRateLimit(`adoption-delete:${ip}`, 3_600_000, 10);
  if (!allowed) return NextResponse.json({ error: 'Trop de tentatives. Réessayez dans 1h.' }, { status: 429 });

  try {
    const { id, token, reason, adoptedVia } = await req.json();
    if (!id || !token) return NextResponse.json({ error: 'Données manquantes' }, { status: 400 });

    // Raisons possibles (06/12/2026 : ajout kept et refuge)
    const deletedReason = ['adopted', 'kept', 'refuge'].includes(reason) ? reason as string : 'error';
    // "Adopté grâce à Mes Poilus ?" (03/12/2026) : uniquement pour une adoption
    const via = deletedReason === 'adopted' && ['mespoilus', 'ailleurs', 'inconnu'].includes(adoptedVia) ? adoptedVia : null;

    const supabase = createAdminClient();
    const { data: post } = await supabase
      .from('adoption_posts')
      .select('delete_token, poster_name, photo_urls')
      .eq('id', id)
      .eq('status', 'approved')
      .single();

    if (!post) return NextResponse.json({ error: 'Annonce introuvable' }, { status: 404 });
    if (!post.delete_token || post.delete_token !== (token as string).trim().toUpperCase()) {
      return NextResponse.json({ error: 'Code incorrect' }, { status: 403 });
    }

    // Soft delete + anonymisation RGPD : email, téléphone et nom de famille effacés ; seul le prénom est
    // conservé (06/12/2026, pour relier un avis à une annonce ; mentionné dans la politique de confidentialité)
    const firstName = firstNameOnly(post.poster_name);
    const { error: updateError } = await supabase.from('adoption_posts').update({
      status:         'deleted',
      deleted_at:     new Date().toISOString(),
      deleted_by:     'user',
      deleted_reason: deletedReason,
      adopted_via:    via,
      poster_name:    firstName,
      email:          'supprime@mespoilus.com',
      contact_info:   null,
      photo_urls:     [], // photos supprimées du stockage ci-dessous (06/12/2026)
    }).eq('id', id);

    if (updateError) {
      console.error('[adoption:delete] update error:', updateError);
      return NextResponse.json({ error: 'Erreur lors de la suppression' }, { status: 500 });
    }

    await removeAdoptionPhotos(supabase, post.photo_urls as string[] | null);

    // Pages en cache (ISR) : liste, accueil (aperçu des annonces) et page de l'annonce supprimée (07/12/2026)
    revalidatePath('/adoption');
    revalidatePath('/');
    revalidatePath(`/adoption/${id}`);

    // Prénom renvoyé (avant anonymisation) pour pré-remplir le formulaire d'avis qui suit
    return NextResponse.json({ success: true, firstName: firstName === 'Anonymisé' ? '' : firstName });
  } catch (err) {
    console.error('[adoption:delete]', err);
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
  }
}
