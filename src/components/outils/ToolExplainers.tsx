import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Sections "Comment ça marche" des outils (29/11/2026) : méthode réelle de chaque outil (reprise
 * de son code), ses limites et des ressources. Demandé pour la demande AdSense ("contenu à faible
 * valeur") : un outil sans explication ressemble à une page vide pour Google.
 */
function Explainer({ title, children }: { title: string; children: ReactNode }) {
  return (
    // Même largeur que les cartes de l'outil au-dessus (conteneur max-w-6xl de la page, demande de Thomas 03/12/2026)
    <section className="mt-12 w-full bg-white border border-gray-200 rounded-2xl p-6 md:p-8 space-y-5 text-[15px] leading-relaxed text-gray-700">
      <h2 className="text-xl font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}
const H = ({ children }: { children: ReactNode }) => <h3 className="font-semibold text-gray-900 pt-1">{children}</h3>;
const A = ({ href, children }: { href: string; children: ReactNode }) =>
  href.startsWith('http')
    ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-orange-600 hover:underline">{children}</a>
    : <Link href={href} className="text-orange-600 hover:underline">{children}</Link>;

export function NutritionExplainer() {
  return (
    <Explainer title="Comment fonctionne ce calculateur ?">
      <p>Le calcul suit la méthode couramment utilisée par les vétérinaires pour estimer les besoins énergétiques d&apos;un chien ou d&apos;un chat, en deux étapes.</p>
      <H>1. Le besoin énergétique au repos</H>
      <p>C&apos;est l&apos;énergie dont l&apos;animal a besoin pour vivre, sans activité. Il se calcule à partir du poids : <strong>70 × poids (en kg) puissance 0,75</strong>, en kilocalories par jour. La puissance 0,75 tient compte du fait qu&apos;un petit animal dépense proportionnellement plus d&apos;énergie qu&apos;un grand.</p>
      <H>2. Le besoin selon le mode de vie</H>
      <p>Ce besoin au repos est ensuite multiplié par un coefficient qui dépend du profil de l&apos;animal. Ceux utilisés ici :</p>
      <ul className="list-disc pl-6 space-y-1">
        <li>chien adulte : 1,6 s&apos;il n&apos;est pas stérilisé, 1,4 s&apos;il l&apos;est, auxquels s&apos;ajoutent 0,2 pour une activité normale et 0,4 pour un chien actif ;</li>
        <li>chat adulte : 1,4 s&apos;il n&apos;est pas stérilisé, 1,2 s&apos;il l&apos;est, avec le même ajout selon l&apos;activité ;</li>
        <li>chiot : 3,0 ; chaton : 2,5 ;</li>
        <li>chien senior : 1,4, ou 1,2 s&apos;il est stérilisé ; chat senior : 1,1.</li>
      </ul>
      <H>3. La conversion en grammes</H>
      <p>Les calories obtenues sont divisées par la valeur énergétique de l&apos;aliment, indiquée en kcal pour 100 g sur l&apos;emballage. Les valeurs préremplies sont des moyennes (environ 350 à 370 kcal pour 100 g de croquettes, 85 à 90 pour la pâtée) : remplacez-les par celles de votre marque pour un résultat plus juste. En alimentation mixte, la moitié des calories vient des croquettes et l&apos;autre de la pâtée.</p>
      <H>Les limites de ce calcul</H>
      <ul className="list-disc pl-6 space-y-1">
        <li>C&apos;est une <strong>estimation de départ</strong> : deux animaux du même poids peuvent avoir des besoins assez différents.</li>
        <li>Pour un animal en surpoids, le calcul doit partir de son <strong>poids idéal</strong>, à définir avec votre vétérinaire.</li>
        <li>Les besoins d&apos;un chiot ou d&apos;un chaton évoluent vite avec l&apos;âge : suivez aussi les recommandations de l&apos;emballage et de votre vétérinaire.</li>
        <li>Il ne convient pas aux femelles gestantes ou allaitantes, ni aux animaux malades ou nourris avec un aliment vétérinaire.</li>
      </ul>
      <p>Le meilleur indicateur reste la silhouette : pesez votre animal toutes les deux à quatre semaines et ajustez la ration. Pour aller plus loin, l&apos;association mondiale des vétérinaires pour animaux de compagnie, la <A href="https://www.wsava.org/">WSAVA</A>, publie des ressources sur la nutrition du chien et du chat, et notre blog propose des conseils pour <A href="/blog/meilleur-aliment-chien-2026-croquettes-patees-repas-frais">bien choisir l&apos;aliment de votre chien</A>.</p>
    </Explainer>
  );
}

export function AgeExplainer() {
  return (
    <Explainer title="Comment est calculé l'âge en années humaines ?">
      <p>La célèbre règle « une année de chien égale sept années humaines » est fausse : un chien ou un chat vieillit très vite pendant ses deux premières années, puis plus lentement. Ce calculateur utilise des repères simplifiés, différents selon l&apos;espèce.</p>
      <H>Chiens</H>
      <p>La première année correspond à environ 15 ans humains, la deuxième à 24 ans. Ensuite, chaque année compte pour 4 ans (petit chien de moins de 10 kg), 5 ans (moyen), 6 ans (grand) ou 7 ans (géant, plus de 45 kg). Cette différence reflète une réalité bien connue : les grands chiens vieillissent plus vite et vivent en moyenne moins longtemps que les petits.</p>
      <H>Chats</H>
      <p>Même départ que le chien (15 ans humains à un an, 24 ans à deux ans), puis 4 ans par année supplémentaire.</p>
      <H>Oiseaux, rongeurs et reptiles</H>
      <p>Le calculateur applique un multiplicateur simple : 5 pour les oiseaux, 12 pour les rongeurs, 4 pour les reptiles. Ce n&apos;est qu&apos;un ordre de grandeur : dans ces groupes, l&apos;espérance de vie varie énormément d&apos;une espèce à l&apos;autre. Un hamster vit environ deux à trois ans, un lapin souvent huit à douze ans ; une perruche ondulée vit quelques années, un grand perroquet plusieurs décennies ; certaines tortues dépassent largement cinquante ans.</p>
      <H>Les limites de ce calcul</H>
      <p>Il n&apos;existe pas de formule exacte : l&apos;âge « humain » d&apos;un animal est une image pour mieux comprendre où il en est de sa vie. La race, la génétique, l&apos;alimentation et le suivi vétérinaire comptent davantage. Pour connaître la longévité réelle d&apos;une espèce ou d&apos;une race, consultez nos <A href="/races">fiches races</A>.</p>
      <p>À partir de 7 ou 8 ans environ (plus tôt pour les grands chiens), un bilan vétérinaire annuel permet de repérer tôt les problèmes liés à l&apos;âge.</p>
    </Explainer>
  );
}

export function QuizExplainer() {
  return (
    <Explainer title="Comment fonctionne ce quiz ?">
      <p>Le quiz vous pose six questions sur votre quotidien : votre logement, votre niveau d&apos;activité, le temps disponible chaque jour, la présence d&apos;enfants, votre budget mensuel et la relation que vous recherchez avec un animal.</p>
      <p>Chaque réponse donne des points aux animaux qui s&apos;y adaptent le mieux. Par exemple, un petit appartement sans extérieur favorise les rongeurs, les oiseaux et le chat, tandis qu&apos;un mode de vie très sportif favorise nettement le chien. À la fin, l&apos;animal qui a obtenu le plus de points vous est proposé, avec quelques repères pratiques.</p>
      <H>Les limites de ce quiz</H>
      <ul className="list-disc pl-6 space-y-1">
        <li>Il propose cinq grandes familles (chien, chat, lapin, oiseau, rongeur) : il ne choisit pas une race ou une espèce précise, et ne propose pas les reptiles.</li>
        <li>Il ne tient pas compte des allergies : vérifiez-les avant toute adoption.</li>
        <li>Le résultat est une piste de réflexion, pas une décision. Le plus important est d&apos;être prêt à s&apos;engager pour toute la vie de l&apos;animal.</li>
      </ul>
      <H>Et après ?</H>
      <p>Pour affiner votre choix, parcourez nos <A href="/races">fiches races</A> (caractère, entretien, santé), lisez notre article <A href="/blog/chien-chat-maison-bien-cohabiter-quotidien">sur la cohabitation entre chien et chat</A>, et pensez à l&apos;adoption : de nombreux animaux attendent une famille dans <A href="/adoption">nos annonces d&apos;adoption</A>.</p>
    </Explainer>
  );
}

export function PrenomExplainer() {
  return (
    <Explainer title="D'où viennent ces prénoms ?">
      <p>Le générateur puise dans une liste d&apos;environ cinquante prénoms par animal (chien, chat, lapin, oiseau, rongeur), répartis en quatre styles : mignon, classique, nature et rigolo. À chaque clic, six prénoms sont tirés au hasard dans le style choisi.</p>
      <p>Ces listes sont renouvelées chaque mois avec l&apos;aide de l&apos;intelligence artificielle de Mes Poilus, pour proposer régulièrement de nouvelles idées, principalement en français.</p>
      <p>En France, une tradition veut qu&apos;on choisisse le prénom d&apos;un chien de race inscrit au livre des origines (LOF) selon une lettre qui change chaque année : c&apos;est une habitude d&apos;éleveurs, pas une obligation pour les chiens non inscrits. Une fois le prénom trouvé, découvrez nos conseils pour accueillir votre nouveau compagnon sur <A href="/blog">le blog</A>.</p>
    </Explainer>
  );
}
