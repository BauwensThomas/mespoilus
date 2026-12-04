import { createAdminClient } from '@/lib/supabase/server';
import { sendEmail } from '@/lib/resend';
import { emailWrapper } from '@/lib/cron-email';
import { pickGuide } from '@/lib/newsletter-box';

/**
 * Email de bienvenue newsletter (04/12/2026). Avant, un nouvel abonné ne recevait rien jusqu'au
 * vendredi suivant. Envoyé à l'inscription via le formulaire newsletter (accueil, fin d'article,
 * catégories) : confirmation, 3 articles parmi les plus consultés (clics Google des 4 dernières
 * semaines, de la catégorie de l'article d'inscription si possible), guide PDF de l'animal.
 * Règles du site : vouvoiement, pas d'emoji, pas de tiret long, lien de désinscription.
 */
const SITE = 'https://www.mespoilus.com';
const FROM_NEWSLETTER = 'Mes Poilus <newsletter@mespoilus.com>';
const CATEGORY_WORD: Record<string, string> = {
  chiens: 'votre chien', chats: 'votre chat', oiseaux: 'votre oiseau', rongeurs: 'votre rongeur', reptiles: 'votre reptile',
};

type Art = { slug: string; title: string; category: string; excerpt: string | null };

async function categoryFromSource(source: string): Promise<string | null> {
  if (source.startsWith('blog:')) return source.slice(5) || null;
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
    supabase.from('articles').select('slug, title, category, excerpt').eq('status', 'published'),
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

/** Construit l'email (sujet + HTML) sans l'envoyer : utilisé pour l'envoi et pour les aperçus. */
export async function buildWelcomeEmail(email: string, source: string): Promise<{ subject: string; html: string }> {
  const category = await categoryFromSource(source).catch(() => null);
  const exclude = source.startsWith('article:') ? source.slice(8) : null;
  const [articles, guide] = await Promise.all([
    topArticles(category, exclude).catch(() => [] as Art[]),
    category ? pickGuide(category, email) : Promise.resolve(null),
  ]);

  const token = Buffer.from(email).toString('base64url');
  const unsubscribeUrl = `${SITE}/api/newsletter/unsubscribe?t=${token}`;
  const forWhom = category && CATEGORY_WORD[category] ? ` pour ${CATEGORY_WORD[category]}` : '';

  const list = articles.map(a => `
    <tr><td style="padding:10px 0;border-bottom:1px solid #f3f4f6">
      <a href="${SITE}/blog/${a.slug}" style="color:#c2410c;font-weight:700;font-size:15px;text-decoration:none">${esc(clean(a.title))}</a>
      ${a.excerpt ? `<p style="margin:4px 0 0;color:#6b7280;font-size:13px;line-height:1.5">${esc(clean(a.excerpt)).slice(0, 180)}</p>` : ''}
    </td></tr>`).join('');

  const body = `
    <p style="font-size:15px;color:#374151;margin:0 0 12px">Bonjour,</p>
    <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 12px">Merci pour votre inscription, elle est bien confirmée. Chaque vendredi, vous recevrez nos nouveaux conseils${forWhom} : santé, alimentation, comportement. Un seul email par semaine.</p>
    ${articles.length ? `
    <p style="font-size:15px;color:#111827;font-weight:700;margin:20px 0 4px">Pour bien commencer, trois de nos articles les plus consultés</p>
    <table width="100%" cellpadding="0" cellspacing="0" border="0">${list}</table>` : ''}
    ${guide ? `
    <div style="margin:22px 0 0;padding:16px 18px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px">
      <p style="margin:0 0 8px;font-size:14px;color:#111827"><strong>Gratuit :</strong> notre guide PDF « ${esc(guide.title)} »</p>
      <a href="${SITE}/guides/${guide.slug}" style="display:inline-block;background:#ea580c;color:#fff;font-size:14px;font-weight:700;padding:10px 20px;border-radius:8px;text-decoration:none">Télécharger le guide</a>
    </div>` : `
    <p style="font-size:14px;color:#374151;margin:20px 0 0">Nos guides PDF gratuits (chiot, chaton, lapin, hamster, reptile...) sont aussi disponibles sur <a href="${SITE}/guides" style="color:#c2410c">la page Guides</a>.</p>`}
    <p style="font-size:14px;color:#374151;line-height:1.6;margin:20px 0 0">Une question sur votre animal ou une idée d'article ? Répondez simplement à cet email.</p>
    <p style="font-size:15px;color:#374151;margin:16px 0 0">À vendredi,<br><strong>L'équipe Mes Poilus</strong></p>
    <p style="font-size:11px;color:#9ca3af;margin:24px 0 0;text-align:center">Vous recevez cet email car vous venez de vous inscrire sur mespoilus.com. <a href="${unsubscribeUrl}" style="color:#9ca3af">Se désabonner</a></p>`;

  return { subject: 'Bienvenue chez Mes Poilus', html: emailWrapper('Bienvenue dans la communauté Mes Poilus', body) };
}

export async function sendWelcomeEmail(email: string, source: string): Promise<void> {
  const { subject, html } = await buildWelcomeEmail(email, source);
  await sendEmail({ to: email, subject, html, from: FROM_NEWSLETTER });
}
