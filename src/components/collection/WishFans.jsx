// Wishes as fans of real cards grouped by deck (then by set), + the empty-list scrolls.
import React from 'react';
import { euro } from '../../lib/prices.js';
import { wishDeckIndex } from '../../lib/deckWishes.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { displayName, displayLanguage } from '../../lib/cardLocale.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { t } from '../../lib/i18n.js';

/** Identifiants des cartes souhaitées qui servent à au moins un deck suivi. */
export function deckWishIds(wishItems, decks, labels) {
  const { links } = wishDeckIndex(wishItems, decks, id => getMatcher().getCardData(id));
  const ids = new Set();
  for (const [cardId, deckIds] of links) if ((deckIds || []).some(k => labels.has(k))) ids.add(cardId);
  return ids;
}

/** goal : 'decks' (groupé par deck) ou 'collection' (groupé par extension). */
export function groupWishRows(rows, wishItems, decks, labels, goal = 'decks') {
  const { links } = wishDeckIndex(wishItems, decks, id => getMatcher().getCardData(id));
  const groups = new Map();
  const add = (key, label, r) => {
    if (!groups.has(key)) groups.set(key, { key, label, rows: [] });
    groups.get(key).rows.push(r);
  };
  for (const r of rows) {
    const deckId = goal === 'decks' ? (links.get(r.cardId) || []).find(k => labels.has(k)) : null;
    if (deckId) add('d:' + deckId, t('collection.pour', { deck: labels.get(deckId) }), r);
    else add('s:' + (r.cardData?.set || ''), r.cardData?.set ? t('collection.completer', { extension: r.cardData.set }) : t('cartes.autres'), r);
  }
  const all = [...groups.values()];
  return [...all.filter(g => g.key.startsWith('d:')), ...all.filter(g => !g.key.startsWith('d:'))];
}

export default function WishFans({ groups, onOpen, onReceived }) {
  const lang = displayLanguage();
  return (
    <div className="whunt">
      {groups.map(g => {
        const cost = g.rows.reduce((s, r) => s + (r.cost || 0), 0);
        const n = g.rows.length;
        return (
          <section key={g.key}>
            <h3>{g.label} <small>{n} {n > 1 ? t('collection.cartes') : t('collection.carte')}{cost > 0 ? ' · ' + euro(cost) : ''}</small></h3>
            <div className="wfan">
              {g.rows.map((r, i) => {
                const mid = (n - 1) / 2;
                const name = displayName(r.cardData, lang);
                return (
                  <div className="wcell" key={r.id}>
                  <button type="button" className={'wcard' + (r.hit ? ' deal' : '') + (r.done ? ' got' : '')}
                    style={{ '--rot': `${Math.max(-6, Math.min(6, (i - mid) * 4))}deg` }}
                    aria-label={`${name}${r.unit != null ? ' · ' + euro(r.unit) : ''}${r.hit ? ' · ' + t('souhaits.sous_mon_prix') : ''}`}
                    onClick={() => onOpen(r.cardId)}>
                    <img src={thumbSrc(r.cardId)} onError={e => handleImageError(e, r.cardId)} alt="" loading="lazy" />
                    <span className="wheart" aria-hidden="true">♥</span>
                    <span className="wtag">{r.hit ? '↓ ' : ''}{r.unit != null ? euro(r.unit) : '—'}</span>
                  </button>
                  {onReceived && r.missing > 0 && (
                    <button type="button" className="wrecv" onClick={() => onReceived(r)}
                      aria-label={t('collection.recue_ajouter_a_ma_collection', { nom: name })} title={t('collection.recue_ajouter_a_ma_collection_2')}>✓ {t('collection.recue')}</button>
                  )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function WishScrolls({ onAction }) {
  const SCROLLS = [
    { id: 'browse', num: 'I', art: 'ogn-265-298', t: t('collection.parcourir_les_cartes'), d: t('collection.touche_le_c_ur_d_une'), b: t('collection.ouvrir_les_cartes') },
    { id: 'sets', num: 'II', art: 'sfd-195-221', t: t('collection.completer_une_extension'), d: t('collection.toutes_les_manquantes_d_origins'), b: t('collection.choisir_une_extension') },
    { id: 'deck', num: 'III', art: 'ven-151-166', t: t('collection.monter_un_deck'), d: t('collection.ce_qui_te_manque_pour_jouer'), b: t('collection.choisir_un_deck') },
  ];
  return (
    <div className="wempty">
      <h3>{t('collection.ta_liste_de_souhaits_est_vide')}</h3>
      <p className="whint">{t('collection.ouvre_une_carte_cartes_collection_et')}</p>
      <div className="wscrolls">
        {SCROLLS.map(s => (
          <button type="button" key={s.id} className="wscroll" onClick={() => onAction(s.id)}>
            <span className="wbg" style={{ backgroundImage: `url(${thumbSrc(s.art)})` }} aria-hidden="true" />
            <span className="wnum" aria-hidden="true">{s.num}</span>
            <h4>{s.t}</h4>
            <p>{s.d}</p>
            <span className="wgold">{s.b}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
