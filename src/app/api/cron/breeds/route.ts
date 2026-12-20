import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { MODELS, modelParams, textOf } from '@/lib/anthropic';
import { breedPromptGrounded } from '@/lib/breed-prompt';
import { findWikipediaPage } from '@/lib/wikipedia';
import { prepareAutoBreed } from '@/lib/breed-auto';
import { sendEmail } from '@/lib/resend';
import { loadRequestedBreeds } from '@/lib/breed-requests';
import { createAdminClient } from '@/lib/supabase/server';
import { BREEDS_SEED, BREEDS_SANS_FICHE, ANIMAL_URL, type AnimalType } from '@/lib/breeds-list';
import { pingIndexNowPaths } from '@/lib/indexnow';

export const runtime = 'nodejs';
export const maxDuration = 300;

const BATCH_SIZE = 10;
// Une fiche dont le JSON renvoyé par Haiku est invalide est retentée (ex. Rat Nu, 23/08/2026)
const MAX_ATTEMPTS = 2;

// Ordre de rotation : oiseaux en premier, puis les autres categories
const ROTATION_ORDER: AnimalType[] = ['oiseau', 'reptile', 'rongeur', 'chat', 'chien'];

const ANIMAL_LABEL_FR: Record<AnimalType, string> = {
  chien:   'chien domestique',
  chat:    'chat domestique',
  oiseau:  'oiseau de compagnie',
  rongeur: 'rongeur / petit mammifere de compagnie',
  reptile: 'reptile de compagnie',
};

async function logActivity(
  supabase: ReturnType<typeof createAdminClient>,
  status: 'success' | 'error',
  durationMs: number,
  details: Record<string, unknown>,
  tokensUsed: number
) {
  try {
    await supabase.from('activity_logs').insert({
      agent_id: 'thomas',
      agent_name: 'Thomas',
      action: 'Cron races : génération fiches',
      status,
      duration_ms: durationMs,
      details,
      tokens_used: tokensUsed,
    });
  } catch { /* non-bloquant */ }
}

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const batchSize = Math.min(parseInt(url.searchParams.get('batch') ?? String(BATCH_SIZE)), 30);
  // Permet de forcer une categorie depuis le CronLauncher (ex: ?animal=oiseau)
  const forceAnimal = url.searchParams.get('animal') as AnimalType | null;

  const globalStart = Date.now();
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const supabase = createAdminClient();

  // Recupere les slugs deja generes
  const { data: existing } = await supabase
    .from('breeds')
    .select('slug, animal')
    .not('content', 'is', null);

  // Les races sans source exploitable comptent comme déjà traitées : ni générées, ni signalées, ni dans "reste à générer"
  const existingSet = new Set([...(existing ?? []).map(r => `${r.animal}:${r.slug}`), ...BREEDS_SANS_FICHE]);
  const hasRemaining = (animal: AnimalType) =>
    BREEDS_SEED.some(b => b.animal === animal && !existingSet.has(`${b.animal}:${b.slug}`));

  // Rotation de categorie, chaque dimanche (plus de garde biweekly : elle sautait aussi les
  // semaines paires, le run precedent ayant fini quelques secondes apres 7h00).
  // On saute les categories epuisees, sinon la rotation restait bloquee dessus.
  let targetAnimal: AnimalType;
  if (forceAnimal && ROTATION_ORDER.includes(forceAnimal)) {
    targetAnimal = forceAnimal;
  } else {
    const { data: lastRun } = await supabase
      .from('activity_logs')
      .select('details')
      .eq('action', 'Cron races : génération fiches')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const lastAnimal = (lastRun?.details as Record<string, unknown> | null)?.targeted_animal as AnimalType | undefined;
    const lastIndex = lastAnimal ? ROTATION_ORDER.indexOf(lastAnimal) : -1;
    const candidates = ROTATION_ORDER.map((_, i) => ROTATION_ORDER[(lastIndex + 1 + i) % ROTATION_ORDER.length]);
    targetAnimal = candidates.find(hasRemaining) ?? candidates[0];
  }

  const toGenerate = BREEDS_SEED.filter(b => b.animal === targetAnimal && !existingSet.has(`${b.animal}:${b.slug}`));
  // Races demandées par des annonces d'adoption (sans fiche) : générées en priorité, quelle que soit la catégorie du jour
  const requested = await loadRequestedBreeds(supabase, existingSet);
  if (toGenerate.length === 0 && requested.length === 0) {
    await logActivity(supabase, 'error', Date.now() - globalStart,
      { generated: 0, errors: ['Liste BREEDS_SEED epuisee : ajouter des races dans src/lib/breeds-list.ts'], remaining: 0, targeted_animal: targetAnimal }, 0);
    return NextResponse.json({ success: false, message: `Aucune race ${targetAnimal} a generer`, generated: 0, targeted_animal: targetAnimal });
  }

  let totalTokens = 0;
  const generated: string[] = [];       // fiches enregistrées
  const complete: string[] = [];        // parmi elles : indexables (tous les contrôles réussis)
  const toReview: { slug: string; reasons: string[] }[] = [];
  const errors: string[] = [];
  const dry = url.searchParams.get('dry') === '1'; // essai : rien n'est écrit en base
  const dryOut: Record<string, unknown>[] = [];

  // Une race sans page Wikipédia valable est écartée (jamais de fiche sans source), et on prend la suivante.
  const requestedKeys = new Set(requested.map(b => `${b.animal}:${b.slug}`));
  const pending = [...requested, ...toGenerate.filter(b => !requestedKeys.has(`${b.animal}:${b.slug}`))];
  let cursor = 0;
  const processBreed = async (breed: typeof pending[number]): Promise<boolean> => {
    const wiki = await findWikipediaPage(breed.name, breed.animal);
    if (!wiki) { errors.push(`${breed.name}: aucune page Wikipédia trouvée, race ignorée`); return false; }
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const response = await client.messages.create({
          ...modelParams(MODELS.sonnet, 6144),
          messages: [{ role: 'user', content: breedPromptGrounded(breed.name, ANIMAL_LABEL_FR[breed.animal], wiki.title, wiki.extract, breed.animal === 'chien') }],
        });
        totalTokens += response.usage.input_tokens + response.usage.output_tokens;
        if (response.stop_reason === 'max_tokens') throw new Error('Reponse tronquee (max_tokens atteint)');

        const raw = textOf(response).trim();
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('JSON introuvable dans la reponse');
        const jsonStr = jsonMatch[0].replace(/,\s*([}\]])/g, '$1');
        const parsed: Record<string, unknown> = JSON.parse(jsonStr);

        const result = prepareAutoBreed(parsed, breed.animal, breed.name, wiki);
        if (dry) { dryOut.push({ slug: breed.slug, complete: result.complete, reasons: result.reasons, content: result.content }); return true; }
        const { error } = await supabase.from('breeds').upsert({
          animal: breed.animal, name: breed.name, slug: breed.slug,
          content: result.content, status: 'published', generated_at: new Date().toISOString(),
        }, { onConflict: 'animal,slug' });
        if (error) throw error;
        generated.push(`${breed.animal}/${breed.slug}`);
        if (result.complete) complete.push(`${breed.animal}/${breed.slug}`);
        else toReview.push({ slug: `${breed.animal}/${breed.slug}`, reasons: result.reasons });
        console.log(`[Cron Races] OK ${breed.name} (${result.complete ? 'complete' : 'a valider'})`);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[Cron Races] ERREUR ${breed.name} (tentative ${attempt}/${MAX_ATTEMPTS}):`, msg);
        if (attempt === MAX_ATTEMPTS) errors.push(`${breed.name}: ${msg}`);
      }
    }
    return false;
  };

  let done = 0;
  const worker = async () => {
    while (done < batchSize && cursor < pending.length) {
      const breed = pending[cursor++];
      if (await processBreed(breed)) done++;
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, batchSize) }, () => worker()));
  const generatedCount = dry ? dryOut.length : generated.length;
  if (dry) return NextResponse.json({ dry: true, targeted_animal: targetAnimal, results: dryOut, errors, tokens_used: totalTokens });

  const duration = Date.now() - globalStart;
  const remaining = BREEDS_SEED.filter(b => b.animal === targetAnimal).length
    - BREEDS_SEED.filter(b => b.animal === targetAnimal && existingSet.has(`${b.animal}:${b.slug}`)).length
    - generatedCount;

  await logActivity(
    supabase,
    errors.length === 0 ? 'success' : 'error',
    duration,
    { generated: generated.length, complete: complete.length, a_valider: toReview, demandees_par_annonces: requested.map(b => `${b.animal}/${b.slug}`), errors, remaining, targeted_animal: targetAnimal },
    totalTokens
  );

  // Pas de ping IndexNow ici : les fiches du cron restent en noindex jusqu'à leur validation dans l'admin
  // des races (le ping est envoyé à ce moment-là, voir api/admin/breeds).

  // Compte rendu hebdomadaire : fiches publiées, fiches à valider (avec les raisons), races ignorées.
  if (generated.length || errors.length) {
    const li = (x: string) => `<li>${x.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))}</li>`;
    try {
      await sendEmail({
        to: 'contact@mespoilus.com',
        subject: `Fiches races du dimanche : ${generated.length} à valider dans l'admin (${toReview.length} avec réserves)`,
        html: `<p>Catégorie : <strong>${targetAnimal}</strong>. Reste à générer : ${Math.max(0, remaining)}.</p>
${requested.length ? `<p>Races demandées par des annonces d'adoption (traitées en priorité) : ${requested.map(b => li(`${b.animal}/${b.slug}`)).join('')}</p>` : ''}
<p><strong>Complètes, prêtes à valider (${complete.length})</strong>, non indexées tant que vous ne les avez pas validées dans l'admin des races :</p><ul>${complete.map(li).join('') || '<li>aucune</li>'}</ul>
<p><strong>Incomplètes ou à vérifier (${toReview.length})</strong>, non indexées, avec les raisons :</p><ul>${toReview.map(r => li(`${r.slug} : ${r.reasons.join(' ; ')}`)).join('') || '<li>aucune</li>'}</ul>
<p><strong>Erreurs ou races ignorées (${errors.length})</strong></p><ul>${errors.map(li).join('') || '<li>aucune</li>'}</ul>`,
      });
    } catch (e) { console.error('[Cron Races] e-mail', e); }
  }

  return NextResponse.json({
    success: errors.length === 0,
    targeted_animal: targetAnimal,
    generated: generated.length,
    remaining,
    errors,
    duration_ms: duration,
    tokens_used: totalTokens,
  });
}
