'use client';

import { useState } from 'react';
import { breedGrammar } from '@/lib/breeds-list';

interface Props { animal: string; slug: string; breedName: string; genre?: string | null }

/** Formulaire "Une question sur cette race ?" : la question nous est transmise, nous cherchons la réponse et l'ajoutons à la fiche. */
export default function BreedQuestionForm({ animal, slug, breedName, genre }: Props) {
  const [question, setQuestion] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // champ piège pour les robots
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setState('sending');
    try {
      const res = await fetch('/api/races/question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ animal, slug, question, email, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? 'Une erreur est survenue. Réessayez.'); setState('idle'); return; }
      setState('done');
    } catch {
      setError('Une erreur est survenue. Réessayez.');
      setState('idle');
    }
  }

  if (state === 'done') {
    return (
      <div className="bg-green-50 border border-green-200 rounded-2xl p-5 text-sm text-gray-900">
        <p className="font-semibold">Merci, votre question a bien été envoyée.</p>
        <p className="mt-1">Nous cherchons la réponse et nous l&apos;ajoutons à la fiche {breedName}. {email ? 'Nous vous écrivons aussi directement.' : ''}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
      <div>
        <h2 className="text-lg font-bold text-gray-900">Une question sur {breedGrammar(breedName, genre).le}{breedName} ?</h2>
        <p className="text-sm text-gray-900 mt-1">Vous n&apos;avez pas trouvé votre réponse ? Posez votre question : nous cherchons l&apos;information et nous l&apos;ajoutons à la fiche.</p>
      </div>
      <label className="block">
        <span className="sr-only">Votre question</span>
        <textarea
          value={question}
          onChange={e => setQuestion(e.target.value)}
          required minLength={10} maxLength={1000} rows={3}
          placeholder="Votre question sur cette race"
          className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </label>
      <label className="block">
        <span className="text-sm text-gray-900">Votre e-mail (facultatif, pour recevoir la réponse)</span>
        <input
          type="email" value={email} onChange={e => setEmail(e.target.value)}
          autoComplete="email" maxLength={200}
          className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
      </label>
      <div aria-hidden="true" className="hidden">
        <label>Ne pas remplir<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></label>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex items-center gap-3">
        <button
          type="submit" disabled={state === 'sending'}
          className="bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors"
        >
          {state === 'sending' ? 'Envoi…' : 'Envoyer ma question'}
        </button>
        <p className="text-xs text-gray-900">Votre e-mail ne sert qu&apos;à vous répondre.</p>
      </div>
    </form>
  );
}
