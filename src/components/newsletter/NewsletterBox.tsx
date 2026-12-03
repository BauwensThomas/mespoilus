'use client';

import { useState } from 'react';
import { Mail, CheckCircle2, AlertCircle, FileText } from 'lucide-react';
import GuideDownloadButton from '@/components/guides/GuideDownloadButton';

/**
 * Encadré d'inscription à la newsletter en fin d'article et en bas des pages de catégorie
 * (03/12/2026). Avant, le seul formulaire était en bas de l'accueil, que les lecteurs arrivés
 * sur un article ne voient presque jamais (5 abonnés). Propose aussi le guide PDF gratuit de
 * l'animal concerné (le formulaire du guide contient sa propre case "newsletter").
 * La newsletter part réellement chaque vendredi (cron /api/cron/newsletter, vendredi 10 h UTC).
 */
export default function NewsletterBox({
  animalLabel,
  guide,
  source,
  title = 'Vous avez trouvé cet article utile ?',
}: {
  title?: string;
  /** "votre chien", "votre chat"... ou null pour un texte général */
  animalLabel: string | null;
  guide: { id: string; title: string; slug: string } | null;
  /** Origine enregistrée avec l'inscription (ex. "article:slug", "blog:chats") */
  source: string;
}) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    setStatus('loading');
    setErrorMsg('');
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: source.slice(0, 120) }),
      });
      if (res.ok) {
        setStatus('success');
        setEmail('');
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? 'Une erreur est survenue.');
        setStatus('error');
      }
    } catch {
      setErrorMsg('Une erreur est survenue. Veuillez réessayer.');
      setStatus('error');
    }
  }

  return (
    <section id="newsletter" className="not-prose scroll-mt-20 mt-12 rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 p-6 md:p-8 fade-up">
      <div className="flex items-start gap-4">
        <div className="hidden sm:flex p-3 bg-orange-500 rounded-xl text-white flex-shrink-0">
          <Mail size={22} strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-gray-900">{title}</h2>
          <p className="text-gray-700 mt-1.5 leading-relaxed">
            Recevez chaque vendredi nos nouveaux conseils{animalLabel ? ` pour ${animalLabel}` : ''} : santé,
            alimentation, comportement. Un seul email par semaine, gratuit, désinscription en un clic.
          </p>

          {status === 'success' ? (
            <p className="mt-4 flex items-center gap-2 font-semibold text-green-700">
              <CheckCircle2 size={20} strokeWidth={2} />
              Merci, votre inscription est confirmée.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-2.5 max-w-lg">
              <label htmlFor={`nl-${source}`} className="sr-only">Votre adresse email</label>
              <input
                id={`nl-${source}`}
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="votre@email.com"
                spellCheck={false}
                className="flex-1 rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
              />
              <button
                type="submit"
                disabled={status === 'loading'}
                className="rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white hover:bg-orange-500 disabled:opacity-70 transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-orange-300 focus:ring-offset-2"
              >
                {status === 'loading' ? 'Inscription…' : "Je m'inscris"}
              </button>
            </form>
          )}
          {status === 'error' && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-red-600">
              <AlertCircle size={15} /> {errorMsg}
            </p>
          )}

          {guide && (
            <div className="mt-5 pt-5 border-t border-orange-200 flex flex-col sm:flex-row sm:items-center gap-3">
              <p className="flex items-center gap-2 text-sm text-gray-700 flex-1">
                <FileText size={18} className="text-orange-600 flex-shrink-0" strokeWidth={1.75} />
                <span>Gratuit : notre guide PDF <strong>« {guide.title} »</strong></span>
              </p>
              <GuideDownloadButton
                guide={guide}
                label="Télécharger le guide"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-orange-300 bg-white px-4 py-2.5 text-sm font-semibold text-orange-700 hover:bg-orange-100 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
