import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { firstNameOnly } from '@/lib/first-name';
import { removeAdoptionPhotos } from '@/lib/adoption-photos';
import { shareAdoptionPost, sendAdoptionOnlineEmail } from '@/lib/adoption-share';
import { randomBytes } from 'crypto';
import { createAdminClient } from '@/lib/supabase/server';
import { sendEmail } from '@/lib/resend';
import { emailWrapper } from '@/lib/cron-email';
import type { AdoptionPost } from '@/types';
import { format, formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import Link from 'next/link';
import Image from 'next/image';
import { CheckCircle2, XCircle, Pencil, Heart, Clock, User, Bot, Share2 } from 'lucide-react';
import DeletePostButton from './DeletePostButton';
import ModerationSearchInput from './SearchInput';
import { pingIndexNowPaths } from '@/lib/indexnow';

export const revalidate = 0;
// Partage réseaux (Emma + recadrage photo + Make) exécuté via after() dans approvePost
export const maxDuration = 60;

async function approvePost(id: string) {
  'use server';
  const deleteToken = randomBytes(4).toString('hex').toUpperCase();
  const supabase = createAdminClient();

  const { data: post } = await supabase
    .from('adoption_posts')
    .select('email, poster_name, animal_type, region')
    .eq('id', id)
    .single();

  await supabase
    .from('adoption_posts')
    .update({ status: 'approved', delete_token: deleteToken, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (post) {
    try {
      const { data: alerts } = await supabase
        .from('adoption_alerts')
        .select('email, confirm_token, animal, country')
        .eq('confirmed', true);

      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://mespoilus.com';
      const animalLabels: Record<string, string> = { chien: 'chien', chat: 'chat', oiseau: 'oiseau', rongeur: 'rongeur', reptile: 'reptile' };
      const animalLabel = animalLabels[post.animal_type as string] ?? (post.animal_type as string);

      for (const alert of (alerts ?? []) as { email: string; confirm_token: string; animal: string; country: string }[]) {
        const matchAnimal  = alert.animal === 'tous' || alert.animal === (post.animal_type as string);
        const matchCountry = alert.country === 'tous' || (post.region as string ?? '').includes(alert.country);
        if (!matchAnimal || !matchCountry) continue;

        const unsubUrl = `${appUrl}/api/adoption/alerts/unsubscribe?token=${alert.confirm_token}`;
        await sendEmail({
          to: alert.email,
          subject: `Nouvelle annonce d'adoption : un ${animalLabel} cherche un foyer`,
          html: emailWrapper('Nouvelle annonce d\'adoption', `
            <p>Un <strong>${animalLabel}</strong> cherche un foyer${post.region ? ` en <strong>${post.region}</strong>` : ''} !</p>
            <p style="text-align:center;margin:24px 0">
              <a href="${appUrl}/adoption" style="background:#ea580c;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Voir les annonces</a>
            </p>
            <p style="font-size:11px;color:#9ca3af;text-align:center">
              <a href="${unsubUrl}" style="color:#9ca3af">Se desinscrire de ces alertes</a>
            </p>
          `),
        }).catch(() => {});
      }
    } catch (alertErr) {
      console.error('[moderation] alerts send error:', alertErr);
    }

    // Après la réponse (l'approbation reste instantanée) : partage Facebook + Instagram, puis
    // email au déposant, qui ne mentionne les réseaux que si le partage a réussi.
    after(async () => {
      await pingIndexNowPaths([`/adoption/${id}`, '/adoption']);
      const share = await shareAdoptionPost(id).catch((err) => {
        console.error('[moderation] partage réseaux:', err);
        return { ok: false };
      });
      try {
        await sendAdoptionOnlineEmail({
          id,
          email: post.email as string,
          posterName: post.poster_name as string,
          animalType: post.animal_type as string,
          region: post.region as string | null,
          deleteToken,
          shared: share.ok,
        });
      } catch (mailErr) {
        console.error('[moderation] approve mail error:', mailErr);
      }
    });
  }

  revalidatePath('/adoption-admin');
  revalidatePath('/'); // aperçu des annonces sur l'accueil (page en cache depuis le 03/12/2026)
}

async function sharePost(id: string) {
  'use server';
  await shareAdoptionPost(id);
  revalidatePath('/adoption-admin');
}

async function rejectPost(id: string, formData: FormData) {
  'use server';
  const reason = (formData.get('reason') as string)?.trim() ?? '';
  const supabase = createAdminClient();

  const { data: post } = await supabase
    .from('adoption_posts')
    .select('email, poster_name, animal_type, region')
    .eq('id', id)
    .single();

  await supabase
    .from('adoption_posts')
    .update({ status: 'rejected', updated_at: new Date().toISOString() })
    .eq('id', id);

  if (post) {
    try {
      await sendEmail({
        to: post.email,
        subject: "Votre annonce d'adoption n'a pas ete retenue",
        html: emailWrapper('Annonce non publiee', `
          <p>Bonjour <strong>${post.poster_name}</strong>,</p>
          <p>Votre annonce d'adoption pour votre <strong>${post.animal_type}</strong> (${post.region}) n'a pas pu être publiee.</p>
          ${reason ? `<div style="background:#fef2f2;border-left:3px solid #ef4444;padding:10px 14px;border-radius:4px;margin:12px 0"><p style="margin:0;font-size:14px"><strong>Raison :</strong> ${reason}</p></div>` : ''}
          <p style="color:#6b7280;font-size:13px">Si vous pensez qu'il s'agit d'une erreur, contactez-nous a <a href="mailto:contact@mespoilus.com" style="color:#ea580c">contact@mespoilus.com</a>.</p>
        `),
      });
    } catch (mailErr) {
      console.error('[moderation] reject mail error:', mailErr);
    }
  }

  revalidatePath('/adoption-admin');
}

async function deletePost(id: string) {
  'use server';
  const supabase = createAdminClient();
  const { data: current } = await supabase.from('adoption_posts').select('poster_name, photo_urls').eq('id', id).single();
  await supabase.from('adoption_posts').update({
    status:         'deleted',
    deleted_at:     new Date().toISOString(),
    deleted_by:     'admin',
    deleted_reason: 'admin',
    poster_name:    firstNameOnly(current?.poster_name), // prénom seul conservé (06/12/2026)
    email:          'supprime@mespoilus.com',
    contact_info:   null,
    photo_urls:     [], // photos supprimées du stockage (06/12/2026)
  }).eq('id', id);
  await removeAdoptionPhotos(supabase, current?.photo_urls as string[] | null);
  revalidatePath('/adoption-admin');
  revalidatePath('/');
}

async function getData(status: string, animal?: string, reason?: string, search?: string) {
  const supabase = createAdminClient();

  let q = supabase
    .from('adoption_posts')
    .select('*')
    .eq('status', status)
    .order(status === 'deleted' ? 'deleted_at' : 'created_at', { ascending: false });

  if (animal && animal !== 'all') q = q.eq('animal_type', animal);

  if (status === 'deleted' && reason && reason !== 'all') {
    if (reason === 'adopted')  q = q.eq('deleted_reason', 'adopted');
    if (reason === 'user')     q = q.eq('deleted_by', 'user').neq('deleted_reason', 'adopted');
    if (reason === 'auto')     q = q.eq('deleted_by', 'cron');
  }

  if (search) {
    q = q.or(`poster_name.ilike.%${search}%,region.ilike.%${search}%,description.ilike.%${search}%`);
  }

  const [postsRes, animalCountsRes, pendingCount, approvedCount, rejectedCount, deletedCount, adoptedRes] = await Promise.all([
    q,
    supabase.from('adoption_posts').select('animal_type').eq('status', status),
    supabase.from('adoption_posts').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    supabase.from('adoption_posts').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
    supabase.from('adoption_posts').select('id', { count: 'exact', head: true }).eq('status', 'rejected'),
    supabase.from('adoption_posts').select('id', { count: 'exact', head: true }).eq('status', 'deleted'),
    // Adoptions déclarées et rôle de Mes Poilus (adopted_via, 03/12/2026)
    supabase.from('adoption_posts').select('adopted_via').eq('deleted_reason', 'adopted'),
  ]);

  const adoption = { total: 0, mespoilus: 0, ailleurs: 0, inconnu: 0, nonRenseigne: 0 };
  for (const r of (adoptedRes.data ?? []) as { adopted_via: string | null }[]) {
    adoption.total++;
    if (r.adopted_via === 'mespoilus') adoption.mespoilus++;
    else if (r.adopted_via === 'ailleurs') adoption.ailleurs++;
    else if (r.adopted_via === 'inconnu') adoption.inconnu++;
    else adoption.nonRenseigne++;
  }

  const animalCounts: Record<string, number> = {};
  for (const row of (animalCountsRes.data ?? [])) {
    animalCounts[row.animal_type] = (animalCounts[row.animal_type] ?? 0) + 1;
  }

  return {
    posts:        (postsRes.data as AdoptionPost[]) ?? [],
    animalCounts,
    adoption,
    statusCounts: {
      pending:  pendingCount.count  ?? 0,
      approved: approvedCount.count ?? 0,
      rejected: rejectedCount.count ?? 0,
      deleted:  deletedCount.count  ?? 0,
    },
  };
}

const ANIMAL_LABELS: Record<string, string> = {
  chien: 'Chien', chat: 'Chat', oiseau: 'Oiseau', rongeur: 'Rongeur', reptile: 'Reptile', autre: 'Autre',
};

const ANIMALS = ['all', 'chien', 'chat', 'oiseau', 'rongeur', 'reptile', 'autre'] as const;
const ANIMAL_NAMES: Record<string, string> = { all: 'Tous', chien: 'Chiens', chat: 'Chats', oiseau: 'Oiseaux', rongeur: 'Rongeurs', reptile: 'Reptiles', autre: 'Autre' };

const DELETE_REASONS = [
  { id: 'all',     label: 'Tous',                  icon: null },
  { id: 'adopted', label: 'Adopté',                icon: Heart },
  { id: 'user',    label: 'Supprimé (utilisateur)', icon: User  },
  { id: 'auto',    label: 'Supprimé auto (60j)',    icon: Bot   },
] as const;

/** Même durée que le cron adoption-cleanup (EXPIRY_DAYS) */
const ADOPTION_EXPIRY_DAYS = 60;

const DELETED_REASON_LABEL: Record<string, { label: string; color: string }> = {
  adopted:      { label: 'Adopté',          color: 'text-emerald-600 bg-emerald-50 border-emerald-200' },
  kept:         { label: 'Gardé par le propriétaire', color: 'text-amber-700 bg-amber-50 border-amber-200' },
  refuge:       { label: 'Confié à un refuge', color: 'text-purple-700 bg-purple-50 border-purple-200' },
  error:        { label: 'Erreur / Autre', color: 'text-gray-600 bg-gray-50 border-gray-200' },
  auto_expired: { label: 'Auto 60j',         color: 'text-blue-600 bg-blue-50 border-blue-200'   },
  admin:        { label: 'Admin',             color: 'text-red-600 bg-red-50 border-red-200'      },
};

const TABS = [
  { id: 'pending',  label: 'En attente' },
  { id: 'approved', label: 'Approuvées' },
  { id: 'rejected', label: 'Rejetées'   },
  { id: 'deleted',  label: 'Supprimées' },
];

interface Props {
  searchParams: Promise<{ status?: string; animal?: string; reason?: string; q?: string }>;
}

export default async function ModerationPage({ searchParams }: Props) {
  const sp = await searchParams;
  const activeStatus = sp.status ?? 'pending';
  const activeAnimal = sp.animal ?? 'all';
  const activeReason = sp.reason ?? 'all';
  const activeSearch = sp.q ?? '';
  const { posts, animalCounts, statusCounts, adoption } = await getData(activeStatus, activeAnimal, activeReason, activeSearch);

  const qParam = activeSearch ? `&q=${encodeURIComponent(activeSearch)}` : '';

  function tabHref(status: string) {
    return `/adoption-admin?status=${status}&animal=${activeAnimal}${qParam}`;
  }
  function animalHref(animal: string) {
    const base = `/adoption-admin?status=${activeStatus}&animal=${animal}${qParam}`;
    return activeStatus === 'deleted' ? `${base}&reason=${activeReason}` : base;
  }
  function reasonHref(reason: string) {
    return `/adoption-admin?status=deleted&animal=${activeAnimal}&reason=${reason}${qParam}`;
  }

  return (
    <div className="px-8 py-8 space-y-5 animate-fade-in">
      <div>
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Adoption</h1>
        <p className="text-gray-500 text-base mt-1">Annonces d'adoption</p>
      </div>

      {/* Bilan des adoptions déclarées par les déposants (page de retrait / email de relance) */}
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800"><strong>{adoption.total}</strong> adoption{adoption.total > 1 ? 's' : ''} déclarée{adoption.total > 1 ? 's' : ''}</span>
        <span className="px-3 py-1.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-800">Grâce à Mes Poilus : <strong>{adoption.mespoilus}</strong></span>
        <span className="px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-gray-700">Ailleurs : <strong>{adoption.ailleurs}</strong></span>
        <span className="px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-gray-700">Ne sait pas : <strong>{adoption.inconnu}</strong></span>
        {adoption.nonRenseigne > 0 && <span className="px-3 py-1.5 rounded-lg bg-gray-50 border border-gray-200 text-gray-500">Non renseigné (avant le 03/12/2026) : {adoption.nonRenseigne}</span>}
      </div>

      {/* Onglets statut */}
      <div className="flex gap-1 border-b border-gray-200">
        {TABS.map(tab => {
          const isActive = tab.id === activeStatus;
          const count = statusCounts[tab.id as keyof typeof statusCounts] ?? 0;
          return (
            <Link key={tab.id} href={tabHref(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                isActive ? 'border-orange-500 text-orange-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.label}
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center ${
                isActive ? 'bg-orange-100 text-orange-600' : 'bg-gray-100 text-gray-500'
              }`}>
                {count}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Recherche */}
      <ModerationSearchInput
        key={`${activeStatus}-${activeAnimal}-${activeReason}`}
        defaultValue={activeSearch}
        status={activeStatus}
        animal={activeAnimal}
        reason={activeReason}
      />

      {/* Filtre animal */}
      <div className="flex flex-wrap gap-1.5">
        {ANIMALS.map(a => {
          const isActive = a === activeAnimal;
          const count = a === 'all' ? null : (animalCounts[a] ?? 0);
          return (
            <Link key={a} href={animalHref(a)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                isActive ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {ANIMAL_NAMES[a]}
              {count !== null && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center ${
                  isActive ? 'bg-white/30 text-white' : 'bg-gray-200 text-gray-500'
                }`}>
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {/* Filtre raison (onglet supprime uniquement) */}
      {activeStatus === 'deleted' && (
        <div className="flex flex-wrap gap-1.5">
          {DELETE_REASONS.map(r => {
            const isActive = r.id === activeReason;
            const Icon = r.icon;
            return (
              <Link key={r.id} href={reasonHref(r.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  isActive ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {Icon && <Icon size={11} strokeWidth={1.5} />}
                {r.label}
              </Link>
            );
          })}
        </div>
      )}

      {/* Compteur */}
      <p className="text-sm text-gray-400">{posts.length} annonce{posts.length !== 1 ? 's' : ''}</p>

      {/* Liste */}
      {posts.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-2xl border border-gray-200">
          <p className="text-gray-500">Aucune annonce dans cette catégorie.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {posts.map(post => {
            const approve      = approvePost.bind(null, post.id);
            const rejectWithId = rejectPost.bind(null, post.id);
            const deleteWithId = deletePost.bind(null, post.id);
            const shareWithId  = sharePost.bind(null, post.id);
            const date         = formatDistanceToNow(new Date(post.created_at), { addSuffix: true, locale: fr });
            const animalLabel  = ANIMAL_LABELS[post.animal_type] ?? post.animal_type;
            const deletedInfo  = post.deleted_reason ? DELETED_REASON_LABEL[post.deleted_reason] : null;

            return (
              <div key={post.id} className={`bg-white border rounded-2xl overflow-hidden ${activeStatus === 'deleted' ? 'border-gray-200 opacity-80' : 'border-gray-200'}`}>

                {/* Photos */}
                {post.photo_urls?.length > 0 && (
                  <div className="grid grid-cols-5 gap-0.5 bg-gray-100">
                    {post.photo_urls.slice(0, 5).map((url, i) => (
                      <div key={i} className="relative aspect-square overflow-hidden bg-gray-200">
                        <Image src={url} alt="" fill unoptimized className="object-cover" sizes="(max-width: 640px) 20vw, 12vw" />
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                      <span className="capitalize">{animalLabel}</span>
                      {post.breed && <span className="text-gray-500 font-normal">· {post.breed}</span>}
                    </span>
                    <span className="text-[10px] text-gray-400 shrink-0">{date}</span>
                  </div>

                  {/* Badge suppression */}
                  {activeStatus === 'deleted' && deletedInfo && (
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${deletedInfo.color}`}>
                        {deletedInfo.label}
                      </span>
                      {post.deleted_at && (
                        <span className="text-[10px] text-gray-400 flex items-center gap-1">
                          <Clock size={10} />
                          {formatDistanceToNow(new Date(post.deleted_at), { addSuffix: true, locale: fr })}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="text-xs text-gray-700 space-y-0.5">
                    {post.age    && <p>Âge : {post.age} {post.gender !== 'inconnu' ? `· ${post.gender}` : ''}</p>}
                    <p>Ville : {post.region}</p>
                    {activeStatus === 'deleted' && post.poster_name && post.poster_name !== 'Anonymisé' && (
                      <p>Prénom : {post.poster_name}</p>
                    )}
                    {/* Temps restant avant le retrait automatique (cron adoption-cleanup : 60 jours après le dépôt), 06/12/2026 */}
                    {activeStatus === 'approved' && (() => {
                      const expiry = new Date(new Date(post.created_at).getTime() + ADOPTION_EXPIRY_DAYS * 86_400_000);
                      const days = Math.ceil((expiry.getTime() - Date.now()) / 86_400_000);
                      return (
                        <p className={`font-semibold ${days <= 7 ? 'text-red-600' : 'text-emerald-700'}`}>
                          {days > 0
                            ? `Retrait automatique dans ${days} jour${days > 1 ? 's' : ''} (le ${format(expiry, 'dd/MM/yyyy')})`
                            : 'Retrait automatique cette nuit'}
                        </p>
                      );
                    })()}
                    {activeStatus !== 'deleted' && (
                      <>
                        <p>Par : {post.poster_name}</p>
                        <p>Email : {post.email}</p>
                        <p>Tél : {post.contact_info}</p>
                      </>
                    )}
                  </div>

                  {activeStatus !== 'deleted' && (
                    <>
                      <p className="text-xs text-gray-700 line-clamp-3"><span className="font-semibold">Description : </span>{post.description}</p>
                      {post.reason && (
                        <p className="text-xs text-amber-900 line-clamp-2"><span className="font-semibold">Raison : </span>{post.reason}</p>
                      )}
                    </>
                  )}

                  {post.status === 'pending' && (
                    <div className="space-y-2 pt-1">
                      <form action={approve}>
                        <button type="submit" className="w-full px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-600 hover:bg-emerald-100 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1">
                          <CheckCircle2 size={14} strokeWidth={1.5} />
                          Approuver
                        </button>
                      </form>
                      <form action={rejectWithId} className="space-y-1.5">
                        <input name="reason" type="text" required placeholder="Raison du refus (obligatoire)…"
                          className="w-full bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-red-300 focus:ring-1 focus:ring-red-200"
                        />
                        <button type="submit" className="w-full px-3 py-1.5 bg-red-50 border border-red-200 text-red-500 hover:bg-red-100 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1">
                          <XCircle size={14} strokeWidth={1.5} />
                          Rejeter
                        </button>
                      </form>
                    </div>
                  )}

                  {post.status === 'approved' && (
                    post.shared_at ? (
                      <p className="text-xs text-pink-600 flex items-center gap-1 pt-1">
                        <Share2 size={13} strokeWidth={1.5} />
                        Partagée sur Facebook et Instagram le {format(new Date(post.shared_at), 'dd/MM/yyyy')}
                      </p>
                    ) : (
                      <form action={shareWithId} className="pt-1">
                        <button type="submit" className="w-full px-3 py-1.5 bg-pink-50 border border-pink-200 text-pink-600 hover:bg-pink-100 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1">
                          <Share2 size={14} strokeWidth={1.5} />
                          Partager sur Facebook et Instagram
                        </button>
                      </form>
                    )
                  )}

                  {activeStatus !== 'deleted' && (
                    <div className="flex gap-2 pt-1 border-t border-gray-100">
                      <Link href={`/adoption-admin/${post.id}/edit`}
                        className="flex-1 px-3 py-1.5 bg-gray-50 border border-gray-200 text-gray-600 hover:bg-gray-100 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1">
                        <Pencil size={13} strokeWidth={1.5} />
                        Modifier
                      </Link>
                      <DeletePostButton action={deleteWithId} />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
