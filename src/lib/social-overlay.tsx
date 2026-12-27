import { unquote } from '@/lib/unquote';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import React from 'react';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

// Nunito (police du site), fichiers inclus dans les fonctions par outputFileTracingIncludes (next.config.mjs)
let fontsCache: Promise<{ name: string; data: Buffer; weight: 600 | 800; style: 'normal' }[]> | null = null;
function loadFonts() {
  fontsCache ??= Promise.all(([600, 800] as const).map(async weight => ({
    name: 'Nunito',
    data: await readFile(join(process.cwd(), 'src/assets/fonts', `nunito-latin-${weight}.woff`)),
    weight,
    style: 'normal' as const,
  })));
  return fontsCache;
}

/**
 * Bandeau texte posé en bas de l'image des publications Facebook/Instagram (06/12/2026) : quand Thomas
 * partage une publication Instagram en story, seule l'image apparaît (pas la légende) ; le texte écrit
 * sur l'image permet de comprendre le sujet sans rien taper à la main.
 *  - article du blog : titre de l'article (raccourci) ;
 *  - annonce d'adoption : "Adopte-moi !" seul (les détails sont sur le site).
 * Rendu par next/og (police intégrée, accents compris) : sharp/librsvg n'a pas de police fiable sur Vercel.
 * Renvoie un PNG transparent de la taille de l'image, à superposer avec sharp.composite.
 */
export type Headline = { title: string; sub?: string };

export function shortHeadline(title: string, max = 70): string {
  const t = unquote(title.replace(/\s+/g, ' ').trim());
  if (t.length <= max) return t;
  for (const sep of [' : ', ' - ', ', ', ' ? ']) {
    const i = t.lastIndexOf(sep, max);
    if (i >= max * 0.5) return t.slice(0, i).trim();
  }
  const sp = t.lastIndexOf(' ', max);
  return t.slice(0, sp > 0 ? sp : max).trim();
}

export async function headlineOverlay(width: number, height: number, h: Headline): Promise<Buffer> {
  const text = shortHeadline(h.title);
  const sub = h.sub ? shortHeadline(h.sub, 60) : '';
  // Taille relative à la largeur : plus grande pour un titre court ("Adopte-moi !"), plus petite si long
  const fontSize = Math.round(width * (text.length <= 20 ? 0.095 : text.length > 45 ? 0.052 : 0.062));
  const pad = Math.round(width * 0.055);

  const fonts = await loadFonts().catch(() => undefined);
  const res = new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', fontFamily: 'Nunito' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            padding: `${Math.round(pad * 2.2)}px ${pad}px ${pad}px`,
            backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.55) 35%, rgba(0,0,0,0.82))',
          }}
        >
          <div style={{ display: 'flex', color: '#ffffff', fontSize, fontWeight: 800, lineHeight: 1.15 }}>{text}</div>
          {sub && (
            <div style={{ display: 'flex', color: '#ffffff', fontSize: Math.round(width * 0.04), fontWeight: 600, marginTop: Math.round(pad * 0.25), opacity: 0.95 }}>{sub}</div>
          )}
          <div style={{ display: 'flex', marginTop: Math.round(pad * 0.45) }}>
            <div
              style={{
                display: 'flex',
                background: '#ea580c',
                color: '#ffffff',
                fontSize: Math.round(width * 0.03),
                fontWeight: 800,
                padding: `${Math.round(width * 0.008)}px ${Math.round(width * 0.02)}px`,
                borderRadius: Math.round(width * 0.012),
              }}
            >
              mespoilus.com
            </div>
          </div>
        </div>
      </div>
    ),
    { width, height, ...(fonts ? { fonts } : {}) },
  );
  return Buffer.from(await res.arrayBuffer());
}
