import { NextRequest, NextResponse } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non autorise' }, { status: 401 });

  const { catalog_id, action } = await req.json() as { catalog_id: string; action?: 'hide' | 'show' | 'pin' };
  if (!catalog_id) return NextResponse.json({ error: 'catalog_id requis' }, { status: 400 });

  const newStatus = action === 'show' ? 'pinned' : 'hidden';

  const adminSupabase = createAdminClient();
  const { error } = await adminSupabase
    .from('products_catalog')
    .update({ status: newStatus })
    .eq('id', catalog_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Fiche produit en cache (ISR) : masquer/réafficher doit s'appliquer tout de suite
  revalidatePath(`/boutique/${catalog_id}`);

  await adminSupabase.from('activity_logs').insert({
    agent_id: 'thomas', agent_name: 'Thomas',
    action: `[Boutique V2] Produit ${newStatus === 'hidden' ? 'masque' : 'remis'} : ${catalog_id}`,
    details: { catalog_id, status: newStatus },
    status: 'success',
  });

  return NextResponse.json({ ok: true });
}
