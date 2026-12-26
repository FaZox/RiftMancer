// @ts-check
import { eventTime } from './eventDate.js';
import { getBanlist } from './banlist.js';
import { RULES, validateDeck } from './deckRules.js';
import { hasPlan, planFor } from './opponentNotes.js';
import { validateSidePlan } from './sidePlan.js';
import { resolvePlayedVersion } from './deckVersions.js';
import { t } from './i18n.js';

export function tournamentPrep({ event, deck, availability, opponents = [], matches = [], now = Date.now(), ban = getBanlist(), validate = validateDeck }) {
  const raw = event?.dateIso ?? event?.date ?? '';
  // Une date sans heure vaut pour toute la journée civile locale.
  const date = eventTime(raw);
  if (!Number.isFinite(date) || date < now) return [{ id: 'event', status: 'unknown', reason: t('tournois.aucun_evenement_a_venir'), actionId: 'event' }];
  if (!deck || deck.deleted) return [{ id: 'deck', status: 'blocked', reason: t('tournois.choisis_un_deck_pour_cet_evenement'), actionId: 'decks' }];
  const format = event.gameFormat || deck.format || 'standard';
  const at = new Date(date);
  const civil = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  const checked = validate({ ...deck, format }, { date: civil });
  const validSize = checked.counts.main === RULES.mainMin;
  const compliant = checked.ok && validSize;
  const version = resolvePlayedVersion(deck);
  const knownRules = Boolean(ban?.updatedAt && ban.formats?.[format]);
  const tests = opponents.map(id => ({
    id, count: version.state === 'clean' ? matches.filter(m => !m.deleted && m.deckId === deck.id
      && m.deckVersion === version.n && m.oppLegendId === id).length : 0,
  }));
  const planned = opponents.map(id => ({ id, plan: planFor(deck, id) })).filter(row => hasPlan(row.plan));
  const stale = planned.filter(({ plan }) => { const check = validateSidePlan(deck, plan); return check.stale || check.issues.length; });
  const plans = !opponents.length ? [] : [{ id: 'plans', status: !stale.length && planned.length === opponents.length ? 'ok' : 'attention',
    reason: stale.length ? t('tournois.plans_de_reserve_a_revoir', { n: stale.length })
      : t('tournois.plans_de_reserve_ecrits', { n: planned.length, total: opponents.length }), actionId: 'deck' }];
  return [
    { id: 'rules', status: !knownRules ? 'unknown' : compliant ? 'ok' : 'blocked',
      reason: !knownRules ? t('tournois.regles_indisponibles_pour_ce_format') : compliant ? t('tournois.deck_legal_selon_les_regles_connues') : t('tournois.le_deck_enfreint_les_regles_du'), actionId: 'deck' },
    { id: 'stock', status: !availability ? 'unknown' : availability.missing ? 'attention' : 'ok',
      reason: !availability ? t('tournois.disponibilite_inconnue') : availability.missing ? t('tournois.exemplaire_s_indisponible_s', { n: availability.missing }) : t('tournois.tous_les_exemplaires_sont_disponibles'), actionId: 'deck' },
    { id: 'side', status: checked.counts.side > 0 && checked.counts.side !== RULES.sideboard ? 'attention' : 'ok',
      reason: checked.counts.side > 0 ? t('tournois.verifie_la_reserve_pour_le_format') : t('tournois.reserve_vide'), actionId: 'deck' },
    { id: 'version', status: version.state === 'clean' ? 'ok' : 'attention',
      reason: version.state === 'clean' ? t('tournois.version_jouee_v', { n: version.n }) : t('tournois.la_liste_actuelle_n_a_pas'), actionId: 'deck' },
    { id: 'tests', status: tests.length && tests.every(row => row.count > 0) ? 'ok' : 'attention',
      reason: tests.length ? t('tournois.matchs_joues_avec_cette_version') : t('tournois.choisir_mes_matchups'), tests, actionId: 'opponents' },
    ...plans,
    { id: 'pdf', status: 'attention', reason: t('tournois.generer_la_feuille'), actionId: 'pdf' },
  ];
}

/**
 * Préparation en 3 étapes (PrepWizard, L11) : 1 deck · 2 feuille + légalité · 3 jour J.
 * `validation` : résultat de `validateDeck` (ou null). L'étape 3 n'est atteignable
 * que si un deck est choisi et légal ; chaque étape dit pourquoi elle est bloquée.
 */
export function prepWizardSteps({ deck = null, validation = null } = {}) {
  const chosen = Boolean(deck && !deck.deleted);
  const legal = Boolean(chosen && validation?.ok);
  return [
    { id: 'deck', done: chosen, blocked: false, reason: chosen ? '' : t('tournois.choisis_un_deck_pour_cet_evenement') },
    { id: 'sheet', done: legal, blocked: !chosen,
      reason: !chosen ? t('tournois.choisis_d_abord_un_deck') : legal ? '' : t('tournois.le_deck_doit_etre_legal_avant') },
    { id: 'day', done: false, blocked: !legal, reason: legal ? '' : t('tournois.complete_les_etapes_precedentes') },
  ];
}
