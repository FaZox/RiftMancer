import React, { memo, useState } from 'react';

import CardImage from '../common/CardImage.jsx';

import CardPicker from '../organize/CardPicker.jsx';

import { CONDITIONS, LANGUAGES, isFoilOnly } from '../../data/sampleCards.js';

import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

import { rarityIcon } from '../../lib/symbols.js';

import { t } from '../../lib/i18n.js';

import { printingsOf, rememberPrinting } from '../../lib/printingChoice.js';

const EMPTY = new Map();

const langShort = (l) => LANGUAGES.find(x => x.value === l)?.short || 'EN';

/**
 * A scanned card waiting in « À ajouter » (maquette scanner.html d1 / mobile.html S1) :
 * case à cocher (PC), vignette (clic = zoom), nom en Cinzel, extension · numéro ·
 * gemme · « reconnue » / orange « pas sûr — laquelle ? », boutons EN / FR / CN,
 * ✦ Foil, état (NM ▾), − quantité ＋. An artwork printed in several sets shows
 * them (« Même illustration »): one tap changes the printing, remembered for the
 * next scans (printingChoice.js).
 */
const PendingRow = memo(function PendingRow({ card, index, onUpdate, onRemove, onZoom, checked, onToggleCheck, mobile = false }) {
  const { cardData, quantity, condition, foil, language } = card;
  const foilOnly = isFoilOnly(cardData);
  const set = (patch) => onUpdate(index, patch);
  const [searching, setSearching] = useState(false);
  // Reconnue « pas sûre » : score accepté mais pas parfait → ligne orange « laquelle ? »
  const unsure = card.similarity != null && card.similarity < 0.995;
  const printings = printingsOf(cardData.id);
  const choose = (p) => { if (p.id === cardData.id) return; rememberPrinting(printings, p.id); set({ cardData: p }); };
  const num = String(cardData.collectorNumber || '').split('/')[0].split('-').pop();
  const rIcon = rarityIcon(cardData.rarity);

  const row = (
    <div className={`qi ${unsure ? 'unsure' : ''}`}>
      {!mobile && (
        <input type="checkbox" checked={!!checked} onChange={() => onToggleCheck?.()} aria-label={t('scanner.selectionner_cette_carte')} style={{ width: 18, height: 18, accentColor: '#c8aa6e' }} />
      )}
      <button className="c" onClick={() => onZoom?.(cardData.id)} title={t('scanner.voir_la_carte_en_grand')} aria-label={t('scanner.voir_la_carte_en_grand')} style={{ border: 0, padding: 0, background: 'none', cursor: onZoom ? 'zoom-in' : 'default' }}>
        <CardImage cardData={cardData} />
      </button>
      <div>
        <b>{getLocalizedName(cardData, displayLanguage(language))}</b>
        <small>
          {cardData.setName} · {num} {rIcon && <img src={rIcon} alt="" style={{ width: 11, height: 11, display: 'inline-block', verticalAlign: '-1px' }} />}{' '}
          {unsure
            ? <span className="uq">{t('scanner.pas_sur')}<a onClick={() => setSearching(true)}>{t('scanner.laquelle')}</a></span>
            : t('scanner.reconnue_2')}
        </small>
        <div className="opts" style={mobile ? undefined : undefined}>
          {LANGUAGES.map(l => (
            <button key={l.value} className={language === l.value ? 'on' : ''} onClick={() => set({ language: l.value })} aria-pressed={language === l.value}>{langShort(l.value)}</button>
          ))}
          <button
            className={foil || foilOnly ? 'on' : ''}
            onClick={() => !foilOnly && set({ foil: !foil })}
            disabled={foilOnly}
            aria-pressed={foil || foilOnly}
            title={foilOnly ? t('scanner.toujours_foil') : t('cartes.foil')}
          >✦{!mobile && ` ${t('cartes.foil')}`}</button>
          <select
            value={condition}
            onChange={(e) => set({ condition: e.target.value })}
            aria-label={t('collection.etat')}
            title={t('collection.etat')}
            style={{ height: mobile ? 30 : 24, padding: '0 4px', border: '1px solid var(--r6)', background: 'none', color: 'var(--r4)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            {CONDITIONS.map(c => <option key={c.value} value={c.value}>{c.short}</option>)}
          </select>
          {printings.length > 1 && printings.map(p => (
            <button key={p.id} className={p.id === cardData.id ? 'on' : ''} onClick={() => choose(p)} aria-pressed={p.id === cardData.id} title={t('scanner.meme_illustration_changer_d_edition')}>
              {p.code || p.setName}
            </button>
          ))}
          <span className="stp">
            <button onClick={() => (quantity > 1 ? set({ quantity: quantity - 1 }) : onRemove(index))} aria-label={t('scanner.retirer_un_exemplaire')}>−</button>
            <span>{quantity}</span>
            <button onClick={() => set({ quantity: quantity + 1 })} aria-label={t('collection.ajouter_un_exemplaire')}>＋</button>
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {row}
      {searching && (
        <CardPicker
          title={t('scanner.quelle_est_la_bonne_carte')}
          initialQuery={cardData.name}
          ownedByCard={EMPTY}
          onPick={(c) => { setSearching(false); set({ cardData: c, similarity: 1 }); }}
          onClose={() => setSearching(false)}
        />
      )}
    </>
  );
});

export default PendingRow;
