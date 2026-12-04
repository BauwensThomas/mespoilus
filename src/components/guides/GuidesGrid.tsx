'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { FileText, Download, Search, X } from 'lucide-react';
import type { PdfGuide } from '@/lib/guides';
import { CATEGORY_CONFIG } from '@/lib/guides';
import GuideDownloadModal from '@/components/guides/GuideDownloadModal';
import ShareButtons from '@/components/ui/ShareButtons';

interface GuidesGridProps {
  guides: PdfGuide[];
}

// Ordre d'affichage des filtres par animal
const CATEGORY_ORDER = ['chiens', 'chats', 'oiseaux', 'rongeurs', 'reptiles', 'general'];
// Recherche insensible aux accents et à la casse
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export default function GuidesGrid({ guides }: GuidesGridProps) {
  const [activeGuide, setActiveGuide] = useState<PdfGuide | null>(null);
  // Filtre par animal et recherche par texte (04/12/2026)
  const [category, setCategory] = useState<string>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const g of guides) c[g.category] = (c[g.category] ?? 0) + 1;
    return c;
  }, [guides]);
  const categories = CATEGORY_ORDER.filter(c => counts[c]);

  const filtered = useMemo(() => {
    const words = norm(query).split(/s+/).filter(Boolean);
    return guides.filter(g =>
      (category === 'all' || g.category === category) &&
      words.every(w => norm(`${g.title} ${g.description} ${CATEGORY_CONFIG[g.category]?.label ?? ''}`).includes(w)),
    );
  }, [guides, category, query]);

  const pill = (active: boolean) =>
    `inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border transition-colors ${active ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-gray-700 border-gray-300 hover:border-orange-500 hover:text-orange-600'}`;

  return (
    <>
      {/* Filtres et recherche */}
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par animal">
          <button type="button" onClick={() => setCategory('all')} className={pill(category === 'all')} aria-pressed={category === 'all'}>
            Tous <span className="text-xs opacity-80">({guides.length})</span>
          </button>
          {categories.map(c => {
            const cfg = CATEGORY_CONFIG[c] ?? CATEGORY_CONFIG['general'];
            const CIcon = cfg.icon;
            return (
              <button key={c} type="button" onClick={() => setCategory(c)} className={pill(category === c)} aria-pressed={category === c}>
                <CIcon size={15} strokeWidth={1.75} /> {cfg.label} <span className="text-xs opacity-80">({counts[c]})</span>
              </button>
            );
          })}
        </div>
        <div className="relative md:w-72">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          <label htmlFor="guides-search" className="sr-only">Rechercher un guide</label>
          <input id="guides-search" type="search" value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Rechercher un guide..."
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-8 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200" />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700"><X size={14} /></button>
          )}
        </div>
      </div>

      {filtered.length === 0 && (
        <div className="rounded-2xl border border-orange-100 bg-orange-50 py-12 text-center">
          <p className="font-medium text-gray-700">Aucun guide ne correspond à votre recherche.</p>
          <button type="button" onClick={() => { setQuery(''); setCategory('all'); }} className="mt-2 text-sm font-semibold text-orange-700 hover:underline">Voir tous les guides</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 stagger-container">
        {filtered.map((guide, idx) => {
          const cfg = CATEGORY_CONFIG[guide.category] ?? CATEGORY_CONFIG['general'];
          const Icon = cfg.icon;

          return (
            <div
              key={guide.id}
              className="stagger-child bg-white border border-gray-200 rounded-2xl p-6 flex flex-col gap-4 hover:shadow-xl hover:-translate-y-1 hover:border-orange-300 transition-all duration-300 group"
              style={{ transitionDelay: `${idx * 0.05}s` }}
            >
              {/* Category badge */}
              <div className="flex items-center gap-2 fade-up">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${cfg.badge} hover:scale-105 transition-transform duration-200`}>
                  <Icon size={13} strokeWidth={2} />
                  {cfg.label}
                </span>
              </div>

              {/* Title & description */}
              <div className="flex-1">
                <Link
                  href={`/guides/${guide.slug}`}
                  className="text-base font-bold text-gray-900 hover:text-orange-600 transition-colors leading-snug block mb-2"
                >
                  {guide.title}
                </Link>
                <p className="text-sm text-gray-500 leading-relaxed line-clamp-3">
                  {guide.description}
                </p>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                <div className="flex items-center gap-1.5 text-xs text-gray-700">
                  <FileText size={13} strokeWidth={1.5} />
                  <span>{guide.pages_count} page{guide.pages_count > 1 ? 's' : ''}</span>
                </div>
                <div className="flex items-center gap-2">
                {/* Partager à côté de Télécharger (demande de Thomas 03/12/2026) */}
                <ShareButtons compact url={`https://www.mespoilus.com/guides/${guide.slug}`} title={`${guide.title} : guide PDF gratuit | Mes Poilus`} />
                <button
                  onClick={() => setActiveGuide(guide)}
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-orange-600 to-orange-500 hover:from-orange-700 hover:to-orange-600 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 hover:scale-105 shadow-md"
                  aria-label={`Télécharger le guide : ${guide.title}`}
                >
                  <Download size={13} strokeWidth={2} />
                  Télécharger gratuitement
                </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {activeGuide && (
        <GuideDownloadModal
          guide={{ id: activeGuide.id, title: activeGuide.title, slug: activeGuide.slug }}
          onClose={() => setActiveGuide(null)}
        />
      )}
    </>
  );
}