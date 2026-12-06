import { createAdminClient } from '@/lib/supabase/server';
import { MODELS, modelParams, textOf } from '@/lib/anthropic';
import { translateNamesPrompt, translateNamesForcedPrompt, translateDescPrompt } from '@/lib/cron-prompts';
import { NextResponse } from 'next/server';
import { revalidateCatalogPages } from '@/lib/revalidate-catalog';

export const maxDuration = 300;

const BATCH_SIZE_NAMES = 30;
// 1 description par appel : évite la troncature et le désalignement du tableau JSON
// (les descriptions à traduire sont rares — seulement NL et marchands anglophones).
const BATCH_SIZE_DESC = 1;
const MAX_RETRIES = 4;

// Marchands anglophones : leurs produits sont TOUJOURS traduits (Pass 0), jamais marqués "déjà FR"
const FORCE_MERCHANTS = ['CanadaPetCare', 'Puft', 'Tuft & Paw'];

// Les marchands francophones (Amazon FR, Maxi Zoo FR/BE, Zooplus BE) ne sont JAMAIS traduits en bloc :
// on ne traduit QUE les rares produits dont le nom contient du néerlandais (feed BE mixte FR/NL).
// Tokens NL haute précision (quasi aucune collision avec le français).
// Important : le feed BE fournit souvent un NOM néerlandais mais une DESCRIPTION déjà française.
// On détecte donc la langue sur chaque champ séparément (nom en Pass 1, description en Pass 2).
const NL_TOKENS = [
  // marqueurs niveau NOM (mots produits)
  'kip', 'kattenbakvulling', 'klontvormende', 'hondenvoer', 'kattenvoer', 'natvoer', 'droogvoer',
  'graanvrij', 'kalkoen', 'zalm', 'voor honden', 'voor katten', 'met kip', 'rijk aan', 'gevogelte',
  'brokjes', 'brokken', 'snoepjes', 'lamsvlees', 'eend', 'konijn', 'hondenriem', 'kattensnacks',
  'hondensnacks', 'gedroogd',
  // marqueurs niveau DESCRIPTION (fragments de phrases néerlandaises)
  'het recept', 'bevat geen', 'diervoeder', 'zonder toegevoegde', 'vers vlees', 'geschikt voor',
  'de voordelen', 'kunstmatige', 'smaakstoffen', 'op een rij', 'spiervlees', 'zorgen voor',
];
function isDutch(text: string | null | undefined): boolean {
  if (!text) return false;
  const n = text.toLowerCase();
  return NL_TOKENS.some(t => n.includes(t));
}

// Détecteur NL pour les DESCRIPTIONS (texte long) : compte les mots-outils néerlandais
// fréquents et absents du français. Un texte français ne dépasse jamais ce seuil.
const NL_WORDS = [
  ' het ', ' een ', ' zijn ', ' wordt ', ' worden ', ' deze ', ' ook ', ' naar ', ' bevat ',
  ' maar ', ' uit ', ' hij ', ' werd ', ' heeft ', ' kan ', ' niet ', ' geen ', ' veel ',
  ' meer ', ' met ', ' voor ', ' van ', ' aan ', ' zonder ', ' wij ', ' onze ', ' bij ',
];
function isDutchDescription(text: string | null | undefined): boolean {
  if (!text) return false;
  const n = ' ' + text.toLowerCase() + ' ';
  let score = 0;
  for (const w of NL_WORDS) if (n.includes(w)) score++;
  return score >= 4;
}

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function callAnthropic(body: object): Promise<Response> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (res.status !== 529 && res.status !== 429) return res;
    const delay = Math.min(2000 * Math.pow(2, attempt), 30000);
    console.warn(`[translate] Anthropic 529 - retry ${attempt + 1}/${MAX_RETRIES} dans ${delay}ms`);
    await sleep(delay);
  }
  throw new Error('Anthropic API 529 - trop de tentatives');
}

async function translateBatch(names: string[]): Promise<string[]> {
  const res = await callAnthropic({
    ...modelParams(MODELS.haiku, 2048),
    messages: [{
      role: 'user',
      content: translateNamesPrompt(names),
    }],
  });

  if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
  const json = await res.json();
  const text: string = textOf({ content: json.content ?? [] });
  const lines = text.split('\n').map((l: string) => l.trim()).filter(Boolean);

  if (lines.length !== names.length) return names;
  return lines;
}

async function translateBatchForced(names: string[]): Promise<string[]> {
  const res = await callAnthropic({
    ...modelParams(MODELS.haiku, 2048),
    messages: [{
      role: 'user',
      content: translateNamesForcedPrompt(names),
    }],
  });

  if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
  const json = await res.json();
  const text: string = textOf({ content: json.content ?? [] });
  const lines = text.split('\n').map((l: string) => l.trim()).filter(Boolean);
  if (lines.length !== names.length) return names;
  return lines;
}

async function translateDescBatch(descs: string[]): Promise<string[]> {
  const res = await callAnthropic({
    ...modelParams(MODELS.haiku, 4096),
    messages: [{
      role: 'user',
      content: translateDescPrompt(descs),
    }],
  });

  if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
  const json = await res.json();
  const text: string = textOf({ content: json.content ?? [] });
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) return descs;
  try {
    const parsed = JSON.parse(match[0]);
    if (Array.isArray(parsed) && parsed.length === descs.length) return parsed;
  } catch {}
  return descs;
}

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: 'ANTHROPIC_API_KEY manquant' }, { status: 500 });
  }

  const startTime = Date.now();
  const supabase = createAdminClient();

  let translatedNames = 0;
  let lastError: string | null = null;
  let translatedDescs = 0;
  let copiedDescs = 0;
  let alreadyFrDesc = 0;

  // ─── Pass 0 : marchands anglophones forcés (CanadaPetCare, Puft) ─────────
  // Traduction obligatoire - jamais marqués "déjà FR"

  const { data: forceOffers } = await supabase
    .from('product_offers')
    .select('catalog_id')
    .in('merchant_name', FORCE_MERCHANTS);

  const forceIds = [...new Set((forceOffers ?? []).map((o: { catalog_id: string }) => o.catalog_id))];

  if (forceIds.length > 0) {
    const [{ data: forceNameRows }, { data: forceDescRaw }] = await Promise.all([
      supabase.from('products_catalog').select('id, name').in('id', forceIds).is('name_fr', null).not('name', 'is', null).limit(300),
      supabase.from('products_catalog').select('id, description').in('id', forceIds).is('description_fr', null).not('description', 'is', null).limit(100),
    ]);

    // Noms : passe forcée
    for (let i = 0; i < (forceNameRows ?? []).length; i += BATCH_SIZE_NAMES) {
      const batch = (forceNameRows ?? []).slice(i, i + BATCH_SIZE_NAMES);
      try {
        const translations = await translateBatchForced(batch.map(r => r.name));
        for (let j = 0; j < batch.length; j++) {
          const nameFr = translations[j] !== batch[j].name ? translations[j] : batch[j].name;
          await supabase.from('products_catalog').update({ name_fr: nameFr }).eq('id', batch[j].id);
          translatedNames++;
        }
      } catch (e) {
        lastError = e instanceof Error ? e.message : 'Erreur inconnue';
      }
    }

    // Descriptions : groupement + passe forcée
    const forceDescGroups = new Map<string, string[]>();
    for (const r of forceDescRaw ?? []) {
      const key = r.description!.trim();
      if (!forceDescGroups.has(key)) forceDescGroups.set(key, []);
      forceDescGroups.get(key)!.push(r.id);
    }

    for (const [desc, ids] of forceDescGroups) {
      const { data: existing } = await supabase
        .from('products_catalog').select('description_fr')
        .eq('description', desc).not('description_fr', 'is', null).limit(1);
      const existingFr = existing?.[0]?.description_fr;
      if (existingFr && existingFr !== desc) {
        await supabase.from('products_catalog').update({ description_fr: existingFr }).in('id', ids);
        copiedDescs += ids.length;
      } else {
        try {
          const [translated] = await translateDescBatch([desc]);
          const descFr = translated !== desc ? translated : desc;
          await supabase.from('products_catalog').update({ description_fr: descFr }).in('id', ids);
          if (descFr !== desc) translatedDescs++;
          else alreadyFrDesc++;
        } catch (e) {
          lastError = e instanceof Error ? e.message : 'Erreur inconnue';
        }
      }
    }
  }

  // ─── Pass 1 : noms (marchands non-étrangers) ──────────────────────────────
  // On ne traduit QUE les produits dont le nom contient du néerlandais.
  // Tous les autres (français) gardent leur nom original : name_fr = name (aucun appel Claude).

  const { data: nameRows, error: nameError } = await supabase
    .from('products_catalog')
    .select('id, name')
    .is('name_fr', null)
    .not('name', 'is', null)
    .limit(500);

  if (nameError) return NextResponse.json({ error: nameError.message }, { status: 500 });

  const frenchNames = (nameRows ?? []).filter(r => !isDutch(r.name));
  const dutchNames = (nameRows ?? []).filter(r => isDutch(r.name));

  // Français : copie directe du nom original (jamais traduit)
  for (const r of frenchNames) {
    await supabase.from('products_catalog').update({ name_fr: r.name }).eq('id', r.id);
  }

  // Néerlandais : traduction Claude par batch
  for (let i = 0; i < dutchNames.length; i += BATCH_SIZE_NAMES) {
    const batch = dutchNames.slice(i, i + BATCH_SIZE_NAMES);
    try {
      const translations = await translateBatch(batch.map(r => r.name));
      for (let j = 0; j < batch.length; j++) {
        const nameFr = translations[j] && translations[j] !== batch[j].name ? translations[j] : batch[j].name;
        await supabase.from('products_catalog').update({ name_fr: nameFr }).eq('id', batch[j].id);
        translatedNames++;
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'Erreur inconnue';
      console.error('[translate] nom batch erreur:', lastError);
    }
  }

  // ─── Pass 2 : descriptions ────────────────────────────────────────────────
  // Stratégie :
  // 1. Grouper par texte de description identique → 1 appel Claude par texte unique
  // 2. Si une traduction existe déjà pour ce texte exact dans le catalog → copier au groupe
  // 3. Sinon → traduire une fois → propager à tous les produits du groupe
  // Les passages suivants propagent automatiquement via l'étape 2 (plus d'appel Claude nécessaire)

  const { data: descRawRows, error: descError } = await supabase
    .from('products_catalog')
    .select('id, description, name')
    .not('description', 'is', null)
    .is('description_fr', null)
    .limit(200);

  if (descError) lastError = descError.message;

  const allDescRows = descRawRows ?? [];

  // La langue de la DESCRIPTION est indépendante de celle du nom (le feed BE fournit
  // souvent une description déjà française sur un produit au nom néerlandais).
  // Français : copie directe de la description originale (aucun appel Claude, pas de troncature).
  const frenchDescRows = allDescRows.filter(r => !isDutchDescription(r.description));
  for (const r of frenchDescRows) {
    await supabase.from('products_catalog').update({ description_fr: r.description }).eq('id', r.id);
  }

  // Néerlandais : groupement + traduction
  const descRows = allDescRows.filter(r => isDutchDescription(r.description));

  // Grouper les produits par texte de description identique
  const groupsByDesc = new Map<string, string[]>(); // description → ids[]
  for (const r of descRows) {
    const key = r.description!.trim();
    if (!groupsByDesc.has(key)) groupsByDesc.set(key, []);
    groupsByDesc.get(key)!.push(r.id);
  }

  const needsTranslation: { description: string; ids: string[] }[] = [];

  for (const [desc, ids] of groupsByDesc) {
    // Vérifier si une traduction existe déjà pour ce texte exact (dans tout le catalog)
    const { data: existing } = await supabase
      .from('products_catalog')
      .select('description_fr')
      .eq('description', desc)
      .not('description_fr', 'is', null)
      .limit(1);

    const existingFr = existing?.[0]?.description_fr;

    if (existingFr) {
      // Copier la traduction existante à tous les produits du groupe
      await supabase.from('products_catalog').update({ description_fr: existingFr }).in('id', ids);
      copiedDescs += ids.length;
    } else {
      needsTranslation.push({ description: desc, ids });
    }
  }

  // Traduire les descriptions uniques sans traduction, par batch
  for (let i = 0; i < needsTranslation.length; i += BATCH_SIZE_DESC) {
    const batch = needsTranslation.slice(i, i + BATCH_SIZE_DESC);
    try {
      const translations = await translateDescBatch(batch.map(b => b.description));
      for (let j = 0; j < batch.length; j++) {
        const descFr = translations[j] !== batch[j].description ? translations[j] : batch[j].description;
        // Mettre à jour tous les produits du groupe en une seule requête
        await supabase.from('products_catalog').update({ description_fr: descFr }).in('id', batch[j].ids);
        if (descFr !== batch[j].description) translatedDescs++;
        else alreadyFrDesc++;
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : 'Erreur inconnue';
      console.error('[translate] desc batch erreur:', lastError);
    }
  }

  // ─── Compter les restants ─────────────────────────────────────────────────

  const [{ count: remainingNames }, { count: remainingDescs }] = await Promise.all([
    supabase.from('products_catalog').select('id', { count: 'exact', head: true }).is('name_fr', null).eq('status', 'active'),
    supabase.from('products_catalog').select('id', { count: 'exact', head: true }).is('description_fr', null).not('description', 'is', null).eq('status', 'active'),
  ]);

  // ─── Log ──────────────────────────────────────────────────────────────────

  await supabase.from('activity_logs').insert({
    agent_id: 'thomas', agent_name: 'Thomas',
    action: `[Catalog translate] ${translatedNames} noms + ${translatedDescs} desc. traduites + ${copiedDescs} copiées groupe + ${alreadyFrDesc} déjà FR`,
    details: lastError ? { error: lastError } : {},
    status: lastError ? 'error' : 'success',
    duration_ms: Date.now() - startTime,
  });

  if (translatedNames + translatedDescs + copiedDescs > 0) revalidateCatalogPages();

  return NextResponse.json({
    success: !lastError,
    translatedNames,
    translatedDescs,
    remainingNames: remainingNames ?? 0,
    remainingDescs: remainingDescs ?? 0,
    total: (nameRows?.length ?? 0) + descRows.length,
    ...(lastError ? { error: lastError } : {}),
  });
}
