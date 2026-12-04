import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';

/**
 * Ouverture d'un guide PDF depuis l'admin (04/12/2026). Le bucket pdf-guides est PRIVÉ (seuls les
 * visiteurs qui demandent un guide reçoivent un lien signé) : l'ancien bouton "Ouvrir PDF" visait
 * l'URL publique et affichait "Bucket not found". On redirige vers une URL signée valable 60 s.
 * Route /api/admin/* : session admin exigée par le middleware, revérifiée ici.
 */
export async function GET(req: NextRequest) {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });

  const path = req.nextUrl.searchParams.get('path') ?? '';
  if (!/^[a-z0-9\-/]+\.pdf$/i.test(path) || path.includes('..')) {
    return NextResponse.json({ error: 'Chemin invalide' }, { status: 400 });
  }
  const { data, error } = await createAdminClient().storage.from('pdf-guides').createSignedUrl(path, 60);
  if (error || !data) {
    return new NextResponse(`Fichier introuvable dans le stockage : ${path}. Importez le PDF depuis l'admin Guides.`, {
      status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  return NextResponse.redirect(data.signedUrl);
}
