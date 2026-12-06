/**
 * Prompt du cron des races (06/12/2026) : la fiche est fondée sur le texte d'une page Wikipédia.
 * Les chiffres (taille, poids, espérance de vie, origine) ne doivent venir que de ce texte, sinon le champ
 * reste vide. Pas de prix, pas d'éleveur, pas de faux vécu.
 */
export function breedPromptGrounded(name: string, animalLabel: string, wikiTitle: string, wikiText: string, isDog: boolean): string {
  const tailleRule = isDog
    ? '- "taille_cm" : hauteur au garrot, { "male": "47 à 51 cm", "femelle": "44 à 47 cm" }, UNIQUEMENT si le texte donne ces valeurs ; sinon mets null. "taille_texte" reste [].'
    : '- "taille_texte" : une ou deux lignes courtes (moins de 55 caracteres chacune), par exemple ["Longueur : environ 30 à 40 cm"], UNIQUEMENT si le texte donne la taille ; sinon []. "taille_cm" doit etre null.';
  return `Tu es un expert en bien-etre animal. Redige une fiche race complete et exacte pour : ${name} (${animalLabel}).

TEXTE DE REFERENCE (page Wikipedia "${wikiTitle}") :
"""
${wikiText}
"""

REGLES (absolues) :
- Ecris en francais correct, avec tous les accents (à, é, è, ê, ç...).
- Vouvoiement si tu t'adresses au lecteur. Aucun emoji, aucun tiret long (utilise virgules, deux-points, parentheses).
- Taille, poids, esperance de vie, origine, couleurs, histoire : uniquement ce que dit le texte de reference. Si le texte ne le dit pas, laisse le champ vide (chaine vide, null ou liste vide). Ne complete jamais de memoire un chiffre.
- Ne parle JAMAIS de prix, de budget, de cout d'achat, d'eleveurs, d'elevages, de pedigree ni de LOF.
- Tu es une IA : aucun vecu, aucun temoignage, aucun "nous avons teste".
- "pour_qui" et "pas_pour_qui" : assumes et concrets (mode de vie, espace, temps, famille, autres animaux), 3 elements chacun. Une race a de vraies limites.
- "sante_points" : seulement des problemes documentes dans le texte ou largement connus pour la race, formules prudemment (3 elements).
- Si le texte decrit plusieurs varietes, decris la race en general.
${tailleRule}

Retourne UNIQUEMENT un objet JSON valide (sans markdown, sans commentaires) :
{
  "excerpt": "Une phrase de 80 a 160 caracteres decrivant la race",
  "description": "<p>Histoire et origine.</p><p>Caractere et personnalite.</p><p>Vie quotidienne et conseils pratiques.</p>",
  "genre": "m ou f : genre grammatical du nom de la race en francais (m pour le Whippet, f pour la Couleuvre royale)",
  "origine": "Pays ou region d'origine (vide si le texte ne le dit pas)",
  "taille": "petit ou moyen ou grand ou tres grand",
  "taille_cm": null,
  "taille_texte": [],
  "poids": "X à Y kg (vide si absent du texte)",
  "esperance_vie": "X à Y ans (vide si absent du texte)",
  "caractere": ["trait1", "trait2", "trait3", "trait4", "trait5"],
  "entretien": "2 a 3 phrases sur les soins.",
  "alimentation": "2 a 3 phrases sur les besoins alimentaires.",
  "sante": "2 a 3 phrases sur la robustesse generale.",
  "sante_points": ["point 1", "point 2", "point 3"],
  "pour_qui": ["profil 1", "profil 2", "profil 3"],
  "pas_pour_qui": ["profil 1", "profil 2", "profil 3"],
  "convient_pour": { "appartement": true, "jardin": false, "enfants": true, "debutants": false, "seniors": true },
  "niveau_activite": "faible ou modere ou eleve ou tres eleve"
}`;
}
