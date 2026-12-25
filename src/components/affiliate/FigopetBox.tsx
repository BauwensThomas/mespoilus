'use client';

import { useEffect, useState } from 'react';
import { FIGOPET_URL, type FigopetAnimal } from '@/lib/figopet';

const LABEL: Record<FigopetAnimal, string> = { chien: 'votre chien', chat: 'votre chat', lapin: 'votre lapin', oiseau: 'votre oiseau' };

// Pays mémorisé pour la visite : une seule requête /api/geo par onglet
let countryPromise: Promise<string | null> | null = null;
function visitorCountry(): Promise<string | null> {
  try {
    const cached = sessionStorage.getItem('mp-country');
    if (cached) return Promise.resolve(cached === '-' ? null : cached);
  } catch { /* stockage indisponible */ }
  countryPromise ??= fetch('/api/geo')
    .then(r => r.json())
    .then((d: { country?: string | null }) => {
      const c = d.country ?? null;
      try { sessionStorage.setItem('mp-country', c ?? '-'); } catch { /* ignoré */ }
      return c;
    })
    .catch(() => null);
  return countryPromise;
}

/** Encadré Figopet, affiché seulement aux visiteurs en Belgique (seul pays couvert). */
export default function FigopetBox({ animal, className = '' }: { animal: FigopetAnimal; className?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => { visitorCountry().then(c => setShow(c === 'BE')); }, []);
  if (!show) return null;
  return (
    <aside className={`rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sm text-gray-800 ${className}`}>
      <p className="font-semibold text-gray-900">Vous vivez en Belgique ?</p>
      <p className="mt-1 leading-relaxed">
        Les frais vétérinaires peuvent vite grimper. Une assurance santé animale comme Figopet peut prendre en charge
        une partie des soins de {LABEL[animal]}. Comparez les formules et leurs conditions avant de vous décider.
      </p>
      <a href={FIGOPET_URL} target="_blank" rel="noopener noreferrer sponsored" className="mt-3 inline-block font-semibold text-sky-700 underline underline-offset-2 hover:text-sky-800">
        Découvrir Figopet
      </a>
      <span className="ml-2 text-xs text-gray-500">(lien affilié)</span>
    </aside>
  );
}
