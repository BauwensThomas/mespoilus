import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createHash, timingSafeEqual } from 'node:crypto';

export const runtime = 'nodejs';

/**
 * Rafraîchissement à la demande des pages en cache (ISR), pour les écritures en base faites HORS de l'admin
 * (scripts, crons, imports). Sans cela, une modification en base n'apparaît qu'après le délai du cache
 * (1 h pour les fiches et les articles, puis encore jusqu'à 1 h à cause du cache de données : jusqu'à 2 h
 * constatées le 07/12/2026).
 *
 * Protégé par un secret : variable d'environnement REVALIDATE_SECRET (Vercel + .env.local), jamais dans le code.
 * Appel : POST /api/revalidate avec l'en-tête  Authorization: Bearer <REVALIDATE_SECRET>  et le corps
 *   { "paths": ["/blog", { "path": "/races", "type": "layout" }, "/sitemap.xml"] }
 * Sans le secret configuré, la route refuse tout (503) : elle ne peut pas être ouverte par erreur.
 */

const MAX_PATHS = 50;

function secretOk(header: string | null): boolean {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || !header) return false;
  const given = header.startsWith('Bearer ') ? header.slice(7) : header;
  // Comparaison à durée constante, sur des empreintes de même longueur
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(secret).digest();
  return timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!process.env.REVALIDATE_SECRET) {
    return NextResponse.json({ error: 'REVALIDATE_SECRET non configuré' }, { status: 503 });
  }
  if (!secretOk(req.headers.get('authorization'))) {
    return NextResponse.json({ error: 'non autorisé' }, { status: 401 });
  }

  let body: { paths?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'JSON invalide' }, { status: 400 }); }
  if (!Array.isArray(body.paths) || body.paths.length === 0 || body.paths.length > MAX_PATHS) {
    return NextResponse.json({ error: `paths : liste de 1 à ${MAX_PATHS} éléments` }, { status: 400 });
  }

  const done: string[] = [];
  for (const p of body.paths) {
    const path = typeof p === 'string' ? p : (p as { path?: unknown })?.path;
    const type = typeof p === 'object' && p ? (p as { type?: unknown }).type : undefined;
    if (typeof path !== 'string' || !path.startsWith('/') || path.length > 200) {
      return NextResponse.json({ error: `chemin invalide : ${String(path).slice(0, 60)}` }, { status: 400 });
    }
    if (type === 'layout') revalidatePath(path, 'layout');
    else if (type === 'page' || type === undefined) revalidatePath(path);
    else return NextResponse.json({ error: `type invalide pour ${path}` }, { status: 400 });
    done.push(type === 'layout' ? `${path} (layout)` : path);
  }
  return NextResponse.json({ success: true, revalidated: done });
}
