import { NextRequest, NextResponse } from 'next/server';

// Pays du visiteur (25/12/2026), lu dans l'en-tête de Vercel. Sert aux encadrés réservés à un pays
// (Figopet : Belgique) sur des pages mises en cache, où le serveur ne peut pas adapter le HTML.
// Rien n'est enregistré.
export const dynamic = 'force-dynamic';

export function GET(req: NextRequest) {
  const country = req.headers.get('x-vercel-ip-country')?.slice(0, 2).toUpperCase() ?? null;
  return NextResponse.json({ country }, { headers: { 'Cache-Control': 'private, no-store' } });
}
