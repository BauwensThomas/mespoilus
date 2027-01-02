'use client';
import { copyrightYears } from '@/lib/copyright';

import { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import Sidebar from './Sidebar';
import PublicHeader from './PublicHeader';
import VetFinderPanel from '@/components/vet/VetFinderPanel';
import RefugeFinderPanel from '@/components/refuge/RefugeFinderPanel';
import { getFlagUrl } from '@/lib/partenaires';
import clsx from 'clsx';
import AnimalDayPopup from '@/components/ui/AnimalDayPopup';
import Link from 'next/link';

interface DbPartenaire {
  id: string; nom: string; description: string | null; logo_url: string | null;
  url: string | null; urls_by_country: Record<string, string> | null;
  tag: string | null; tag_bg: string; tag_text: string; pays: string[];
  display_mode?: string;
}

const ADMIN_PREFIXES = ['/dashboard', '/agents', '/orchestrate', '/adoption-admin', '/produits-admin', '/guides-admin', '/races-admin', '/blog-admin', '/boutique-v2-admin', '/partenaires-admin', '/outreach-admin', '/grille-admin', '/abonnes-admin', '/avis-admin', '/questions-admin', '/qrcode-admin', '/seo-admin', '/partages-admin', '/clics-marchands-admin', '/stats-pages-admin', '/sante-admin'];

function PartenairesBandeau() {
  const [partenaires, setPartenaires] = useState<DbPartenaire[]>([]);
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const [showPicker, setShowPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch('/api/partenaires?bandeau=1').then(r => r.json()).then(setPartenaires).catch(() => {});
  }, []);

  useEffect(() => {
    if (!showPicker) return;
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setShowPicker(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showPicker]);

  useEffect(() => {
    if (partenaires.length <= 1) return;
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setIndex(i => (i + 1) % partenaires.length);
        setVisible(true);
        setShowPicker(false);
      }, 400);
    }, 15000);
    return () => clearInterval(interval);
  }, [partenaires.length]);

  const partenaire = partenaires[index];
  if (!partenaire) return null;

  const hasCountryPicker = !!partenaire.urls_by_country;

  const innerContent = (
    <>
      <span className="text-gray-400 text-[10px] uppercase tracking-wider font-semibold shrink-0">Partenaire</span>
      <span className="w-px h-3 bg-gray-200 shrink-0" />
      {partenaire.logo_url && partenaire.display_mode !== 'image' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={partenaire.logo_url} alt={partenaire.nom} className="h-5 object-contain shrink-0" />
      ) : (
        <span className="font-bold text-gray-900 shrink-0">{partenaire.nom}</span>
      )}
      {(partenaire.pays ?? []).map(code => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={code} src={getFlagUrl(code)} alt={code} width={18} height={13} style={{ objectFit: 'cover' }} className="rounded-[2px] border border-gray-200 shrink-0" />
      ))}
      {partenaire.tag && (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0" style={{ backgroundColor: partenaire.tag_bg ?? '#f3f4f6', color: partenaire.tag_text ?? '#374151' }}>
          {partenaire.tag}
        </span>
      )}
      <span className="w-px h-3 bg-gray-200 shrink-0" />
      {partenaire.description && (
        <span className="text-gray-500 truncate flex-1 min-w-0">{partenaire.description}</span>
      )}
    </>
  );

  const innerClass = "max-w-7xl w-full mx-auto px-6 h-9 flex items-center gap-2.5 text-xs text-gray-600 hover:text-orange-600 transition-colors";

  return (
    <div className="sticky top-20 z-30 bg-white/95 backdrop-blur border-b border-gray-100 hidden md:block w-full">
      <div className="flex items-center w-full relative" ref={pickerRef}>
        <a
          href={hasCountryPicker ? '#' : (partenaire.url ?? '#')}
          target={hasCountryPicker ? undefined : '_blank'}
          rel={hasCountryPicker ? undefined : 'noopener noreferrer sponsored'}
          onClick={hasCountryPicker ? (e) => { e.preventDefault(); setShowPicker(v => !v); } : undefined}
          style={{ opacity: visible ? 1 : 0, transition: 'opacity 0.4s ease' }}
          className={innerClass + (hasCountryPicker ? ' cursor-pointer' : '')}
        >
          {innerContent}
        </a>

        {showPicker && (
          <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 flex z-50">
            {Object.entries(partenaire.urls_by_country!).map(([code, url]) => (
              <a
                key={code}
                href={url}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={() => setShowPicker(false)}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-orange-600 transition-colors"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getFlagUrl(code)} alt={code} width={20} height={15} style={{ objectFit: 'cover' }} className="rounded-[2px] border border-gray-200 shrink-0" />
                {code === 'FR' ? 'France' : code === 'BE' ? 'Belgique' : code}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function LayoutShell({ children, pendingCount = 0, grilleVisible = false }: { children: React.ReactNode; pendingCount?: number; grilleVisible?: boolean }) {
  const pathname = usePathname();
  const isAdmin = ADMIN_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'));
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  if (isAdmin) {
    return (
      <div className="h-screen flex bg-white text-gray-900">
        <Sidebar isOpen={sidebarOpen} onToggle={() => setSidebarOpen(v => !v)} initialPendingCount={pendingCount} />
        <main className={clsx('flex-1 h-screen overflow-auto bg-gray-50 transition-all duration-300', sidebarOpen ? 'ml-64' : 'ml-0')}>
          {children}
        </main>
      </div>
    );
  }

  const isBoutique = pathname.startsWith('/boutique');
  const isHome = pathname === '/';
  // Pages avec leur propre barre de liens en bas : pas de pied de page commun (confirmé par Thomas le 04/12/2026)
  const hasOwnFooter = ['/a-propos', '/mentions-legales', '/politique-confidentialite', '/cgu', '/cgv', '/cookies', '/presse'].includes(pathname);

  return (
    <>
      <PublicHeader grilleVisible={grilleVisible} />
      <PartenairesBandeau />
      {/* Largeur unifiée = celle de la boutique (max-w-screen-2xl), sauf l'accueil
          et la boutique (référence, déjà à cette largeur). Sans effet sous 1536px
          → mobile/tablette/laptop inchangés. */}
      <main className={(isHome || isBoutique) ? undefined : 'mx-auto w-full max-w-screen-2xl'}>{children}</main>
      {!isBoutique && <RefugeFinderPanel />}
      {!isBoutique && <VetFinderPanel />}
      <AnimalDayPopup />
      {/* Pied de page commun, sauf accueil (masqué aussi en CSS via data-home, voir globals.css) et pages légales. */}
      {!isHome && !hasOwnFooter && (
        <footer data-common-footer className="mt-16 border-t border-gray-100 bg-white">
          {/* Boutique : mention des liens affiliés sur une ligne en haut du pied de page (04/12/2026), au lieu d'une bande fixe */}
          {isBoutique && (
            <p className="max-w-screen-2xl mx-auto px-6 pt-4 -mb-4 text-xs text-gray-900 text-center">
              Les liens présents sur cette page sont des liens affiliés. Mes Poilus peut percevoir une commission si vous effectuez un achat, sans surcoût pour vous.
            </p>
          )}
          <div className="max-w-screen-2xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-900">
            <p suppressHydrationWarning>&copy; {copyrightYears()} Mes Poilus, média animalier francophone</p>
            <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2">
              <Link href="/a-propos" className="hover:text-orange-600 transition-colors">À propos</Link>
              <Link href="/blog" className="hover:text-orange-600 transition-colors">Blog</Link>
              <Link href="/guides" className="hover:text-orange-600 transition-colors">Guides</Link>
              <Link href="/races" className="hover:text-orange-600 transition-colors">Races</Link>
              <Link href="/outils" className="hover:text-orange-600 transition-colors">Outils</Link>
              <Link href="/adoption" className="hover:text-orange-600 transition-colors">Adoption</Link>
              <Link href="/boutique" className="hover:text-orange-600 transition-colors">Boutique</Link>
              <Link href="/avis" className="hover:text-orange-600 transition-colors">Avis</Link>
              <Link href="/presse" className="hover:text-orange-600 transition-colors">Presse</Link>
              <Link href="/politique-confidentialite" className="hover:text-orange-600 transition-colors">Confidentialité</Link>
              <Link href="/mentions-legales" className="hover:text-orange-600 transition-colors">Mentions légales</Link>
              <Link href="/cgu" className="hover:text-orange-600 transition-colors">CGU</Link>
              <Link href="/cookies" className="hover:text-orange-600 transition-colors">Cookies</Link>
              <a href="mailto:contact@mespoilus.com" className="hover:text-orange-600 transition-colors">Contact</a>
              {/* Réseaux sociaux (Pinterest ajouté le 04/12/2026) */}
              <a href="https://www.instagram.com/mespoilusofficiel" target="_blank" rel="noopener noreferrer" className="hover:text-orange-600 transition-colors">Instagram</a>
              <a href="https://www.facebook.com/profile.php?id=61589487954538" target="_blank" rel="noopener noreferrer" className="hover:text-orange-600 transition-colors">Facebook</a>
              <a href="https://www.pinterest.com/mespoilus_officiel/" target="_blank" rel="noopener noreferrer" className="hover:text-orange-600 transition-colors">Pinterest</a>
            </nav>
          </div>
        </footer>
      )}
    </>
  );
}
