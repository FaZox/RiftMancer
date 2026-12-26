import React, { useState } from 'react';
import { Minus, Plus, Sparkles } from 'lucide-react';
import { LANGUAGES, isFoilOnly } from '../../data/sampleCards.js';
import { CONDITIONS } from '../../lib/conditions.js';
import { displayName } from '../../lib/cardLocale.js';
import { usePcInterface } from '../../lib/pcInterface.js';
import { t } from '../../lib/i18n.js';

const Row = ({ label, children }) => (
  <div className="flex items-center gap-4 min-h-[48px]">
    <span className="w-24 flex-shrink-0 text-[12px] font-bold uppercase tracking-[0.15em] text-rift-500">{label}</span>
    <div className="flex flex-wrap items-center gap-2 min-w-0">{children}</div>
  </div>
);

/**
 * « ＋ Ajouter à ma collection » (PC card sheet): language, quantity, finish, condition and place,
 * then ONE call to onAdd({ quantity, language, foil, condition, boxId, deckId }).
 */
export default function AddCopiesPanel({ cardData, defaultLanguage = 'English', org, onAdd, onCancel }) {
  const foilOnly = isFoilOnly(cardData);
  const [language, setLanguage] = useState(LANGUAGES.some(l => l.value === defaultLanguage) ? defaultLanguage : 'English');
  const [qty, setQty] = useState(1);
  const [foil, setFoil] = useState(foilOnly);
  const [condition, setCondition] = useState('Near Mint');
  const [place, setPlace] = useState('none');
  const lang = LANGUAGES.find(l => l.value === language);
  const isFoil = foilOnly || foil;
  const places = [
    ['none', t('collection.sans_emplacement')],
    ...(org?.boxes?.items || []).map(b => [`box:${b.id}`, t('collection.boite', { name: b.name })]),
    ...(org?.decks?.items || []).map(d => [`deck:${d.id}`, t('collection.deck', { name: d.name })]),
  ];
  const submit = () => onAdd({
    quantity: qty, language, foil: isFoil, condition,
    boxId: place.startsWith('box:') ? place.slice(4) : null,
    deckId: place.startsWith('deck:') ? place.slice(5) : null,
    label: `${qty} × ${lang?.label || language}${isFoil ? ' · foil' : ''}`,
  });
  const hexBtn = (on) => `hexagon h-[46px] w-[52px] flex flex-col items-center justify-center text-[12px] font-bold ${on ? 'bg-gold-500 text-rift-900' : 'bg-rift-700 text-rift-300 hover:bg-rift-600'}`;

  // Phone (maquette écran 7): bottom sheet — 3 language hexagons, big round − / +
  // with a gold quantity hexagon and ×1 ×2 ×3 shortcuts, full-width finish buttons,
  // condition chips, place select, and a sticky footer (Annuler + big gold « Ajouter »).
  if (!usePcInterface) {
    return (
      <section aria-label={t('collection.ajouter_a_ma_collection')}>
        <div className="text-[12.5px] text-rift-400 -mt-1 mb-1 truncate">{displayName(cardData)} · {cardData.code?.split('/')[0]}</div>
        <h6>{t('collection.langue')}</h6>
        <div className="lngm" role="group" aria-label={t('collection.langue')}>
          {LANGUAGES.map(l => (
            <button key={l.value} type="button" className={`l ${language === l.value ? 'on' : ''}`} aria-pressed={language === l.value} title={l.label} onClick={() => setLanguage(l.value)}>
              <div><b>{l.short}</b><small>{l.label}</small></div>
            </button>
          ))}
        </div>
        <h6>{t('cartes.quantite')}</h6>
        <div className="qtym">
          <button type="button" className="qb" onClick={() => setQty(q => Math.max(1, q - 1))} aria-label={t('collection.un_de_moins')}>−</button>
          <span className="qn" aria-live="polite">{qty}</span>
          <button type="button" className="qb" onClick={() => setQty(q => Math.min(12, q + 1))} aria-label={t('collection.un_de_plus')}>+</button>
          <span className="qk">
            {[1, 2, 3].map(k => (
              <button key={k} type="button" className={qty === k ? 'on' : ''} aria-pressed={qty === k} onClick={() => setQty(k)}>×{k}</button>
            ))}
          </span>
        </div>
        <h6>{t('collection.finition')}</h6>
        <div className="finm" role="group" aria-label={t('collection.finition')}>
          <button type="button" className={!isFoil ? 'on' : ''} aria-pressed={!isFoil} disabled={foilOnly} onClick={() => setFoil(false)}>{t('cartes.normale')}</button>
          <button type="button" className={`foil ${isFoil ? 'on' : ''}`} aria-pressed={isFoil} onClick={() => setFoil(true)}><Sparkles className="inline w-3.5 h-3.5 mr-1" aria-hidden="true" />{t('cartes.foil')}</button>
        </div>
        <h6>{t('collection.etat')}</h6>
        <div className="condm" role="group" aria-label={t('collection.etat')}>
          {CONDITIONS.map(c => (
            <button key={c.value} type="button" className={condition === c.value ? 'on' : ''} aria-pressed={condition === c.value} title={c.label} onClick={() => setCondition(c.value)}>{c.short}</button>
          ))}
        </div>
        <h6>{t('collection.ranger_dans')}</h6>
        <select className="placem" style={{ appearance: 'none' }} value={place} onChange={e => setPlace(e.target.value)} aria-label={t('collection.ranger_dans')}>
          {places.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <div className="m-sf">
          <button type="button" className="cancel" onClick={onCancel}>{t('collection.annuler')}</button>
          <button type="button" className="go" onClick={submit}>
            {t('collection.ajouter')} <span className="men">{qty}</span> × {lang?.label}{isFoil ? ' · foil' : ''}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t('collection.ajouter_a_ma_collection')} className="rf-dossier">
      <div className="flex items-baseline gap-3 mb-3">
        <h3 className="font-display text-[20px] font-bold text-gold-400">＋ {t('collection.ajouter_a_ma_collection')}</h3>
        <span className="ml-auto text-[13px] text-rift-400 truncate">{displayName(cardData)} · {cardData.code?.split('/')[0]}</span>
      </div>
      <div className="space-y-1 border border-gold-500/25 bg-rift-800/50 p-4">
        <Row label={t('collection.langue')}>
          {LANGUAGES.map(l => (
            <button key={l.value} type="button" onClick={() => setLanguage(l.value)} aria-pressed={language === l.value} title={l.label} className={hexBtn(language === l.value)}>
              <span>{l.short}</span><span className="text-[12px] font-semibold opacity-80">{l.label.slice(0, 7)}</span>
            </button>
          ))}
        </Row>
        <Row label={t('cartes.quantite')}>
          <button type="button" onClick={() => setQty(q => Math.max(1, q - 1))} aria-label={t('collection.un_de_moins')} className="w-9 h-9 rounded-full border border-rift-600 text-rift-100 flex items-center justify-center hover:border-gold-500/60"><Minus className="w-4 h-4" /></button>
          <span className="hexagon w-[54px] h-[60px] bg-gold-500 text-rift-900 font-display text-[22px] font-bold flex items-center justify-center" aria-live="polite">{qty}</span>
          <button type="button" onClick={() => setQty(q => Math.min(12, q + 1))} aria-label={t('collection.un_de_plus')} className="w-9 h-9 rounded-full border border-rift-600 text-rift-100 flex items-center justify-center hover:border-gold-500/60"><Plus className="w-4 h-4" /></button>
          <span className="flex gap-1 ml-2">
            {[1, 2, 3, 4].map(n => (
              <button key={n} type="button" onClick={() => setQty(n)} aria-pressed={qty === n}
                className={`h-8 min-w-[34px] px-2 text-[13px] font-bold border ${qty === n ? 'border-gold-400 text-gold-400 bg-gold-500/15' : 'border-rift-600 text-rift-300 hover:border-gold-500/50'}`}>×{n}</button>
            ))}
          </span>
        </Row>
        <Row label={t('collection.finition')}>
          <div className="seg w-[260px]" role="group" aria-label={t('collection.finition')}>
            <button type="button" aria-pressed={!isFoil} disabled={foilOnly} onClick={() => setFoil(false)}>{t('cartes.normale')}</button>
            <button type="button" aria-pressed={isFoil} onClick={() => setFoil(true)}><Sparkles className="inline w-3.5 h-3.5 mr-1" aria-hidden="true" />{t('cartes.foil')}</button>
          </div>
        </Row>
        <Row label={t('collection.etat')}>
          {CONDITIONS.map(c => (
            <button key={c.value} type="button" onClick={() => setCondition(c.value)} aria-pressed={condition === c.value} title={c.label}
              className={`h-9 min-w-[42px] px-2 text-[13px] font-bold border ${condition === c.value ? 'border-gold-400 text-gold-400 bg-gold-500/15' : 'border-rift-600 text-rift-300 hover:border-gold-500/50'}`}>{c.short}</button>
          ))}
        </Row>
        <Row label={t('collection.ranger_dans')}>
          <select value={place} onChange={e => setPlace(e.target.value)} aria-label={t('collection.ranger_dans')}
            className="h-10 px-3 bg-rift-900 border border-rift-600 text-[14px] text-rift-100 focus:outline-none focus:border-gold-500/60 min-w-[220px]">
            {places.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Row>
      </div>
      <div className="mt-4 flex items-center gap-3 justify-end">
        <button type="button" onClick={onCancel} className="btn-secondary">{t('collection.annuler')}</button>
        <button type="button" onClick={submit} className="btn-primary text-[15px] min-h-[46px] px-6">
          {t('collection.ajouter')} <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#f4f1ea] text-rift-900 text-[13px] font-bold">{qty}</span> × {lang?.label}{isFoil ? ' · foil' : ''}
        </button>
      </div>
    </section>
  );
}
