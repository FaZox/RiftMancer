// @ts-check
/**
 * Textes des conseils par Légende (public/legend-tips-fr.json, texte rédigé par
 * nous) : { "<legendKey>": { plan, tips: [], play: [], updatedAt } }.
 * Sans texte : une phrase générée depuis les listes du monde.
 */
import { t, locale } from './i18n.js';
import { isHttps, legendDeckAnalysis } from './legendDeckAnalysis.js';

export const MAX_TIPS = 3;

function isLegendSource(source) {
  return typeof source?.label === 'string' && source.label.trim() && isHttps(source.url);
}

export function legendSources(guide) {
  return Array.isArray(guide?.sources) ? guide.sources.filter(isLegendSource) : [];
}

/** Les erreurs de format du fichier (liste vide = valide). Utilisé par les tests. */
export function tipsProblems(data, { getCard } = /** @type {any} */ ({})) {
  const out = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['le fichier doit être un objet'];
  const strings = (l) => Array.isArray(l) && l.length <= MAX_TIPS && l.every(s => typeof s === 'string' && s.trim());
  for (const [k, v] of Object.entries(data)) {
    if (!/^[a-z0-9]+( [a-z0-9]+)*$/.test(k)) out.push(`${k} : clé de Légende invalide`);
    if (typeof v?.plan !== 'string' || !v.plan.trim()) out.push(`${k} : plan manquant`);
    if (!strings(v?.tips) || !v.tips.length) out.push(`${k} : tips (1 à ${MAX_TIPS} textes)`);
    if (v?.play !== undefined && !strings(v.play)) out.push(`${k} : play (${MAX_TIPS} textes au plus)`);
    if (v?.style !== undefined && !['rapide','sorts','milieu'].includes(v.style)) out.push(`${k} : style inconnu`);
    if (v?.difficulty !== undefined && (!Number.isInteger(v.difficulty) || v.difficulty < 1 || v.difficulty > 3)) out.push(`${k} : difficulté entre 1 et 3`);
    if (v?.ability !== undefined && typeof v.ability !== 'string') out.push(`${k} : ability invalide`);
    if (v?.phases !== undefined) for (const phase of ['debut','milieu','fin']) {
      const p=v.phases?.[phase]; if (!p) { out.push(`${k} : phase ${phase} manquante`); continue; }
      if (typeof p.text !== 'string') out.push(`${k} : texte ${phase} invalide`);
      if (p.cards !== undefined && (!Array.isArray(p.cards) || p.cards.some(id=>typeof id!=='string'||(getCard&&!getCard(id))))) out.push(`${k} : cartes ${phase} invalides`);
    }
    if (v?.signatures !== undefined && (!Array.isArray(v.signatures) || v.signatures.some(s=>typeof s.card!=='string'||typeof s.role!=='string'||(getCard&&!getCard(s.card))))) out.push(`${k} : signatures invalides`);
    if (v?.sources !== undefined && (!Array.isArray(v.sources) || legendSources(v).length !== v.sources.length)) out.push(`${k} : sources invalides`);
    if (v?.analysis !== undefined && !legendDeckAnalysis(v, { getCard })) out.push(`${k} : comparatif de decks invalide`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v?.updatedAt || '')) out.push(`${k} : updatedAt (AAAA-MM-JJ)`);
  }
  return out;
}

let cache = null;

/** Le fichier, lu une fois ({} s'il manque ou s'il est illisible). */
export function loadLegendTips(url = '/legend-tips-fr.json', fetchImpl = fetch) {
  cache = cache || fetchImpl(url)
    .then(r => (r.ok ? r.json() : {}))
    .catch(() => { cache = null; return {}; });
  return cache;
}

/** Phrase générée quand aucun texte n'est rédigé (null sans liste). */
export function generatedPlan(brief) {
  if (!brief?.n || brief.avgCost == null) return null;
  const cost = brief.avgCost.toLocaleString(locale(), { maximumFractionDigits: 1 });
  return brief.keywords.length
    ? t('meta.cout_moyen_mots_cles_frequents', { cost, kw: brief.keywords.join(', ') })
    : t('meta.cout_moyen', { cost });
}

/** { plan, tips, written } pour une Légende (`keys` : clé ou clés possibles) ; `mine` : « Comment la jouer ». */
export function tipsFor(data, keys, brief, { mine = false, french = true } = /** @type {any} */ ({})) {
  const k = [].concat(brief?.key || [], keys || []).find(x => data?.[x]);
  const t = french && k ? data[k] : null;
  return {
    plan: t?.plan || generatedPlan(brief),
    tips: ((mine ? t?.play : t?.tips) || []).slice(0, MAX_TIPS),
    written: !!t,
  };
}
