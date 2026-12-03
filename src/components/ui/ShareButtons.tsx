'use client';

import { useEffect, useState } from 'react';
import { Link2, Check, Mail, Share2, MessageCircle } from 'lucide-react';

/**
 * Boutons de partage (03/12/2026) : articles, fiches races, annonces d'adoption.
 * Simples liens vers les pages de partage des réseaux : aucun script tiers chargé (pas de
 * pistage, pas d'impact sur la vitesse ni sur la CSP). Sur mobile, le bouton "Partager"
 * ouvre le menu de partage natif du téléphone (Messenger, Instagram, SMS...).
 */
export default function ShareButtons({
  url,
  title,
  image,
  label = 'Partager',
  className = '',
  commentCount,
}: {
  /** Si défini : bouton "Commenter" qui descend vers #commentaires (articles du blog) */
  commentCount?: number;
  /** URL absolue de la page */
  url: string;
  title: string;
  /** Image absolue, utilisée par Pinterest */
  image?: string | null;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links = [
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}`, icon: <FacebookIcon />, cls: 'hover:bg-[#1877F2] hover:text-white hover:border-[#1877F2]' },
    { name: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`, icon: <WhatsAppIcon />, cls: 'hover:bg-[#25D366] hover:text-white hover:border-[#25D366]' },
    ...(image ? [{ name: 'Pinterest', href: `https://pinterest.com/pin/create/button/?url=${u}&media=${encodeURIComponent(image)}&description=${t}`, icon: <PinterestIcon />, cls: 'hover:bg-[#E60023] hover:text-white hover:border-[#E60023]' }] : []),
    { name: 'Email', href: `mailto:?subject=${t}&body=${encodeURIComponent(`${title}\n\n${url}`)}`, icon: <Mail size={16} strokeWidth={2} />, cls: 'hover:bg-gray-800 hover:text-white hover:border-gray-800' },
  ];

  // Compte le clic (page + réseau) pour l'admin /partages-admin. keepalive : la requête part
  // même si l'onglet du réseau s'ouvre ou si la page change.
  function track(network: string) {
    try {
      const path = new URL(url).pathname;
      fetch('/api/share/track', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, network }),
      }).catch(() => {});
    } catch { /* URL invalide */ }
  }

  async function copy() {
    track('copie');
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* presse-papiers refusé par le navigateur */ }
  }

  async function nativeShare() {
    track('natif');
    try { await navigator.share({ title, url }); } catch { /* partage annulé */ }
  }

  const btn = 'inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-gray-700 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-orange-300';

  return (
    <div className={`not-prose flex flex-wrap items-center gap-2 ${className}`}>
      {commentCount !== undefined && (
        // Beaucoup de lecteurs ne vont pas jusqu'en bas : accès direct aux commentaires
        <a href="#commentaires" className={`${btn} border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-600 hover:text-white hover:border-orange-600 mr-2`}>
          <MessageCircle size={16} strokeWidth={2} />
          <span>{commentCount > 0 ? `${commentCount} commentaire${commentCount > 1 ? 's' : ''}` : 'Commenter'}</span>
        </a>
      )}
      <span className="text-sm font-semibold text-gray-700 mr-1">{label}</span>
      {canNativeShare && (
        <button type="button" onClick={nativeShare} className={`${btn} hover:bg-orange-600 hover:text-white hover:border-orange-600`} aria-label="Partager avec une application">
          <Share2 size={16} strokeWidth={2} /> <span>Partager</span>
        </button>
      )}
      {links.map(l => (
        <a key={l.name} href={l.href} target={l.name === 'Email' ? undefined : '_blank'} rel="noopener noreferrer nofollow"
          onClick={() => track(l.name.toLowerCase())}
          className={`${btn} ${l.cls}`} aria-label={`Partager sur ${l.name}`} title={`Partager sur ${l.name}`}>
          {l.icon}<span className="hidden sm:inline">{l.name}</span>
        </a>
      ))}
      <button type="button" onClick={copy} className={`${btn} hover:bg-gray-100`} aria-label="Copier le lien">
        {copied ? <Check size={16} strokeWidth={2} className="text-green-600" /> : <Link2 size={16} strokeWidth={2} />}
        <span className="hidden sm:inline">{copied ? 'Lien copié' : 'Copier le lien'}</span>
      </button>
    </div>
  );
}

function FacebookIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.31-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.49-8.41" />
    </svg>
  );
}

function PinterestIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.02 0C5.4 0 .03 5.37.03 11.99c0 5.08 3.16 9.42 7.62 11.17-.1-.95-.2-2.4.04-3.44.22-.94 1.4-5.96 1.4-5.96s-.36-.72-.36-1.78c0-1.66.97-2.9 2.17-2.9 1.02 0 1.52.77 1.52 1.69 0 1.03-.66 2.57-1 4-.28 1.19.6 2.17 1.78 2.17 2.13 0 3.77-2.25 3.77-5.49 0-2.87-2.06-4.88-5.01-4.88-3.41 0-5.41 2.56-5.41 5.2 0 1.03.39 2.14.89 2.74.1.12.11.22.08.34l-.33 1.36c-.05.22-.18.27-.4.16-1.5-.7-2.43-2.89-2.43-4.65 0-3.78 2.75-7.26 7.92-7.26 4.16 0 7.39 2.97 7.39 6.92 0 4.13-2.6 7.46-6.22 7.46-1.21 0-2.36-.63-2.75-1.38l-.75 2.85c-.27 1.04-1 2.35-1.49 3.15A12 12 0 0 0 24 11.99C24 5.37 18.64 0 12.02 0" />
    </svg>
  );
}
