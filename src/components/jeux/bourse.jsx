import React, { useMemo, useState } from 'react';

import { Heart } from 'lucide-react';

import Sheet from '../common/Sheet.jsx';
import { getCardThumbUrl, getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { cardKey, missingCards } from '../../lib/deckRules.js';
import { readSceaux } from '../../lib/cercle.js';
import { myListId, friendSources } from '../../lib/friendLists.js';
import { readNextEvent } from '../../lib/arena.js';
import { copyText } from '../../lib/cardmarket.js';
import { isNative } from '../../lib/nativeAssets.js';
import { lendersFor, autoPicks, togglePick, pickedByLender, borrowedFor, defaultSoiree, dueAfter, dayLabel, loanMessage, borrowRecord } from '../../lib/bourse.js';
import { t, locale } from '../../lib/i18n.js';

/**
 * La Bourse du Cercle (archive/maquettes/PLAN-bourse-cercle.md, maquette A
 * « Carte par carte ») : « Qui me les prête ? » et la liste « J'emprunte » des
 * Prêts. Partagées PC et téléphone.
 */

const cardOf = (id) => getMatcher().getCardData(id);
const keyOf = (id) => cardKey(cardOf(id));
export const cardName = (id) => { const c = cardOf(id); return c ? getLocalizedName(c, displayLanguage()) : id; };
const normName = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const shortDate = (at) => new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });

/** Les manquantes d'un deck, moins ce qui est déjà emprunté pour lui. */
export function stillToFind(deck, copies, loans) {
  const borrowed = borrowedFor(loans, deck.id, keyOf);
  return missingCards(deck, copies).reduce((n, i) => n + Math.max(0, i.quantity - (borrowed.get(cardKey(i.cardData)) || 0)), 0);
}

function Row({ row, picks, onToggle, wishlist }) {
  const wished = wishlist?.byCard.get(row.cardId);
  return (
    <li className="bz-row">
      <img src={getCardThumbUrl(row.cardId)} alt="" loading="lazy" />
      <div>
        <p><b>{cardName(row.cardId)}</b> <small>{t('collection.il_en_manque', { n: row.need })}</small></p>
        <div className="bz-chips">
          {row.lenders.map(l => {
            const q = picks[row.key]?.[l.sealId] || 0;
            return (
              <button key={l.sealId} type="button" className="bz-chip" aria-pressed={q > 0} onClick={() => onToggle(row, l.sealId)}>
                {q > 0 ? `✓ ${l.name} ×${q}` : t('valeur.en_a', { name: l.name, n: l.have })}
              </button>
            );
          })}
          {!row.lenders.length && <span className="bz-chip none">{t('valeur.personne_ne_l_a_en_double')}</span>}
          {!row.lenders.length && wishlist && (
            <button type="button" className="bz-chip" aria-pressed={!!wished} onClick={() => wishlist.setWanted(row.cardId, Math.max(wished?.quantity || 0, row.need))}>
              <Heart size={13} aria-hidden="true" /> {wished ? t('valeur.dans_les_souhaits') : t('collection.souhait')}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function LenderSheet({ deck, org, copies, wishlist, notify, onClose }) {
  // sceaux du Cercle ET listes d'Échanges : la plus récente par personne
  const seals = useMemo(() => friendSources(org.people.items, readSceaux()), [org.people.items]);
  const [day, setDay] = useState(() => defaultSoiree(readNextEvent()));
  const [chosen, setChosen] = useState({ sig: '', picks: {} });
  const missing = useMemo(() => missingCards(deck, copies).map(i => ({ cardId: i.cardData.id, quantity: i.quantity })), [deck, copies]);
  const borrowed = useMemo(() => borrowedFor(org.loans.items, deck.id, keyOf), [org.loans.items, deck.id]);
  const rows = useMemo(() => lendersFor(missing, seals, { keyOf, borrowed, selfId: myListId() }), [missing, seals, borrowed]);
  const sig = rows.map(r => `${r.key}:${r.need}`).join('|');
  const picks = chosen.sig === sig ? chosen.picks : autoPicks(rows);
  const groups = pickedByLender(rows, picks);
  const total = groups.reduce((n, g) => n + g.total, 0);
  const need = rows.reduce((n, r) => n + r.need, 0);
  const found = rows.reduce((n, r) => n + Math.min(r.need, r.lenders.reduce((s, l) => s + l.have, 0)), 0);
  const already = [...borrowed.values()].reduce((n, v) => n + v, 0);
  const due = dueAfter(day);
  const sources = [...new Map(rows.flatMap(r => r.lenders).map(l => [l.sealId, l])).values()];

  const note = () => {
    const people = [...org.people.items];
    for (const g of groups) {
      let person = people.find(p => normName(p.name) === normName(g.name));
      if (!person) { person = org.people.save({ name: g.name, note: '' }); people.push(person); }
      org.loans.save(borrowRecord({ personId: person.id, deckId: deck.id, items: g.items, day }));
    }
    notify?.(isNative
      ? t('valeur.emprunt_note_rappel_a_rendre_le', { date: dayLabel(due) })
      : t('valeur.emprunt_note_a_rendre_le', { date: dayLabel(due) }), 'success');
    onClose();
  };
  const copy = async () => {
    const ok = await copyText(groups.map(g => loanMessage(g, cardName, day)).join('\n\n'));
    notify?.(ok ? t('valeur.message_copie_collez_le_dans_discord') : t('valeur.copie_impossible'), ok ? 'success' : 'error');
  };

  const footer = total > 0 ? (
    <div className="bz-foot">
      <p><b>{total > 1 ? t('valeur.cartes_choisies', { n: total }) : t('valeur.1_carte_choisie')}</b> <small>{groups.map(g => `${g.name} (${g.total})`).join(', ')}</small></p>
      <label>{t('valeur.soiree_du')} <input type="date" value={day} onChange={e => setDay(e.target.value)} className="input-field" />
        {due && <small>{t('collection.a_rendre_le', { date: dayLabel(due) })}</small>}</label>
      <div>
        <button type="button" className="btn-primary" disabled={!due} onClick={note}>{t('valeur.noter_l_emprunt')}</button>
        <button type="button" className="btn-ghost" onClick={copy}>{t('valeur.copier_le_message')}</button>
      </div>
    </div>
  ) : null;

  return (
    <Sheet open title={t('valeur.qui_me_les_prete')} onClose={onClose} footer={footer}>
      <div className="bz">
        <p className="bz-sub">{deck.name} · {need === 0 ? t('valeur.rien_a_emprunter') : t('valeur.trouvee_s_sur', { n: found, need })}{already > 0 ? ` · ${t('valeur.deja_empruntee_s', { n: already })}` : ''}</p>
        {!seals.length && <p className="bz-empty">{t('valeur.aucun_sceau_ni_liste_recu_echangez')}</p>}
        <ul>
          {rows.map(r => <Row key={r.key} row={r} picks={picks} wishlist={wishlist} onToggle={(row, id) => setChosen({ sig, picks: togglePick(row, picks, id) })} />)}
        </ul>
        {sources.length > 0 && (
          <p className="bz-src">{t('valeur.d_apres_les_sceaux_et_listes', { list: sources.map(l => (l.at ? `${l.name} (${shortDate(l.at)})` : l.name)).join(', ') })}</p>
        )}
      </div>
    </Sheet>
  );
}

