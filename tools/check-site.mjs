// Contrôles statiques du site (06/12/2026), lancés avant chaque build (npm run check).
// Objectif : empêcher le retour des erreurs relevées par les audits.
//  1. Titre de page qui répète "Mes Poilus" (le layout l'ajoute déjà avec le modèle '%s | Mes Poilus').
//  2. Fautes connues dans les textes affichés (mots sans accent, accords).
//  3. Lettre triplée dans un mot de lien/slug (ex. "onduleee").
import fs from 'fs';
import path from 'path';

const ROOT = 'src';
const TYPOS = [
  [/\bPrecedent\b/, 'Précédent'],
  [/\bVotre coordonnées\b/, 'Vos coordonnées'],
  [/\bSelectionn(er|ez)\b/, 'Sélectionn…'],
  [/\bTelecharg/, 'Télécharg…'],
  [/\bReessay/, 'Réessay…'],
  [/\bAnnee\b/, 'Année'],
  [/\bGenerer\b/, 'Générer'],
  [/\bVerifi(er|ez)\b/, 'Vérifi…'],
];
const errors = [];

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx|ts)$/.test(e.name)) check(p);
  }
}

function check(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const isPage = /(page|layout)\.tsx$/.test(file);
  lines.forEach((l, i) => {
    const at = `${file}:${i + 1}`;
    // 1. titre de metadata (2 espaces d'indentation) ou { title: '...' } retourné
    if (isPage && /^( {2}title: |.*return \{ title: )['"`].*(\||-|–)\s*Mes Poilus['"`]/.test(l)) errors.push(`${at} titre avec "Mes Poilus" en double (le layout l'ajoute) : ${l.trim()}`);
    // 2. fautes connues, hors commentaires
    if (!/^\s*(\/\/|\*|\/\*)/.test(l)) for (const [re, fix] of TYPOS) if (re.test(l) && !/import |from '/.test(l)) errors.push(`${at} faute probable (${fix}) : ${l.trim().slice(0, 100)}`);
    // 3. lettre triplée dans une URL ou un slug
    for (const m of l.matchAll(/(?:href=|\/blog\/|\/races\/|slug: )['"`]?([a-z0-9/-]+)/g)) {
      if (/([a-z])\1\1/.test(m[1])) errors.push(`${at} lettre triplée dans l'adresse : ${m[1]}`);
    }
  });
}

walk(ROOT);
if (errors.length) {
  console.error('\nContrôle du site : ' + errors.length + ' problème(s)\n' + errors.map(e => ' - ' + e).join('\n') + '\n');
  process.exit(1);
}
console.log('Contrôle du site : OK');
