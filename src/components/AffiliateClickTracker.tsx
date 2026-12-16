'use client';

import { useEffect } from 'react';
import { affiliateTarget } from '@/lib/affiliate-click';

// Compte les clics vers les marchands, sur toutes les pages publiques : un seul écouteur,
// qui couvre aussi les liens écrits dans le HTML des articles.
const ADMIN_PATH = /^\/(?:dashboard|agents|orchestrate|login|blog\/apercu)(?:\/|$)|^\/[a-z-]+-admin(?:\/|$)/;

export default function AffiliateClickTracker() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.type === 'auxclick' && e.button !== 1) return; // clic molette seulement
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || ADMIN_PATH.test(window.location.pathname)) return;
      const sponsored = /\bsponsored\b/.test(a.rel) && a.hostname !== window.location.hostname;
      if (!affiliateTarget(a.href, sponsored)) return;
      // keepalive : la requête part même si la page change
      fetch('/api/affiliate/track', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: window.location.pathname, url: a.href, sponsored }),
      }).catch(() => {});
    };

    document.addEventListener('click', onClick, true);
    document.addEventListener('auxclick', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('auxclick', onClick, true);
    };
  }, []);

  return null;
}
