import type { Metadata } from 'next';
import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/server';
import { isValidReviewEditToken } from '@/lib/review-token';
import ReviewForm from '@/components/reviews/ReviewForm';

// Page privée (lien signé envoyé par email) : jamais indexée
export const metadata: Metadata = {
  title: 'Modifier mon avis',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function ModifierAvisPage({ searchParams }: { searchParams: Promise<{ id?: string; t?: string }> }) {
  const { id = '', t = '' } = await searchParams;
  const valid = /^[0-9a-f-]{36}$/i.test(id) && isValidReviewEditToken(id, t);
  const review = valid
    ? (await createAdminClient().from('reviews').select('id, name, rating, comment').eq('id', id).single()).data
    : null;

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-10">
      <div className="max-w-2xl w-full space-y-4">
        {review ? (
          <>
            <h1 className="text-xl font-bold text-gray-900 text-center">Modifier mon avis</h1>
            <ReviewForm
              defaultName={review.name}
              title="Que pensez-vous de Mes Poilus ?"
              edit={{ id: review.id, token: t, rating: review.rating, comment: review.comment ?? '' }}
            />
          </>
        ) : (
          <div className="text-center space-y-3">
            <h1 className="text-xl font-bold text-gray-900">Lien invalide</h1>
            <p className="text-sm text-gray-600">Ce lien de modification n&apos;est pas valide. Écrivez-nous à <a href="mailto:contact@mespoilus.com" className="text-orange-600 hover:underline">contact@mespoilus.com</a>.</p>
          </div>
        )}
        <Link href="/" className="block text-center text-sm text-gray-400 hover:text-gray-600 transition-colors">Retour à l&apos;accueil</Link>
      </div>
    </div>
  );
}
