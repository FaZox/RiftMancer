// @ts-check
import { groupKey } from './cardsBrowser.js';
import { t } from './i18n.js';
import { rfrCodeToEntries, rfrIdToCardId } from './worldSources.js';
import { deckCollectionSummary } from './worldTournaments.js';

/** Regroupe les listes d'une Légende en versions à partir de leur carte discriminante. */
export function legendVersions(lists = [], getCard = (...args) => null) {
  if (!lists.length) return [];
  const parsed = lists.map(deck => {
    const e = rfrCodeToEntries(deck.code || '');
    const cards = [...e.legend, ...e.champion, ...e.main, ...e.battlefield]
      .map(x => ({ cardId: rfrIdToCardId(x.id, id => !!getCard(id)), quantity: x.qty }))
      .filter(x => x.cardId);
    const unique = new Map();
    for (const card of cards) unique.set(groupKey(getCard(card.cardId)), card);
    return { deck, cards: [...unique.values()] };
  });
  const counts = new Map();
  for (const row of parsed) for (const card of row.cards) {
    const key = groupKey(getCard(card.cardId));
    const value = counts.get(key) || { cardId: card.cardId, n: 0, qty: 0 };
    value.n += 1; value.qty += card.quantity; counts.set(key, value);
  }
  const n = parsed.length;
  const core = [...counts.values()].filter(x => x.n / n >= .9)
    .map(x => ({ ...x, share: x.n / n }))
    .sort((a, b) => b.n - a.n || a.cardId.localeCompare(b.cardId));
  const discriminator = [...counts.values()].filter(x => x.n / n >= .3 && x.n / n <= .7)
    .sort((a, b) => Math.abs(a.n / n - .5) - Math.abs(b.n / n - .5) || a.cardId.localeCompare(b.cardId))[0];
  if (!discriminator) return [{ name: t('meta.version_principale'), n, deck: parsed[0].deck, core }];

  const discKey = groupKey(getCard(discriminator.cardId));
  const variants = new Map();
  const coreKeys = new Set(core.map(c => groupKey(getCard(c.cardId))));
  for (const row of parsed) {
    const withCard = row.cards.some(x => groupKey(getCard(x.cardId)) === discKey);
    const key = withCard ? 'with' : 'without';
    const value = variants.get(key) || { n: 0, deck: row.deck, cards: new Map() };
    for (const card of row.cards) {
      const cardKey = groupKey(getCard(card.cardId));
      if (coreKeys.has(cardKey) || cardKey === discKey) continue;
      const current = value.cards.get(cardKey) || { cardId: card.cardId, n: 0, qty: 0 };
      current.n++; current.qty += card.quantity; value.cards.set(cardKey, current);
    }
    value.n += 1; variants.set(key, value);
  }
  return [...variants.entries()].slice(0, 3).map(([key, value]) => {
    const alternate = [...value.cards.values()].sort((a, b) => b.n - a.n || a.cardId.localeCompare(b.cardId))[0];
    const labelId = key === 'with' ? discriminator.cardId : (alternate?.cardId || discriminator.cardId);
    return ({
    name: `${t('meta.version')} ${getCard(labelId)?.name || labelId}`,
    n: value.n, deck: value.deck,
    core: [...core, ...[...value.cards.values()].filter(c => c.n / value.n >= .9).map(c => ({ ...c, share: c.n / value.n }))],
    discriminator: discriminator.cardId, withCard: key === 'with',
  });
  });
}

/** Parsers for the riftboundfrance row codes used in tests and world feeds. */
export function legendVersionsFromCodes(codes = [], getCard = (...args) => null) {
  return legendVersions(codes.map(code => ({ code })), getCard);
}

export function autoPhases(core = [], getCard = (...args) => null) {
  const ranges = [[1, 3], [4, 6], [7, Infinity]];
  const text = [
    t('meta.tes_cartes_a_1_3_energie'),
    t('meta.au_milieu_de_partie_installe_ta'),
    t('meta.en_fin_de_partie_tes_cartes'),
  ];
  return ranges.map(([lo, hi], i) => ({
    key: ['debut', 'milieu', 'fin'][i], text: core.length ? text[i] : t('meta.aucune_liste_publiee_pour_etablir_un'),
    cards: core.filter(x => { const card = getCard(x.cardId); return card && card.energy >= lo && card.energy <= hi; }).slice(0, 3).map(x => x.cardId),
  }));
}

export function versionOwnership(version, ownedOf, prices, getCard) {
  return version ? deckCollectionSummary(version.deck, ownedOf, prices, getCard) : null;
}

