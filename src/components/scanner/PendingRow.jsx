import React, { memo, useState } from 'react';

import CardImage from '../common/CardImage.jsx';

import CardPicker from '../organize/CardPicker.jsx';

import { CONDITIONS, LANGUAGES, isFoilOnly } from '../../data/sampleCards.js';

import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

import { rarityIcon } from '../../lib/symbols.js';

import { tx } from '../../lib/i18n.js';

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
        <input type="checkbox" checked={!!checked} onChange={() => onToggleCheck?.()} aria-label={tx('Sélectionner cette carte')} style={{ width: 18, height: 18, accentColor: '#c8aa6e' }} />
      )}
      <button className="c" onClick={() => onZoom?.(cardData.id)} title={tx('Voir la carte en grand')} aria-label={tx('Voir la carte en grand')} style={{ border: 0, padding: 0, background: 'none', cursor: onZoom ? 'zoom-in' : 'default' }}>
        <CardImage cardData={cardData} />
      </button>
      <div>
        <b>{getLocalizedName(cardData, displayLanguage(language))}</b>
        <small>
          {cardData.setName} · {num} {rIcon && <img src={rIcon} alt="" style={{ width: 11, height: 11, display: 'inline-block', verticalAlign: '-1px' }} />}{' '}
          {unsure
            ? <span className="uq">{tx('pas sûr — ')}<a onClick={() => setSearching(true)}>{tx('laquelle ?')}</a></span>
            : tx('reconnue')}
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
            title={foilOnly ? tx('Toujours foil') : tx('Foil')}
          >✦{!mobile && ` ${tx('Foil')}`}</button>
          <select
            value={condition}
            onChange={(e) => set({ condition: e.target.value })}
            aria-label={tx('État')}
            title={tx('État')}
            style={{ height: mobile ? 30 : 24, padding: '0 4px', border: '1px solid var(--r6)', background: 'none', color: 'var(--r4)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
          >
            {CONDITIONS.map(c => <option key={c.value} value={c.value}>{c.short}</option>)}
          </select>
          {printings.length > 1 && printings.map(p => (
            <button key={p.id} className={p.id === cardData.id ? 'on' : ''} onClick={() => choose(p)} aria-pressed={p.id === cardData.id} title={tx('Même illustration : changer d’édition')}>
              {p.code || p.setName}
            </button>
          ))}
          <span className="stp">
            <button onClick={() => (quantity > 1 ? set({ quantity: quantity - 1 }) : onRemove(index))} aria-label={tx('Retirer un exemplaire')}>−</button>
            <span>{quantity}</span>
            <button onClick={() => set({ quantity: quantity + 1 })} aria-label={tx('Ajouter un exemplaire')}>＋</button>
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
          title={tx('Quelle est la bonne carte ?')}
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
