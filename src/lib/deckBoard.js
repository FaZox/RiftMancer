// @ts-check
/**
 * Planche de deck (PLAN-planche-deck.md § 4) — mise en page PURE, seule source
 * de positions pour le DOM, la mini-carte et l'export PNG : l'export est
 * identique à l'écran. Aucune dépendance au navigateur (testable sous Node).
 *
 * Entrée : le modèle de deck de l'app { legendId, championId,
 * cards: [{ cardId, quantity, zone }] } (mes decks ET decks de tournois via
 * rfrCodeToDeck) + getCard(id) → cardData | null (catalogue).
 *
 * Toutes les coordonnées sont en « px de planche » : la planche fait toujours
 * BOARD_W = 2000 px de large (largeur du PNG « 2000 »).
 */

import { t } from './i18n.js';
import { getLocalizedName, displayLanguage } from './cardLocale.js';

export const BOARD_W = 2000;      // largeur logique (px de planche) = largeur du PNG « 2000 »
export const BOARD_PAD = 40;
export const CARD_W = 182;        // carte de la grille ; hauteur = round(CARD_W * 88 / 63)
export const CARD_H = Math.round(CARD_W * 88 / 63);
export const CARD_GAP = 14;
export const LEFT_W = 340;        // colonne gauche
export const GRID_X = 420;        // début de la grille

const GRID_TOP = 150;
const TITLE_Y = 40;
const LEGEND_TOP = 170;

/** Couleurs / libellés courts des domaines (maquette deck-planche.html). */
export const DOMAIN_HEX = { calm: '#3ddc97', mind: '#4aa3ff', fury: '#ff5a4e', body: '#e8834a', chaos: '#b48cff', order: '#e8c973', colorless: '#8a93a6' };
export const DOMAIN_SHORT = { calm: 'C', mind: 'E', fury: 'F', body: 'Co', chaos: 'Ch', order: 'O', colorless: '–' };
const DOMAIN_LABEL = {
  fury: () => t('cartes.fureur'),
  calm: () => t('cartes.calme'),
  mind: () => t('cartes.esprit'),
  body: () => t('cartes.corps'),
  chaos: () => t('cartes.chaos'),
  order: () => t('cartes.ordre'),
  colorless: () => t('cartes.incolore'),
};

/** Libellé FR/EN d'un domaine (les clés existent déjà dans src/i18n/en.js). */
export const domainName = (d) => (DOMAIN_LABEL[d] || DOMAIN_LABEL.colorless)();

/** Empreinte courte (6 hexa) d'une liste ordonnée « zone:cardId:qty ». */
function hashKey(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, '0').slice(0, 6);
}

/**
 * Mise en page d'un deck sur la planche.
 * @param deck  — { legendId, championId, cards: [{ cardId, quantity, zone }] }
 * @param getCard  (cardId) => cardData | null
 * @param opts  — { title, subtitle, footer } — textes affichés (sinon titre vide,
 *              sous-titre = domaines des runes, pied = opts.footer)
 * @returns — { W, H, key, title, panel, items, runes, sep, footer, unknown }
 */
export function layoutBoard(deck, getCard, { title = '', subtitle, footer = '' } = /** @type {any} */ ({})) {
  const has = (id) => (id ? getCard(id) : null);
  const cards = Array.isArray(deck?.cards) ? deck.cards : [];
  const legend = has(deck?.legendId);
  const champion = has(deck?.championId);
  const byZone = (z) => cards.filter(c => c.zone === z);
  let unknown = 0;
  // Entrées inconnues du catalogue : ignorées et comptées (en exemplaires).
  const known = (list) => list.filter(c => {
    const ok = !!has(c.cardId);
    if (!ok) unknown += Math.max(1, c.quantity | 0);
    return ok;
  });

  const nameOf = (card) => getLocalizedName(card, displayLanguage()) || card?.name || '';
  // Grille : champion d'abord, puis main trié par énergie (null en dernier), puis nom localisé.
  const byCost = (a, b) => ((a.card.energy ?? 99) - (b.card.energy ?? 99)) || nameOf(a.card).localeCompare(nameOf(b.card));
  const gridCards = [
    ...(champion ? [{ cardId: champion.id, quantity: 1, zone: 'champion', card: champion }] : []),
    // Le main contient déjà l'exemplaire du champion (cf. deckRules) : ne pas le compter deux fois.
    ...known(byZone('main'))
      .map(c => ({ ...c, quantity: c.quantity - (champion && c.cardId === champion.id ? 1 : 0), card: has(c.cardId) }))
      .filter(c => c.quantity > 0)
      .sort(byCost),
  ];
  const sideCards = known(byZone('side')).map(c => ({ ...c, card: has(c.cardId) })).sort(byCost);

  const perRow = Math.floor((BOARD_W - GRID_X - BOARD_PAD + CARD_GAP) / (CARD_W + CARD_GAP));

  const items = [];
  gridCards.forEach((c, i) => items.push({
    cardId: c.cardId, qty: c.quantity, zone: c.zone, rot: false,
    x: GRID_X + (i % perRow) * (CARD_W + CARD_GAP),
    y: GRID_TOP + Math.floor(i / perRow) * (CARD_H + CARD_GAP),
    w: CARD_W, h: CARD_H,
  }));
  const gridBottom = GRID_TOP + Math.ceil(gridCards.length / perRow) * (CARD_H + CARD_GAP);

  // « RÉSERVE » puis le side (pas de ligne sans side — § 11 Q3).
  let sep = null;
  let sideBottom = gridBottom;
  if (sideCards.length) {
    sep = { y: gridBottom + 30 };
    sideCards.forEach((c, i) => items.push({
      cardId: c.cardId, qty: c.quantity, zone: 'side', rot: false,
      x: GRID_X + (i % perRow) * (CARD_W + CARD_GAP),
      y: sep.y + 40 + Math.floor(i / perRow) * (CARD_H + CARD_GAP),
      w: CARD_W, h: CARD_H,
    }));
    sideBottom = sep.y + 40 + Math.ceil(sideCards.length / perRow) * (CARD_H + CARD_GAP);
  }

  // Colonne gauche : légende, ligne de runes, champs de bataille couchés.
  const LX = BOARD_PAD;
  const panel = { x: LX, y: GRID_TOP, w: LEFT_W, h: 0 };
  if (legend) {
    items.push({
      cardId: legend.id, qty: 1, zone: 'legend', rot: false,
      x: LX + 20, y: LEGEND_TOP, w: LEFT_W - 40, h: Math.round((LEFT_W - 40) * 88 / 63),
    });
  }
  let ly = LEGEND_TOP + Math.round((LEFT_W - 40) * 88 / 63) + 24;
  const runeCards = known(byZone('rune'));
  const runes = runeCards.map((c, i) => {
    const card = has(c.cardId);
    const domain = card?.domain || 'colorless';
    return { cardId: c.cardId, qty: c.quantity, domain, label: domainName(domain), x: LX + 24 + i * 160, y: ly };
  });
  ly += 62;
  const BF_H = Math.round((LEFT_W - 40) * 63 / 88);
  const bfCards = known(byZone('battlefield'));
  bfCards.forEach((c, i) => items.push({
    cardId: c.cardId, qty: c.quantity, zone: 'battlefield', rot: true,
    x: LX + 20, y: ly + i * (BF_H + 16), w: LEFT_W - 40, h: BF_H,
  }));
  ly += bfCards.length * (BF_H + 16);
  panel.h = ly - GRID_TOP + 10;

  const H = Math.max(sideBottom, ly) + 70;

  const key = hashKey([
    ...(deck?.legendId ? [`legend:${deck.legendId}:1`] : []),
    ...(deck?.championId ? [`champion:${deck.championId}:1`] : []),
    ...cards.map(c => `${c.zone}:${c.cardId}:${c.quantity}`),
  ].join('|'));

  return {
    W: BOARD_W,
    H,
    key,
    title: {
      text: title,
      sub: subtitle ?? runes.map(r => r.label).join(' / '),
      x: BOARD_PAD,
      y: TITLE_Y,
    },
    panel,
    items,
    runes,
    sep,
    footer: { text: footer, x: BOARD_W - BOARD_PAD, y: H - 46, align: 'right' },
    unknown,
  };
}

/**
 * Cartes manquantes (possédées par oracle, side compris) :
 * Map<cardId, missing> avec missing = max(0, qté totale − ownedOf(cardId)).
 */
export function boardOwnership(layout, ownedOf) {
  const qtyOf = new Map();
  for (const it of layout.items) qtyOf.set(it.cardId, (qtyOf.get(it.cardId) || 0) + it.qty);
  const missing = new Map();
  for (const [cardId, qty] of qtyOf) missing.set(cardId, Math.max(0, qty - (ownedOf(cardId) || 0)));
  return missing;
}
