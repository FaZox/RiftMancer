/** { domaine: { clé: texte } } → { 'domaine.clé': texte } (un texte est une chaîne ou { one, other } pour un pluriel). */
export function flatten(domains) {
  const out = {};
  for (const [d, entries] of Object.entries(domains)) for (const [k, v] of Object.entries(entries)) out[d + "." + k] = v;
  return out;
}
