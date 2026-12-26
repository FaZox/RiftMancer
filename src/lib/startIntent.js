// @ts-check
import { t } from './i18n.js';

export const START_INTENTS = {
  collection: t('nav.gerer_ma_collection'),
  deck: t('nav.construire_un_deck'),
  friends: t('nav.jouer_entre_amis'),
  tournament: t('nav.preparer_un_tournoi'),
};

/** Style de jeu fixé par chaque intention (PLAN-10-SUR-10, L2) : une seule question d'accueil. */
export const INTENT_STYLE = { collection: 'amis', deck: 'amis', friends: 'amis', tournament: 'compet' };
export const FIRST_STEPS_KEY = 'rf_first_steps_done';

export function resolveStartIntent(intent) {
  switch (intent) {
    case 'collection': return { universe: 'collection', page: 'collection', style: INTENT_STYLE.collection };
    case 'deck': return { universe: 'jeux', page: 'decks', style: INTENT_STYLE.deck };
    case 'friends': return { universe: 'jeux', page: 'qg', style: INTENT_STYLE.friends };
    case 'tournament': return { universe: 'jeux', page: 'qg', style: INTENT_STYLE.tournament };
    // Destinations des boutons de « Premiers pas »
    case 'scan': return { universe: 'collection', page: 'scan' };
    case 'import': return { universe: 'collection', page: 'collection' };
    case 'search': return { universe: 'collection', page: 'collection', action: 'add' };
    case 'value': return { universe: 'collection', page: 'value' };
    case 'boxes': return { universe: 'collection', page: 'boxes' };
    case 'trades': return { universe: 'collection', page: 'loans' };
    case 'qg': return { universe: 'jeux', page: 'qg' };
    case 'decks': return { universe: 'jeux', page: 'decks' };
    case 'matches': return { universe: 'jeux', page: 'matches' };
    case 'meta': return { universe: 'jeux', page: 'meta' };
    case 'tournois': return { universe: 'jeux', page: 'tournois' };
    default: return null;
  }
}

const A = (label, intent) => ({ label, intent });
/**
 * Panneau « Premiers pas » de chaque intention : 3 étapes courtes, chacune avec ses boutons.
 * Sur téléphone : pas d'import CSV, et Boîtes / Échanges (dans « Plus ») mènent à Collection.
 */
export function firstStepsFor(intent, mobile = false) {
  const back = (i) => (mobile && (i === 'boxes' || i === 'trades') ? 'collection' : i);
  const steps = {
    collection: [
      { title: t('nav.ajoute_tes_cartes'), actions: [A(t('nav.scanner'), 'scan'), A(t('nav.importer_un_csv'), 'import'), A(t('nav.chercher_une_carte'), 'search')] },
      { title: t('nav.vois_ce_qu_elle_vaut'), actions: [A(t('nav.ouvrir_valeur'), 'value')] },
      { title: t('nav.range_la_ou_echange'), actions: [A(t('nav.boites'), 'boxes'), A(t('nav.echanges'), 'trades')] },
    ],
    deck: [
      { title: t('nav.cree_ton_deck'), actions: [A(t('nav.mes_decks'), 'decks')] },
      { title: t('nav.complete_le_avec_tes_cartes'), actions: [A(t('nav.chercher_une_carte'), 'search')] },
      { title: t('nav.teste_le_en_match'), actions: [A(t('nav.matchs'), 'matches')] },
    ],
    friends: [
      { title: t('nav.prepare_vos_decks'), actions: [A(t('nav.mes_decks'), 'decks')] },
      { title: t('nav.lance_une_partie'), actions: [A(t('nav.accueil'), 'qg')] },
      { title: t('nav.note_vos_matchs'), actions: [A(t('nav.matchs'), 'matches')] },
    ],
    tournament: [
      { title: t('nav.prepare_ton_deck'), actions: [A(t('nav.mes_decks'), 'decks')] },
      { title: t('nav.etudie_la_meta'), actions: [A(t('nav.meta'), 'meta')] },
      { title: t('nav.suis_ton_tournoi'), actions: [A(t('nav.tournois'), 'tournois')] },
    ],
  }[intent];
  if (!steps) return [];
  return steps.map(st => ({ ...st, actions: st.actions.filter(a => !(mobile && a.intent === 'import')).map(a => ({ ...a, intent: back(a.intent) })) }));
}
