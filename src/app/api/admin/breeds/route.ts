import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { pingIndexNowPaths } from '@/lib/indexnow';

const ANIMAL_URL: Record<string, string> = { chien: 'chiens', chat: 'chats', oiseau: 'oiseaux', rongeur: 'rongeurs', reptile: 'reptiles' };

export async function GET(req: NextRequest) {
  const animal = req.nextUrl.searchParams.get('animal');
  const supabase = createAdminClient();

  let query = supabase
    .from('breeds')
    .select('id, name, slug, animal, photo_url, photo_focus, status, content')
    .eq('status', 'published')
    .order('name', { ascending: true });

  if (animal) query = query.eq('animal', animal);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ breeds: data ?? [] });
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { id, photo_url, photo_focus, content } = body;
  if (!id) return NextResponse.json({ error: 'id requis' }, { status: 400 });

  const supabase = createAdminClient();

  // Validation en un clic d'une fiche générée par le cron : elle devient indexable (noindex levé, sitemap,
  // ping IndexNow). Valider = décision humaine : la fiche passe aussi en fiche_complete.
  if (body.validate === true) {
    const { data: b, error: e1 } = await supabase.from('breeds').select('animal, slug, content').eq('id', id).single();
    if (e1 || !b) return NextResponse.json({ error: e1?.message ?? 'fiche introuvable' }, { status: 404 });
    const today = new Date().toISOString().slice(0, 10);
    const next = { ...(b.content as Record<string, unknown>), a_valider: false, fiche_complete: true, validee_le: today, mis_a_jour: today };
    delete (next as Record<string, unknown>).raisons_validation;
    const { error: e2 } = await supabase.from('breeds').update({ content: next }).eq('id', id);
    if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
    revalidatePath('/races', 'layout');
    revalidatePath('/sitemap.xml');
    await pingIndexNowPaths([`/races/${ANIMAL_URL[b.animal as string] ?? b.animal}/${b.slug}`]);
    return NextResponse.json({ success: true, validated: true });
  }
  const update: Record<string, unknown> = {};
  // Nouvelle photo : l'ancien cadrage ne s'applique plus
  if ('photo_url' in body) { update.photo_url = photo_url || null; update.photo_focus = null; }
  if ('photo_focus' in body) update.photo_focus = typeof photo_focus === 'string' && /^\d{1,3} \d{1,3} \d(\.\d+)?$/.test(photo_focus) ? photo_focus : null;
  if ('content' in body)   update.content   = content;

  const { error } = await supabase.from('breeds').update(update).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Fiches et listes de races sont gardées en cache 1 h : sans ça, photo, cadrage et texte modifiés
  // n'apparaissaient qu'au bout d'une heure (26/11/2026)
  revalidatePath('/races', 'layout');
  return NextResponse.json({ success: true });
}
