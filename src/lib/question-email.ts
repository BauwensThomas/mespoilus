/** E-mail de réponse à une question de lecteur (page admin /questions-admin, 09/12/2026). */

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Texte brut -> HTML : paragraphes (ligne vide), listes ("- "), **gras**. Tout est échappé avant. */
function reponseVersHtml(texte: string): string {
  const gras = (s: string) => escapeHtml(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return texte.trim().split(/\n{2,}/).map(bloc => {
    const lignes = bloc.split('\n').map(l => l.trim()).filter(Boolean);
    if (lignes.length > 0 && lignes.every(l => l.startsWith('- '))) {
      return `<ul style="margin:0 0 16px;padding-left:22px">${lignes.map(l => `<li style="margin:0 0 6px">${gras(l.slice(2))}</li>`).join('')}</ul>`;
    }
    return `<p style="margin:0 0 16px">${lignes.map(gras).join('<br>')}</p>`;
  }).join('');
}

export function questionEmailHtml(p: { breedName: string; question: string; reponse: string; ficheUrl: string; article?: { title: string; url: string } }): string {
  const etiquette = 'margin:0 0 6px;font-size:12px;font-weight:bold;letter-spacing:.06em;text-transform:uppercase;color:#9a3412';
  return `<div style="background:#f5f1ea;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb">
<div style="background:#ea580c;padding:18px 24px"><span style="color:#ffffff;font-size:20px;font-weight:bold">Mes Poilus</span></div>
<div style="padding:24px;color:#1f2937;font-size:15px;line-height:1.6">
<p style="margin:0 0 16px">Bonjour,</p>
<p style="margin:0 0 20px">Merci pour votre question sur la fiche ${escapeHtml(p.breedName)}. Voici notre réponse.</p>
<p style="${etiquette}">Votre question</p>
<blockquote style="margin:0 0 24px;padding:10px 16px;border-left:4px solid #ea580c;background:#fff7ed;color:#374151;white-space:pre-wrap">${escapeHtml(p.question)}</blockquote>
<p style="${etiquette}">Notre réponse</p>
${reponseVersHtml(p.reponse)}
<p style="margin:0 0 16px">Vous pouvez répondre directement à ce message si vous avez une autre question.</p>
<p style="margin:0 0 20px">Cordialement,<br>Thomas<br>Mes Poilus</p>
${p.article ? `<p style="margin:0 0 12px">Pour aller plus loin : <a href="${escapeHtml(p.article.url)}" style="color:#ea580c;font-weight:bold">${escapeHtml(p.article.title)}</a></p>` : ''}
<p style="margin:0"><a href="${escapeHtml(p.ficheUrl)}" style="color:#ea580c;font-weight:bold">Voir la fiche ${escapeHtml(p.breedName)}</a></p>
</div>
<div style="padding:16px 24px 0;background:#f9fafb;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280">Retrouvez-nous aussi sur<br><div style="margin-top:8px"><a href="https://www.instagram.com/mespoilusofficiel/" style="display:inline-block;margin:0 4px;background:#e1306c;color:#ffffff;font-size:12px;font-weight:bold;padding:6px 14px;border-radius:6px;text-decoration:none">Instagram</a><a href="https://www.facebook.com/profile.php?id=61589487954538" style="display:inline-block;margin:0 4px;background:#1877f2;color:#ffffff;font-size:12px;font-weight:bold;padding:6px 14px;border-radius:6px;text-decoration:none">Facebook</a><a href="https://www.pinterest.com/mespoilus_officiel/" style="display:inline-block;margin:0 4px;background:#e60023;color:#ffffff;font-size:12px;font-weight:bold;padding:6px 14px;border-radius:6px;text-decoration:none">Pinterest</a></div></div>
<div style="padding:14px 24px;background:#f9fafb;font-size:12px;color:#6b7280">Cet e-mail répond à une question posée sur mespoilus.com. Les informations de Mes Poilus ne remplacent pas l'avis d'un vétérinaire ou d'un autre professionnel.</div>
</div>
</div>`;
}
