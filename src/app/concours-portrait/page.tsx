import type { Metadata } from 'next';

// Règlement du concours « Un portrait pour les fêtes » (09/12/2026). Page non indexée et absente du sitemap :
// on y accède uniquement par le lien donné avec le concours.
export const metadata: Metadata = {
  title: 'Règlement du concours « Un portrait pour les fêtes »',
  robots: { index: false, follow: false },
};

const ARTICLES: { titre: string; texte: string }[] = [
  { titre: 'Organisation', texte: "Le concours est organisé par Mes Poilus sur son compte Instagram @mespoilusofficiel, en partenariat avec Mon Animal Fantastique. Il n'est ni organisé, ni sponsorisé, ni géré par Instagram." },
  { titre: 'Dates', texte: 'Du mercredi 9 décembre 2026, à la mise en ligne de la publication, au mercredi 16 décembre 2026 à 23h59 (heure de Bruxelles et de Paris).' },
  { titre: 'Participants', texte: "Le concours est gratuit, sans obligation d'achat, et ouvert aux personnes majeures de tous les pays où ce type de concours est autorisé." },
  { titre: 'Pour participer', texte: 'Aimer la publication du concours, être abonné à @mespoilusofficiel et identifier 3 amis en commentaire. Une seule participation par compte.' },
  { titre: 'Lots', texte: "Deux gagnants reçoivent chacun un portrait personnalisé de leur animal de compagnie (chien, chat ou autre animal), en fichier numérique HD, dans le style de leur choix, réalisé par Mon Animal Fantastique. L'impression n'est pas comprise. Le lot ne peut être ni échangé ni converti en argent." },
  { titre: 'Tirage au sort', texte: 'Les deux gagnants sont tirés au sort et annoncés le jeudi 17 décembre 2026, parmi les participations qui respectent les conditions.' },
  { titre: 'Remise des lots', texte: "Les gagnants sont contactés en message privé par le compte @mespoilusofficiel uniquement. Aucun paiement ne leur sera demandé. Chacun envoie la photo de son animal à contact@mespoilus.com dans les 48 heures. Sans réponse dans ce délai, un nouveau tirage a lieu. Le portrait est envoyé par e-mail environ 48 heures après la réception de la photo." },
  { titre: 'Photos et données personnelles', texte: "Le gagnant envoie une photo qu'il a le droit d'utiliser. Seule la photo est transmise à Mon Animal Fantastique, sans le nom ni les coordonnées du gagnant. Les données reçues servent uniquement à la remise du lot et sont supprimées ensuite." },
  { titre: 'Publication du portrait', texte: "Avec l'accord du gagnant, Mon Animal Fantastique peut publier sur son site le portrait, la photo d'origine et le prénom de l'animal. Cet accord est facultatif : un refus ne change rien au lot." },
  { titre: 'Contact', texte: 'Pour toute question : contact@mespoilus.com.' },
];

export default function ReglementConcoursPage() {
  return (
    <div className="min-h-screen text-gray-900">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold text-gray-900 mt-8 mb-2">Règlement du concours « Un portrait pour les fêtes »</h1>
        <p className="text-gray-600 text-sm mb-12">Concours Instagram @mespoilusofficiel, du 9 au 16 décembre 2026</p>

        <div className="space-y-8 text-gray-700 leading-relaxed">
          {ARTICLES.map((a, i) => (
            <section key={a.titre}>
              <h2 className="text-lg font-semibold text-gray-900 mb-3 pb-2 border-b border-gray-200">{i + 1}. {a.titre}</h2>
              <p className="text-sm">{a.texte}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
