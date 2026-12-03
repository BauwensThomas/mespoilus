'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link2, Check, Mail, Share2, MessageCircle, ChevronDown, MoreHorizontal, X } from 'lucide-react';

/**
 * Boutons "Commenter" + "Partager" (03/12/2026) : articles, fiches races, annonces d'adoption.
 * "Partager" ouvre un menu (même comportement sur ordinateur et mobile, demande de Thomas) :
 * Facebook, WhatsApp, Pinterest (si image), Instagram, email, copier le lien, et sur téléphone
 * "Plus d'options" (menu de partage natif : Messenger, SMS...). Simples liens vers les pages de
 * partage des réseaux : aucun script tiers (pas de pistage, pas d'impact sur la vitesse ni la CSP).
 * Instagram n'a pas de lien de partage web : sur téléphone, menu natif (Instagram y apparaît) ;
 * sur ordinateur, le lien est copié avec un message pour le coller dans une story ou un message.
 */
export default function ShareButtons({
  url,
  title,
  image,
  label,
  className = '',
  commentCount,
  compact = false,
}: {
  /** Bouton icône seul (cartes de liste, ex. guides) */
  compact?: boolean;
  /** URL absolue de la page */
  url: string;
  title: string;
  /** Image absolue, utilisée par Pinterest */
  image?: string | null;
  /** Phrase facultative affichée avant les boutons */
  label?: string;
  className?: string;
  /** Si défini : bouton "Commenter" qui descend vers #commentaires (articles du blog) */
  commentCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
    // Téléphone (< 640 px) : panneau en bas de l'écran au lieu du menu déroulant, qui sortait de l'écran
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Panneau mobile ouvert : la page derrière ne défile plus
  useEffect(() => {
    if (!open || !isMobile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open, isMobile]);

  // Fermeture du menu : clic à côté ou touche Échap (le panneau mobile est rendu hors du
  // composant : un clic dedans ne doit pas le fermer)
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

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

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  }

  async function copyLink(network: 'copie' | 'instagram') {
    track(network);
    try {
      await navigator.clipboard.writeText(url);
      flash(network === 'instagram'
        ? 'Lien copié : collez-le dans votre story ou un message Instagram.'
        : 'Lien copié.');
    } catch {
      flash('Copie impossible : sélectionnez l\'adresse dans la barre du navigateur.');
    }
    setOpen(false);
  }

  async function nativeShare(network: 'natif' | 'instagram') {
    track(network);
    setOpen(false);
    try { await navigator.share({ title, url }); } catch { /* partage annulé */ }
  }

  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links = [
    { id: 'facebook', name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}`, icon: <FacebookIcon />, color: 'text-[#1877F2]' },
    { id: 'whatsapp', name: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`, icon: <WhatsAppIcon />, color: 'text-[#25D366]' },
    ...(image ? [{ id: 'pinterest', name: 'Pinterest', href: `https://pinterest.com/pin/create/button/?url=${u}&media=${encodeURIComponent(image)}&description=${t}`, icon: <PinterestIcon />, color: 'text-[#E60023]' }] : []),
  ];

  const item = 'flex w-full items-center gap-3 px-3 py-2.5 text-sm text-gray-800 rounded-lg hover:bg-orange-50 focus:bg-orange-50 focus:outline-none text-left';
  // Contenu du menu, partagé entre le menu déroulant (ordinateur) et le panneau du bas (téléphone)
  const menuItems = (
    <>
          {links.map(l => (
            <a key={l.id} role="menuitem" href={l.href} target="_blank" rel="noopener noreferrer nofollow"
              onClick={() => { track(l.id); setOpen(false); }} className={item}>
              <span className={l.color}>{l.icon}</span>{l.name}
            </a>
          ))}
          <button type="button" role="menuitem" className={item}
            onClick={() => (canNativeShare ? nativeShare('instagram') : copyLink('instagram'))}>
            <span className="text-[#E1306C]"><InstagramIcon /></span>Instagram
          </button>
          <a role="menuitem" href={`mailto:?subject=${t}&body=${encodeURIComponent(`${title}\n\n${url}`)}`}
            onClick={() => { track('email'); setOpen(false); }} className={item}>
            <Mail size={16} strokeWidth={2} className="text-gray-600" />Email
          </a>
          <button type="button" role="menuitem" onClick={() => copyLink('copie')} className={item}>
            <Link2 size={16} strokeWidth={2} className="text-gray-600" />Copier le lien
          </button>
          {canNativeShare && (
            <button type="button" role="menuitem" onClick={() => nativeShare('natif')} className={`${item} border-t border-gray-100 mt-1 pt-3`}>
              <MoreHorizontal size={16} strokeWidth={2} className="text-gray-600" />Plus d&apos;options
            </button>
          )}
    </>
  );

  const btn = 'inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-orange-300';

  return (
    <div ref={rootRef} className={`not-prose relative flex flex-wrap items-center gap-2 ${className}`}>
      {/* Phrase sur sa propre ligne, boutons en dessous (demande de Thomas : la phrase se coupait mal) */}
      {label && <p className={`basis-full text-sm font-semibold text-gray-700 ${className.includes("justify-center") ? "text-center" : ""}`}>{label}</p>}

      {commentCount !== undefined && (
        // Beaucoup de lecteurs ne vont pas jusqu'en bas : accès direct aux commentaires
        <a href="#commentaires" className={`${btn} border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-600 hover:text-white hover:border-orange-600`}>
          <MessageCircle size={16} strokeWidth={2} />
          <span>{commentCount > 0 ? `${commentCount} commentaire${commentCount > 1 ? 's' : ''}` : 'Commenter'}</span>
        </a>
      )}

      <div className="relative">
        <button type="button" onClick={() => setOpen(v => !v)} aria-haspopup="menu" aria-expanded={open}
          aria-label={compact ? `Partager : ${title}` : undefined} title={compact ? 'Partager' : undefined}
          className={`${btn} ${compact ? 'h-8 px-2.5' : ''} border-gray-200 bg-white text-gray-700 hover:border-orange-500 hover:text-orange-700 ${open ? 'border-orange-500 text-orange-700' : ''}`}>
          <Share2 size={compact ? 14 : 16} strokeWidth={2} />
          {!compact && <span>Partager</span>}
          {!compact && <ChevronDown size={14} strokeWidth={2} className={`transition-transform ${open ? 'rotate-180' : ''}`} />}
        </button>

        {open && !isMobile && (
          // Ordinateur : menu déroulant. Version compacte (cartes) : ouvert vers le haut et aligné
          // à droite, pour rester au-dessus de la carte suivante
          <div ref={menuRef} role="menu" className={`absolute z-50 w-60 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl ${compact ? 'right-0 bottom-full mb-2' : 'left-0 top-full mt-2'}`}>
            {menuItems}
          </div>
        )}
        {open && isMobile && typeof document !== 'undefined' && createPortal(
          // Téléphone : fenêtre centrée au-dessus de tout (z-[200] > boutons flottants Refuge /
          // Vétérinaire en z-50), rendue dans <body> : aucune carte ne peut la couper (demande de Thomas)
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
            <div ref={menuRef} role="dialog" aria-modal="true" aria-label="Partager" onClick={e => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-3 shadow-2xl">
              <div className="flex items-start gap-2 px-3 pt-1 pb-2">
                <p className="flex-1 text-sm font-semibold leading-snug text-gray-900 line-clamp-2">Partager : {title.replace(/ \| Mes Poilus$/, '')}</p>
                <button type="button" onClick={() => setOpen(false)} aria-label="Fermer"
                  className="-mr-1 -mt-1 rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800">
                  <X size={18} strokeWidth={2} />
                </button>
              </div>
              <div role="menu">{menuItems}</div>
            </div>
          </div>,
          document.body,
        )}
      </div>

      {notice && isMobile && typeof document !== 'undefined' && createPortal(
        // Téléphone : bandeau en bas de l'écran (toujours visible, quelle que soit la place autour du bouton)
        <div role="status" className="fixed inset-x-3 bottom-4 z-[200] flex items-start gap-2 rounded-xl border border-green-200 bg-white px-4 py-3 text-sm text-green-700 shadow-2xl">
          <Check size={18} strokeWidth={2} className="flex-shrink-0" /> {notice}
        </div>,
        document.body,
      )}
      {notice && !isMobile && (
        <span role="status" className={compact ? "absolute right-0 bottom-full mb-2 z-50 w-60 flex items-start gap-1.5 rounded-lg border border-green-200 bg-white px-3 py-2 text-xs text-green-700 shadow-lg" : "inline-flex items-center gap-1.5 text-sm text-green-700"}>
          <Check size={16} strokeWidth={2} /> {notice}
        </span>
      )}
    </div>
  );
}

function InstagramIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.7 3.7 0 0 1-1.38-.9 3.7 3.7 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.42 2.17 8.8 2.16 12 2.16M12 0C8.74 0 8.33.01 7.05.07 5.78.13 4.9.33 4.14.63a5.9 5.9 0 0 0-2.13 1.38A5.9 5.9 0 0 0 .63 4.14C.33 4.9.13 5.78.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.06 1.27.26 2.15.56 2.91.31.79.72 1.46 1.38 2.13a5.9 5.9 0 0 0 2.13 1.38c.76.3 1.64.5 2.91.56C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c1.27-.06 2.15-.26 2.91-.56a5.9 5.9 0 0 0 2.13-1.38 5.9 5.9 0 0 0 1.38-2.13c.3-.76.5-1.64.56-2.91.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.06-1.27-.26-2.15-.56-2.91a5.9 5.9 0 0 0-1.38-2.13A5.9 5.9 0 0 0 19.86.63C19.1.33 18.22.13 16.95.07 15.67.01 15.26 0 12 0m0 5.84a6.16 6.16 0 1 0 0 12.32 6.16 6.16 0 0 0 0-12.32M12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8m6.4-11.85a1.44 1.44 0 1 0 0 2.88 1.44 1.44 0 0 0 0-2.88" />
    </svg>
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
