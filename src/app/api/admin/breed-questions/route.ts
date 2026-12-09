import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { runAgent, MODELS } from '@/lib/anthropic';
import { sendEmail } from '@/lib/resend';
import { questionEmailHtml } from '@/lib/question-email';
import { ANIMAL_URL, type AnimalType } from '@/lib/breeds-list';

/**
 * Questions des lecteurs sur les fiches races (page admin /questions-admin, 09/12/2026).
 * Actions : create (question reçue par e-mail), save (brouillon), preview, send (e-mail au lecteur),
 * publish / unpublish (bloc « Questions de nos lecteurs » de la fiche), ignore, reopen.
 */
const ANIMALS = ['chien', 'chat', 'oiseau', 'rongeur', 'reptile'] as const;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.mespoilus.com';

interface Source { label: string; url: string }
type Row = {
  id: string; animal: AnimalType; breed_slug: string; breed_name: string; question: string; email: string | null;
  status: string; email_envoye_le: string | null; publiee: boolean; portee: string;
};

const ficheUrl = (animal: AnimalType, slug: string) => `/races/${ANIMAL_URL[animal]}/${slug}`;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

function cleanSources(raw: unknown): Source[] | string {
  if (!Array.isArray(raw)) return 'Sources invalides.';
  const out: Source[] = [];
  for (const s of raw) {
    const label = String((s as Source)?.label ?? '').trim();
    const url = String((s as Source)?.url ?? '').trim();
    if (!label && !url) continue;
    if (!label || label.length > 80) return 'Chaque source a besoin d\'un nom de 80 caractères maximum.';
    try { if (new URL(url).protocol !== 'https:') throw new Error(); } catch { return `Adresse de source invalide (https obligatoire) : ${url}`; }
    out.push({ label, url });
  }
  return out.slice(0, 5);
}

/** Adresse ou slug d'un article publié -> { slug, title } ; null si vide ; chaîne d'erreur si introuvable. */
async function resolveArticle(supabase: ReturnType<typeof createAdminClient>, raw: unknown): Promise<{ slug: string; title: string } | null | string> {
  const v = String(raw ?? '').trim();
  if (!v) return null;
  const m = v.match(new RegExp('/blog/([a-z0-9-]+)', 'i'));
  const slug = (m ? m[1] : v).toLowerCase();
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) return "Article invalide : collez l'adresse de l'article publié.";
  const { data } = await supabase.from('articles').select('slug, title').eq('slug', slug).eq('status', 'published').maybeSingle();
  return data ? { slug: data.slug, title: data.title } : 'Article introuvable ou pas encore publié.';
}

export async function POST(req: Request) {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return bad('Unauthorized', 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return bad('Requête invalide'); }
  const action = String(body.action ?? '');
  const supabase = createAdminClient();

  // Question reçue par e-mail : ajout à la main
  if (action === 'create') {
    const animal = String(body.animal ?? '');
    const slug = String(body.slug ?? '');
    const question = String(body.question ?? '').trim();
    const email = String(body.email ?? '').trim();
    if (!ANIMALS.includes(animal as AnimalType) || !/^[a-z0-9-]{1,100}$/.test(slug)) return bad('Choisissez une fiche.');
    if (question.length < 10 || question.length > 1000) return bad('La question doit faire entre 10 et 1000 caractères.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('Adresse e-mail invalide.');
    const { data: breed } = await supabase.from('breeds').select('name').eq('animal', animal).eq('slug', slug).maybeSingle();
    if (!breed) return bad('Fiche introuvable.', 404);
    const { data, error } = await supabase.from('breed_questions')
      .insert({ animal, breed_slug: slug, breed_name: breed.name, question, email: email || null, origine: 'email', question_publique: question })
      .select('*').single();
    if (error) return bad(error.message, 500);
    return NextResponse.json({ success: true, question: data });
  }

  const id = String(body.id ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return bad('Question inconnue.');
  const { data: row } = await supabase.from('breed_questions').select('*').eq('id', id).maybeSingle();
  if (!row) return bad('Question introuvable.', 404);
  const q = row as Row & { origine: string };
  const refresh = () => { try { revalidatePath(ficheUrl(q.animal, q.breed_slug)); } catch { /* hors contexte Next */ } };

  const texte = (k: string, max: number) => String(body[k] ?? '').trim().slice(0, max);

  // Recherche d'un article correspondant (IA, modèle léger) : propose, ne publie rien
  if (action === 'suggest_article') {
    const texteQ = (String(body.question_publique ?? '').trim() || q.question).slice(0, 600);
    const { data: arts } = await supabase.from('articles').select('slug, title').eq('status', 'published').order('published_at', { ascending: false }).limit(400);
    const liste = arts ?? [];
    if (liste.length === 0) return NextResponse.json({ found: false });
    const NL = String.fromCharCode(10);
    const catalogue = liste.map((a, i) => `${i + 1} | ${a.title}`).join(NL);
    const prompt = ['Question d’un lecteur :', texteQ, '', 'Articles du site (numéro | titre) :', catalogue, '', 'Quel article répond directement au sujet de cette question ? Réponds uniquement par son numéro, ou par 0 si aucun ne correspond vraiment au sujet. Ne devine pas.'].join(NL);
    try {
      const res = await runAgent('Tu aides à relier une question de lecteur à un article existant. Réponds uniquement par un nombre.', prompt, MODELS.haiku, 200);
      const n = parseInt(res.content.match(/[0-9]+/)?.[0] ?? '0', 10);
      const a = n >= 1 && n <= liste.length ? liste[n - 1] : null;
      return NextResponse.json(a ? { found: true, slug: a.slug, title: a.title, url: `${APP_URL}/blog/${a.slug}` } : { found: false });
    } catch (e) {
      console.error('[admin:breed-questions] suggest_article', e);
      return bad('La recherche a échoué, réessayez.', 502);
    }
  }

  const article = await resolveArticle(supabase, body.article_slug);
  const articleLien = article && typeof article !== 'string' ? { title: article.title, url: `${APP_URL}/blog/${article.slug}` } : undefined;

  if (action === 'save') {
    const sources = cleanSources(body.sources ?? []);
    if (typeof article === 'string') return bad(article);
    const { error } = await supabase.from('breed_questions').update({
      question_publique: texte('question_publique', 600) || null,
      reponse_email: texte('reponse_email', 5000) || null,
      reponse_site: texte('reponse_site', 2000) || null,
      sources: typeof sources === 'string' ? [] : sources,
      article_slug: article ? article.slug : null,
    }).eq('id', id);
    if (error) return bad(error.message, 500);
    return NextResponse.json({ success: true });
  }

  if (action === 'preview') {
    if (typeof article === 'string') return bad(article);
    const reponse = texte('reponse_email', 5000);
    if (!reponse) return bad('Écrivez d\'abord la réponse par e-mail.');
    return NextResponse.json({ html: questionEmailHtml({ breedName: q.breed_name, question: q.question, reponse, ficheUrl: APP_URL + ficheUrl(q.animal, q.breed_slug), article: articleLien }) });
  }

  if (action === 'send') {
    if (!q.email) return bad('Ce lecteur n\'a pas laissé d\'adresse e-mail.');
    const reponse = texte('reponse_email', 5000);
    if (reponse.length < 20) return bad('La réponse par e-mail est trop courte.');
    if (q.email_envoye_le && body.renvoyer !== true) return bad('Un e-mail a déjà été envoyé. Confirmez pour le renvoyer.', 409);
    try {
      await sendEmail({
        to: q.email,
        subject: `Réponse à votre question : ${q.breed_name}`,
        html: questionEmailHtml({ breedName: q.breed_name, question: q.question, reponse, ficheUrl: APP_URL + ficheUrl(q.animal, q.breed_slug), article: articleLien }),
      });
    } catch (e) {
      console.error('[admin:breed-questions] e-mail', e);
      return bad('L\'e-mail n\'est pas parti : ' + (e instanceof Error ? e.message : 'erreur'), 502);
    }
    await supabase.from('breed_questions').update({ reponse_email: reponse, email_envoye_le: new Date().toISOString(), status: 'answered' }).eq('id', id);
    return NextResponse.json({ success: true });
  }

  if (action === 'publish') {
    const question = texte('question_publique', 600);
    const reponse = texte('reponse_site', 2000);
    const sources = cleanSources(body.sources ?? []);
    const portee = body.portee === 'espece' ? 'espece' : 'race';
    if (question.length < 10 || question.length > 300) return bad('La question publiée doit faire entre 10 et 300 caractères.');
    if (/@|\b\d{6,}\b|https?:\/\//i.test(question)) return bad('La question publiée contient une adresse, un numéro ou un lien : retirez-les.');
    if (reponse.length < 30 || reponse.length > 900) return bad('La réponse pour la fiche doit faire entre 30 et 900 caractères.');
    if (typeof sources === 'string') return bad(sources);
    if (typeof article === 'string') return bad(article);
    if (sources.length === 0) return bad('Ajoutez au moins une source : pas de réponse publiée sans source.');
    const { error } = await supabase.from('breed_questions').update({
      question_publique: question, reponse_site: reponse, sources, publiee: true, portee, article_slug: article ? article.slug : null,
      publiee_le: q.publiee ? undefined : new Date().toISOString(), status: 'answered',
    }).eq('id', id);
    if (error) return bad(error.message, 500);
    refresh();
    return NextResponse.json({ success: true });
  }

  if (action === 'unpublish') {
    await supabase.from('breed_questions').update({ publiee: false, publiee_le: null }).eq('id', id);
    refresh();
    return NextResponse.json({ success: true });
  }
  if (action === 'ignore') {
    await supabase.from('breed_questions').update({ status: 'ignored', publiee: false, publiee_le: null }).eq('id', id);
    refresh();
    return NextResponse.json({ success: true });
  }
  if (action === 'reopen') {
    await supabase.from('breed_questions').update({ status: 'new' }).eq('id', id);
    return NextResponse.json({ success: true });
  }
  return bad('Action inconnue.');
}
