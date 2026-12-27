/** Retire les guillemets qui entourent toute une valeur ("...", '...', «...», “...”), et les \" échappés. */
export function unquote(v: string): string {
  const s = v.trim();
  const m = s.match(/^(["'«“])\s*([\s\S]*?)\s*(["'»”])$/);
  if (!m) return s;
  const pair: Record<string, string> = { '"': '"', "'": "'", '«': '»', '“': '”' };
  if (pair[m[1]] !== m[3]) return s;
  return m[2].replace(/\\"/g, '"').trim();
}
