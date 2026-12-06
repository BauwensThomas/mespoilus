'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import StarRatingInput from './StarRatingInput';

/**
 * defaultName / source / title : utilisés après une adoption (page /adoption/supprimer, 03/12/2026)
 * pour pré-remplir le prénom et marquer l'avis comme venant d'une adoption. Sans redirection dans ce cas.
 * edit : modification d'un avis existant via le lien signé /avis/modifier (06/12/2026).
 * Commentaire obligatoire quelle que soit la note : un avis général sur Mes Poilus, pas sur l'issue
 * de l'adoption (décision de Thomas, 06/12/2026).
 */
type EditInfo = { id: string; token: string; rating: number; comment: string };

export default function ReviewForm({ defaultName = '', source = 'site', title = 'Laisser un avis', edit }: { defaultName?: string; source?: 'site' | 'adoption'; title?: string; edit?: EditInfo } = {}) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [rating, setRating] = useState(edit?.rating ?? 0);
  const [comment, setComment] = useState(edit?.comment ?? '');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || name.trim().length < 2) {
      setError("Merci d'indiquer votre prénom.");
      return;
    }
    if (rating < 1) {
      setError('Merci de choisir une note.');
      return;
    }
    if (comment.trim().length < 5) {
      setError("Merci d'écrire quelques mots sur Mes Poilus avec votre note.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch(edit ? '/api/reviews/update' : '/api/reviews/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          edit
            ? { id: edit.id, token: edit.token, name: name.trim(), rating, comment: comment.trim() }
            : { name: name.trim(), rating, comment: comment.trim(), source },
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Erreur, réessayez plus tard.');
        setSending(false);
        return;
      }
      setSent(true);
      if (source === 'site' && !edit) setTimeout(() => router.push('/?avis=merci'), 1200);
    } catch {
      setError('Erreur réseau, réessayez plus tard.');
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-2xl p-4 text-center">
        <p className="text-green-700 font-medium">
          {edit ? 'Merci, votre avis a bien été modifié. Il sera visible après validation.' : 'Merci pour votre avis ! Il sera visible après validation.'}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 space-y-3">
      <div>
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Votre avis porte sur le site Mes Poilus (conseils, annonces, facilité d&apos;utilisation), pas sur l&apos;issue de l&apos;adoption.
        </p>
      </div>

      <div>
        <label htmlFor="review-name" className="block text-sm font-medium text-gray-700 mb-0.5">Prénom</label>
        <input
          id="review-name"
          name="name"
          type="text"
          autoComplete="given-name"
          value={name}
          onChange={e => setName(e.target.value)}
          maxLength={60}
          required
          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
        />
      </div>

      <div>
        <p className="block text-sm font-medium text-gray-700 mb-0.5">Note</p>
        <StarRatingInput value={rating} onChange={setRating} />
      </div>

      <div>
        <label htmlFor="review-comment" className="block text-sm font-medium text-gray-700 mb-0.5">
          Votre avis sur Mes Poilus
        </label>
        <textarea
          id="review-comment"
          name="comment"
          value={comment}
          onChange={e => setComment(e.target.value.slice(0, 150))}
          maxLength={150}
          rows={2}
          required
          placeholder="Ce que vous avez pensé du site, en quelques mots"
          className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-orange-300"
        />
        <p className="text-xs text-gray-400 mt-0.5 text-right">{comment.length}/150</p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={sending}
        className="w-full sm:w-auto px-6 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold transition-colors disabled:opacity-60"
      >
        {sending ? 'Envoi...' : edit ? 'Modifier mon avis' : 'Envoyer mon avis'}
      </button>
    </form>
  );
}
