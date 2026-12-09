'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MessageCircle, Send, Eye, Save, EyeOff, Ban, Plus, ChevronDown, ChevronUp } from 'lucide-react';

export interface Source { label: string; url: string }
export interface QuestionRow {
  id: string; animal: string; breed_slug: string; breed_name: string; question: string; email: string | null;
  status: 'new' | 'answered' | 'ignored'; created_at: string; origine: string;
  question_publique: string | null; reponse_email: string | null; reponse_site: string | null; sources: Source[] | null;
  email_envoye_le: string | null; publiee: boolean; publiee_le: string | null; portee?: 'race' | 'espece'; article_slug?: string | null;
}
export interface BreedOption { animal: string; slug: string; name: string }

const ANIMAL_URL: Record<string, string> = { chien: 'chiens', chat: 'chats', oiseau: 'oiseaux', rongeur: 'rongeurs', reptile: 'reptiles' };
const ANIMAL_LABEL: Record<string, string> = { chien: 'Chiens', chat: 'Chats', oiseau: 'Oiseaux', rongeur: 'Rongeurs', reptile: 'Reptiles' };

async function call(body: Record<string, unknown>) {
  const r = await fetch('/api/admin/breed-questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Erreur');
  return j;
}
const sourcesToText = (s: Source[] | null) => (s ?? []).map(x => `${x.label} | ${x.url}`).join('\n');
const textToSources = (t: string): Source[] =>
  t.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const i = l.lastIndexOf('|');
    return i < 0 ? { label: l, url: '' } : { label: l.slice(0, i).trim(), url: l.slice(i + 1).trim() };
  });
const date = (d: string) => new Date(d).toLocaleString('fr-BE', { dateStyle: 'medium', timeStyle: 'short' });

const champ = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-300';
const bouton = 'inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-1.5 rounded-lg border disabled:opacity-50';

function Carte({ q, onChange }: { q: QuestionRow; onChange: (q: QuestionRow) => void }) {
  const [qp, setQp] = useState(q.question_publique ?? q.question);
  const [repEmail, setRepEmail] = useState(q.reponse_email ?? '');
  const [repSite, setRepSite] = useState(q.reponse_site ?? '');
  const [src, setSrc] = useState(sourcesToText(q.sources));
  const [portee, setPortee] = useState<'race' | 'espece'>(q.portee ?? 'race');
  const [article, setArticle] = useState(q.article_slug ?? '');
  const [ouvert, setOuvert] = useState(q.status === 'new');
  const [suggestion, setSuggestion] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [apercu, setApercu] = useState('');

  const champs = () => ({ id: q.id, question_publique: qp, reponse_email: repEmail, reponse_site: repSite, sources: textToSources(src), portee, article_slug: article });
  async function agir(nom: string, action: string, extra: Record<string, unknown> = {}, maj?: Partial<QuestionRow>, ok?: string) {
    setBusy(nom); setMsg(null);
    try {
      const j = await call({ ...champs(), action, ...extra });
      if (j.html) setApercu(j.html);
      if (maj) onChange({ ...q, question_publique: qp, reponse_email: repEmail, reponse_site: repSite, sources: textToSources(src), portee, article_slug: article.trim() || null, ...maj });
      if (ok) setMsg({ ok: true, t: ok });
    } catch (e) { setMsg({ ok: false, t: e instanceof Error ? e.message : 'Erreur' }); }
    setBusy('');
  }
  async function chercherArticle() {
    setBusy('suggest'); setSuggestion('');
    try {
      const j = await call({ id: q.id, action: 'suggest_article', question_publique: qp });
      if (j.found) { setArticle(j.url); setSuggestion(`Proposé : « ${j.title} ». Vérifiez qu'il convient, puis publiez.`); }
      else setSuggestion("Aucun article ne correspond à ce sujet.");
    } catch (e) { setSuggestion(e instanceof Error ? e.message : 'Erreur'); }
    setBusy('');
  }
  const envoyer = () => {
    const renvoi = !!q.email_envoye_le;
    if (renvoi && !confirm('Un e-mail a déjà été envoyé à ce lecteur. Le renvoyer ?')) return;
    if (!confirm(`Envoyer l'e-mail à ${q.email} ?`)) return;
    agir('send', 'send', { renvoyer: renvoi }, { email_envoye_le: new Date().toISOString(), status: 'answered' }, 'E-mail envoyé.');
  };
  const publier = () => agir('publish', 'publish', {}, { publiee: true, status: 'answered', publiee_le: q.publiee_le ?? new Date().toISOString() },
    q.publiee ? 'Mise à jour.' : (portee === 'espece' ? "Publiée. Visible tout de suite sur la fiche d'origine, sur les autres fiches de l'espèce d'ici une heure au plus." : 'Publiée sur la fiche. La page se rafraîchit toute seule.'));

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/races/${ANIMAL_URL[q.animal]}/${q.breed_slug}`} target="_blank" className="font-bold text-orange-700 hover:underline">{q.breed_name}</Link>
        <span className="text-gray-500">{ANIMAL_LABEL[q.animal] ?? q.animal}</span>
        <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">{q.origine === 'email' ? 'reçue par e-mail' : 'formulaire'}</span>
        {q.publiee && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-800">{q.portee === 'espece' ? `publiée sur toutes les fiches (${(ANIMAL_LABEL[q.animal] ?? q.animal).toLowerCase()})` : 'publiée sur la fiche'}</span>}
        {q.email_envoye_le && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">e-mail envoyé</span>}
        {q.status === 'ignored' && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-200 text-gray-700">ignorée</span>}
        <span className="text-xs text-gray-500 ml-auto">{date(q.created_at)}</span>
        <button type="button" className={`${bouton} border-gray-300 text-gray-800`} onClick={() => setOuvert(o => !o)} aria-expanded={ouvert}>{ouvert ? <><ChevronUp size={14} />Fermer</> : <><ChevronDown size={14} />Ouvrir</>}</button>
      </div>

      {!ouvert && <p className="text-sm text-gray-700 truncate">{q.question}</p>}

      {ouvert && (<>
      <blockquote className="border-l-4 border-orange-400 bg-orange-50 px-4 py-2 text-sm text-gray-800 whitespace-pre-wrap">{q.question}</blockquote>
      <p className="text-xs text-gray-600">Lecteur : {q.email ?? 'aucune adresse e-mail (réponse par e-mail impossible)'}</p>

      <div className="space-y-5">
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-gray-900">1. Pour la fiche (« Questions de nos lecteurs »)</h3>
          <label className="block text-xs text-gray-700">Question anonymisée (retirez prénoms, lieux, détails personnels)
            <textarea className={`${champ} mt-1`} rows={2} value={qp} onChange={e => setQp(e.target.value)} />
          </label>
          <label className="block text-xs text-gray-700">Réponse courte (900 caractères maximum, sans mensonge)
            <textarea className={`${champ} mt-1`} rows={5} value={repSite} onChange={e => setRepSite(e.target.value)} />
            <span className="text-gray-500">{repSite.length} / 900</span>
          </label>
          <label className="block text-xs text-gray-700">Sources, une par ligne : Nom | https://adresse (au moins une)
            <textarea className={`${champ} mt-1 font-mono`} rows={3} value={src} onChange={e => setSrc(e.target.value)} />
          </label>
          <label className="block text-xs text-gray-700">Article du site à proposer (facultatif) : adresse d'un article publié, ex. https://www.mespoilus.com/blog/mon-article
            <input className={`${champ} mt-1`} value={article} onChange={e => setArticle(e.target.value)} placeholder="Laisser vide s'il n'y a pas d'article" />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={`${bouton} border-gray-300 text-gray-800`} disabled={!!busy} onClick={chercherArticle}>{busy === 'suggest' ? 'Recherche…' : 'Chercher un article correspondant (IA)'}</button>
            {suggestion && <span className="text-xs text-gray-700">{suggestion}</span>}
          </div>
          <label className="block text-xs text-gray-700">Où afficher cette question ?
            <select className={`${champ} mt-1`} value={portee} onChange={e => setPortee(e.target.value as 'race' | 'espece')}>
              <option value="race">Uniquement sur la fiche {q.breed_name}</option>
              <option value="espece">Sur toutes les fiches de cette espèce ({(ANIMAL_LABEL[q.animal] ?? q.animal).toLowerCase()})</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={`${bouton} border-green-700 bg-green-700 text-white`} disabled={!!busy} onClick={publier}><MessageCircle size={14} />{busy === 'publish' ? '…' : q.publiee ? 'Mettre à jour la fiche' : 'Publier sur la fiche'}</button>
            {q.publiee && <button className={`${bouton} border-gray-300 text-gray-800`} disabled={!!busy} onClick={() => agir('unpublish', 'unpublish', {}, { publiee: false, publiee_le: null }, 'Retirée de la fiche.')}><EyeOff size={14} />Retirer de la fiche</button>}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2 border-t border-gray-100 pt-5">
          <div className="space-y-2">
          <h3 className="text-sm font-bold text-gray-900">2. Réponse par e-mail (jamais publiée)</h3>
          <textarea className={champ} rows={9} value={repEmail} onChange={e => setRepEmail(e.target.value)} disabled={!q.email}
            placeholder={q.email ? 'Écrivez la réponse. Ligne vide = nouveau paragraphe, "- " en début de ligne = puce, **gras**.' : 'Pas d\'adresse e-mail pour ce lecteur.'} />
          <div className="flex flex-wrap gap-2">
            <button className={`${bouton} border-gray-300 text-gray-800`} disabled={!q.email || !!busy} onClick={() => agir('preview', 'preview')}><Eye size={14} />Prévisualiser</button>
            <button className={`${bouton} border-orange-600 bg-orange-600 text-white`} disabled={!q.email || !!busy} onClick={envoyer}><Send size={14} />{busy === 'send' ? 'Envoi…' : 'Envoyer l\'e-mail'}</button>
          </div>
          </div>
          <div>
            <p className="text-xs text-gray-600 mb-1">Aperçu de l&apos;e-mail :</p>
            {apercu
              ? <iframe title="Aperçu de l'e-mail" srcDoc={apercu} className="w-full h-[560px] border border-gray-200 rounded-lg" />
              : <div className="w-full h-40 border border-dashed border-gray-300 rounded-lg flex items-center justify-center text-xs text-gray-500">Cliquez sur « Prévisualiser » pour voir l&apos;e-mail ici.</div>}
          </div>
        </div>

      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
        <button className={`${bouton} border-gray-300 text-gray-800`} disabled={!!busy} onClick={() => agir('save', 'save', {}, {}, 'Brouillon enregistré.')}><Save size={14} />Enregistrer le brouillon</button>
        {q.status === 'ignored'
          ? <button className={`${bouton} border-gray-300 text-gray-800`} disabled={!!busy} onClick={() => agir('reopen', 'reopen', {}, { status: 'new' }, 'Remise à traiter.')}>Remettre à traiter</button>
          : <button className={`${bouton} border-gray-300 text-gray-800`} disabled={!!busy} onClick={() => confirm('Ignorer cette question ?') && agir('ignore', 'ignore', {}, { status: 'ignored', publiee: false, publiee_le: null })}><Ban size={14} />Ignorer</button>}
        {msg && <span className={`text-sm ${msg.ok ? 'text-green-700' : 'text-red-700'}`}>{msg.t}</span>}
      </div>
      </>)}


    </div>
  );
}

export default function QuestionsAdminClient({ initial, breeds }: { initial: QuestionRow[]; breeds: BreedOption[] }) {
  const [rows, setRows] = useState<QuestionRow[]>(initial);
  const [ajout, setAjout] = useState(false);
  const [fiche, setFiche] = useState('');
  const [question, setQuestion] = useState('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState('');
  const maj = (q: QuestionRow) => setRows(r => r.map(x => (x.id === q.id ? q : x)));

  async function ajouter() {
    setErr('');
    const [animal, slug] = fiche.split('/');
    try {
      const j = await call({ action: 'create', animal, slug, question, email });
      setRows(r => [j.question as QuestionRow, ...r]);
      setFiche(''); setQuestion(''); setEmail(''); setAjout(false);
    } catch (e) { setErr(e instanceof Error ? e.message : 'Erreur'); }
  }

  const aTraiter = rows.filter(r => r.status === 'new');
  const publiees = rows.filter(r => r.publiee);
  const autres = rows.filter(r => r.status !== 'new' && !r.publiee);
  const parAnimal = Object.keys(ANIMAL_LABEL).map(a => ({ a, liste: breeds.filter(b => b.animal === a) }));

  const titre = (t: string, n: number) => (
    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">{t}<span className="text-xs font-bold px-2 py-0.5 rounded-full bg-gray-200 text-gray-800">{n}</span></h2>
  );

  return (
    <div className="px-8 py-8 space-y-8 animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Questions des lecteurs</h1>
          <p className="text-gray-600 text-base mt-1">Réponse par e-mail, et réponse courte publiée sur la fiche de la race.</p>
        </div>
        <button className={`${bouton} border-orange-600 text-orange-700`} onClick={() => setAjout(v => !v)}><Plus size={14} />Ajouter une question reçue par e-mail</button>
      </div>

      {ajout && (
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-3 max-w-3xl">
          <label className="block text-sm text-gray-800">Fiche concernée
            <select className={`${champ} mt-1`} value={fiche} onChange={e => setFiche(e.target.value)}>
              <option value="">Choisir…</option>
              {parAnimal.map(g => (
                <optgroup key={g.a} label={ANIMAL_LABEL[g.a]}>
                  {g.liste.map(b => <option key={b.animal + b.slug} value={`${b.animal}/${b.slug}`}>{b.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-800">Question du lecteur (10 à 1000 caractères)
            <textarea className={`${champ} mt-1`} rows={4} value={question} onChange={e => setQuestion(e.target.value)} />
          </label>
          <label className="block text-sm text-gray-800">E-mail du lecteur (facultatif, pour lui répondre d&apos;ici)
            <input type="email" className={`${champ} mt-1`} value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          {err && <p className="text-sm text-red-700">{err}</p>}
          <button className={`${bouton} border-orange-600 bg-orange-600 text-white`} onClick={ajouter}>Ajouter</button>
        </div>
      )}

      <section className="space-y-3">
        {titre('À traiter', aTraiter.length)}
        {aTraiter.length === 0 ? <p className="text-sm text-gray-500 bg-gray-50 border border-gray-200 rounded-xl p-6 text-center">Aucune question en attente.</p>
          : aTraiter.map(q => <Carte key={q.id} q={q} onChange={maj} />)}
      </section>

      <section className="space-y-3">
        {titre('Publiées sur les fiches', publiees.length)}
        {publiees.map(q => <Carte key={q.id} q={q} onChange={maj} />)}
      </section>

      <section className="space-y-3">
        {titre('Répondues ou ignorées, non publiées', autres.length)}
        {autres.map(q => <Carte key={q.id} q={q} onChange={maj} />)}
      </section>
    </div>
  );
}
