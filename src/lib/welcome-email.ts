import { createAdminClient } from '@/lib/supabase/server';
import { sendEmail } from '@/lib/resend';
import { emailWrapper } from '@/lib/cron-email';

/**
 * Email de bienvenue newsletter (04/12/2026, v3 selon les demandes de Thomas). Envoyé à chaque
 * inscription newsletter (formulaires du site, bouton après un dépôt d'annonce, case newsletter
 * d'un guide). Contenu calculé au moment de l'envoi : confirmation, 3 articles avec image,
 * liens vers le site avec chiffres à jour (annonces d'adoption, boutique, fiches races, outils).
 * Guide PDF : UNIQUEMENT si l'inscription vient d'un guide (source "guide:<slug>"), et seulement ce guide.
 * Règles du site : vouvoiement, pas d'emoji, pas de tiret long, lien de désinscription.
 */
const SITE = 'https://www.mespoilus.com';
const FROM_NEWSLETTER = 'Mes Poilus <newsletter@mespoilus.com>';
const CATEGORY_WORD: Record<string, string> = {
  chiens: 'votre chien', chats: 'votre chat', oiseaux: 'votre oiseau', rongeurs: 'votre rongeur', reptiles: 'votre reptile',
};

type Art = { slug: string; title: string; category: string; excerpt: string | null; image_url: string | null; image_alt: string | null };

async function categoryFromSource(source: string): Promise<string | null> {
  if (source.startsWith('blog:')) return source.slice(5) || null;
  if (source.startsWith('guide:')) {
    const { data } = await createAdminClient().from('pdf_guides').select('category').eq('slug', source.slice(6)).maybeSingle();
    return (data?.category as string | undefined) ?? null;
  }
  if (source.startsWith('article:')) {
    const { data } = await createAdminClient().from('articles').select('category').eq('slug', source.slice(8)).maybeSingle();
    return (data?.category as string | undefined) ?? null;
  }
  return null;
}

async function topArticles(category: string | null, exclude: string | null): Promise<Art[]> {
  const supabase = createAdminClient();
  const since = new Date(Date.now() - 28 * 24 * 3600e3).toISOString().slice(0, 10);
  const [{ data: gsc }, { data: arts }] = await Promise.all([
    supabase.from('gsc_weekly_stats').select('page, clicks').gte('week_start', since).like('page', '/blog/%').limit(5000),
    supabase.from('articles').select('slug, title, category, excerpt, image_url, image_alt').eq('status', 'published'),
  ]);
  const bySlug = new Map((arts as Art[] ?? []).map(a => [a.slug, a]));
  const clicks = new Map<string, number>();
  for (const r of (gsc ?? []) as { page: string; clicks: number }[]) {
    const slug = r.page.replace(/^\/blog\//, '');
    if (bySlug.has(slug)) clicks.set(slug, (clicks.get(slug) ?? 0) + (r.clicks ?? 0));
  }
  const ranked = [...bySlug.values()]
    .filter(a => a.slug !== exclude)
    // Pas d'avis sur une marque ou un produit dans un email de bienvenue (ton informatif, pas publicitaire)
    .filter(a => !/(^|-)(avis|test|code-promo|promo|meilleur|meilleure|meilleurs|meilleures|selection|comparatif)(-|$)/.test(a.slug) && !/\b(avis|meilleure?s?|sélection|comparatif)\b/i.test(a.title))
    .sort((a, b) => (clicks.get(b.slug) ?? 0) - (clicks.get(a.slug) ?? 0));
  const inCat = category ? ranked.filter(a => a.category === category) : [];
  // Complète avec les plus consultés toutes catégories si la catégorie en a moins de 3
  const picked = [...inCat.slice(0, 3)];
  for (const a of ranked) { if (picked.length >= 3) break; if (!picked.includes(a)) picked.push(a); }
  return picked;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clean = (s: string) => s.replace(/[—–]/g, ', ');

/** Chiffres du site au moment de l'envoi (annonces, races, produits, marchands) */
async function siteFigures() {
  const supabase = createAdminClient();
  const [adoptions, breeds, products, merchants] = await Promise.all([
    supabase.from('adoption_posts').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
    supabase.from('breeds').select('id', { count: 'exact', head: true }).eq('status', 'published'),
    supabase.from('catalog_best_offer').select('catalog_id', { count: 'exact', head: true }),
    supabase.rpc('get_all_merchants'),
  ]);
  return {
    adoptions: adoptions.count ?? 0,
    breeds: breeds.count ?? 0,
    products: products.count ?? 0,
    merchants: Array.isArray(merchants.data) ? merchants.data.length : 0,
  };
}

const nf = (n: number) => n.toLocaleString('fr-BE');

/** Construit l'email (sujet + HTML) sans l'envoyer : utilisé pour l'envoi et pour les aperçus. */
export async function buildWelcomeEmail(email: string, source: string): Promise<{ subject: string; html: string }> {
  const category = await categoryFromSource(source).catch(() => null);
  const exclude = source.startsWith('article:') ? source.slice(8) : null;
  const guideSlug = source.startsWith('guide:') ? source.slice(6) : null;
  const [articles, figures, guide] = await Promise.all([
    topArticles(category, exclude).catch(() => [] as Art[]),
    siteFigures().catch(() => ({ adoptions: 0, breeds: 0, products: 0, merchants: 0 })),
    guideSlug
      ? createAdminClient().from('pdf_guides').select('slug, title').eq('slug', guideSlug).maybeSingle().then(r => r.data as { slug: string; title: string } | null, () => null)
      : Promise.resolve(null),
  ]);

  const token = Buffer.from(email).toString('base64url');
  const unsubscribeUrl = `${SITE}/api/newsletter/unsubscribe?t=${token}`;
  const forWhom = category && CATEGORY_WORD[category] ? ` pour ${CATEGORY_WORD[category]}` : '';

  // Articles avec image à gauche (tableau HTML : compatible Gmail, Outlook, mobile)
  const list = articles.map(a => `
    <tr><td style="padding:12px 0;border-bottom:1px solid #f3f4f6">
      <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        ${a.image_url ? `<td width="120" valign="top" style="padding-right:14px"><a href="${SITE}/blog/${a.slug}"><img src="${esc(a.image_url)}" width="120" height="80" alt="${esc(clean(a.image_alt ?? a.title))}" style="display:block;width:120px;height:80px;object-fit:cover;border-radius:8px;border:0"></a></td>` : ''}
        <td valign="top">
          <a href="${SITE}/blog/${a.slug}" style="color:#c2410c;font-weight:700;font-size:15px;line-height:1.35;text-decoration:none">${esc(clean(a.title))}</a>
          ${a.excerpt ? `<p style="margin:4px 0 0;color:#6b7280;font-size:13px;line-height:1.5">${esc(clean(a.excerpt)).slice(0, 150)}</p>` : ''}
        </td>
      </tr></table>
    </td></tr>`).join('');

  // Liens vers le site, avec chiffres à jour. Fond et bordure sur la cellule (et non sur le lien) :
  // les deux tuiles d'une ligne ont la même hauteur ; colonne vide de 12 px entre elles et aucune
  // marge extérieure, pour être aligné avec le titre (Gmail, Outlook, mobile)
  const tile = (href: string, title: string, text: string, cta: string) => `
    <td width="49%" valign="top" style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:14px">
      <a href="${SITE}${href}" style="display:block;text-decoration:none">
        <span style="display:block;font-size:15px;font-weight:700;color:#111827">${title}</span>
        <span style="display:block;font-size:13px;color:#4b5563;line-height:1.45;margin-top:4px">${text}</span>
        <span style="display:block;font-size:13px;font-weight:700;color:#c2410c;margin-top:8px">${cta}</span>
      </a>
    </td>`;
  const gap = '<td width="2%" style="font-size:0;line-height:0">&nbsp;</td>';
  const adoptionText = figures.adoptions > 0
    ? `${nf(figures.adoptions)} ${figures.adoptions > 1 ? 'animaux attendent' : 'animal attend'} une famille en ce moment. Vous pouvez aussi déposer une annonce gratuitement.`
    : 'Consultez les annonces ou déposez la vôtre gratuitement.';
  const sections = `
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate">
      <tr>
        ${tile('/adoption', 'Adoption', adoptionText, 'Voir les annonces')}${gap}
        ${tile('/boutique', 'Boutique', `${nf(figures.products)} produits comparés chez ${figures.merchants} marchands pour trouver le meilleur prix.`, 'Comparer les prix')}
      </tr>
      <tr><td colspan="3" style="height:12px;font-size:0;line-height:0">&nbsp;</td></tr>
      <tr>
        ${tile('/races', 'Fiches races', `${nf(figures.breeds)} races décrites : caractère, taille, santé, entretien.`, 'Trouver une race')}${gap}
        ${tile('/outils', 'Outils gratuits', "Âge de votre animal en années humaines, ration journalière, quiz « quel animal pour moi ? », générateur de prénoms.", 'Essayer les outils')}
      </tr>
    </table>`;

  const body = `
    <p style="font-size:15px;color:#374151;margin:0 0 12px">Bonjour,</p>
    <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 12px">Merci pour votre inscription, elle est bien confirmée. Chaque vendredi, vous recevrez nos nouveaux conseils${forWhom} : santé, alimentation, comportement. Un seul email par semaine.</p>
    ${guide ? `
    <div style="margin:18px 0 0;padding:16px 18px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px">
      <p style="margin:0 0 8px;font-size:14px;color:#111827">Votre guide PDF « ${esc(guide.title)} » vous attend.</p>
      <a href="${SITE}/guides/${guide.slug}" style="display:inline-block;background:#ea580c;color:#fff;font-size:14px;font-weight:700;padding:10px 20px;border-radius:8px;text-decoration:none">Télécharger le guide</a>
    </div>` : ''}
    ${articles.length ? `
    <p style="font-size:15px;color:#111827;font-weight:700;margin:22px 0 4px">Pour bien commencer, trois de nos articles les plus consultés</p>
    <table width="100%" cellpadding="0" cellspacing="0" border="0">${list}</table>
    <p style="margin:8px 0 0;font-size:13px"><a href="${SITE}/blog" style="color:#c2410c;font-weight:700;text-decoration:none">Tous nos articles</a></p>` : ''}
    <p style="font-size:15px;color:#111827;font-weight:700;margin:24px 0 6px">Découvrez aussi Mes Poilus</p>
    ${sections}
    <p style="font-size:14px;color:#374151;line-height:1.6;margin:20px 0 0">Une question sur votre animal ou une idée d'article ? Répondez simplement à cet email.</p>
    <p style="font-size:15px;color:#374151;margin:16px 0 0">À vendredi,<br><strong>L'équipe Mes Poilus</strong></p>
    <p style="font-size:11px;color:#9ca3af;margin:24px 0 0;text-align:center">Vous recevez cet email car vous venez de vous inscrire sur mespoilus.com. <a href="${unsubscribeUrl}" style="color:#9ca3af">Se désabonner</a></p>`;

  return { subject: 'Bienvenue chez Mes Poilus', html: emailWrapper('Bienvenue dans la communauté Mes Poilus', body) };
}

export async function sendWelcomeEmail(email: string, source: string): Promise<void> {
  const { subject, html } = await buildWelcomeEmail(email, source);
  await sendEmail({ to: email, subject, html, from: FROM_NEWSLETTER });
}
