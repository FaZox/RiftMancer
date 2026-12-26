import React, { useState } from 'react';

import { t } from '../../lib/i18n.js';
import { GRADE_COMPANIES, normalizeGrade, gradeLabel } from '../../lib/grading.js';
import { toDisplay, fromDisplay, currencySymbol } from '../../lib/currency.js';

const field = 'h-11 px-2 bg-rift-900 border border-rift-600 text-[15px] text-rift-100 focus:outline-none focus:border-gold-500/60';

/**
 * « Carte gradée » (onglet Prix de la fiche carte): company, score, certificate and a MANUAL price for
 * one line of copies (a stack). The manual price replaces Cardmarket's in the Valeur page. Stored in euros,
 * typed in the display currency.
 */
export function GradingEditor({ owned, onSave }) {
  const [idx, setIdx] = useState(0);
  const stack = owned[Math.min(idx, owned.length - 1)];
  const g = normalizeGrade(stack?.grade);
  const [company, setCompany] = useState(g?.company || 'PSA');
  const [score, setScore] = useState(g ? String(g.score).replace('.', ',') : '');
  const [cert, setCert] = useState(g?.cert || '');
  const [value, setValue] = useState(g?.value ? String(toDisplay(g.value)).replace('.', ',') : '');
  const initialValue = g?.value ? String(toDisplay(g.value)).replace('.', ',') : '';
  if (!stack) return null;
  const pick = (i) => {
    const n = normalizeGrade(owned[i]?.grade);
    setIdx(i); setCompany(n?.company || 'PSA'); setScore(n ? String(n.score).replace('.', ',') : ''); setCert(n?.cert || '');
    setValue(n?.value ? String(toDisplay(n.value)).replace('.', ',') : '');
  };
  const save = () => {
    const v = parseFloat(value.replace(',', '.'));
    const eur = value === initialValue && g?.value ? g.value : fromDisplay(v);
    onSave(stack, normalizeGrade({ company, score: parseFloat(score.replace(',', '.')), cert, value: Number.isFinite(eur) && eur > 0 ? eur : undefined }));
  };
  return (
    <div className="panel p-3 space-y-2">
      <p className="text-sm font-semibold text-rift-100">{t('collection.carte_gradee')}{g && <span className="ml-2 text-gold-300 text-[12px]">{gradeLabel(g)}</span>}</p>
      {owned.length > 1 && (
        <label className="flex flex-col gap-1 text-[12px] text-rift-400">
          {t('collection.exemplaires_concernes')}
          <select className={field} value={idx} onChange={e => pick(Number(e.target.value))}>
            {owned.map((s, i) => <option key={s.key || i} value={i}>{`×${s.quantity} · ${s.language}${s.foil ? ' · foil' : ''}${s.grade ? ` · ${gradeLabel(s.grade)}` : ''}`}</option>)}
          </select>
        </label>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-[12px] text-rift-400">
          {t('collection.societe')}
          <select className={field} value={company} onChange={e => setCompany(e.target.value)}>
            {GRADE_COMPANIES.map(c => <option key={c} value={c}>{c === 'Autre' ? t('collection.autre') : c}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-rift-400">
          {t('collection.note')}
          <input type="text" inputMode="decimal" value={score} onChange={e => setScore(e.target.value)} placeholder="10" className={`${field} w-16 text-right`} />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-rift-400">
          {t('collection.n_de_certificat')}
          <input type="text" value={cert} onChange={e => setCert(e.target.value)} className={`${field} w-32`} />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-rift-400">
          {t('collection.prix_manuel')}
          <span className="inline-flex items-center gap-1 h-11 px-2 bg-rift-900 border border-rift-600 focus-within:border-gold-500/60">
            <input type="text" inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} placeholder="—"
              className="w-20 bg-transparent text-right text-[15px] text-rift-100 focus:outline-none" />
            <span className="text-rift-500">{currencySymbol()}</span>
          </span>
        </label>
        <button type="button" onClick={save} className="btn-primary min-h-[44px] text-sm">{t('collection.enregistrer')}</button>
      </div>
      <p className="text-[12px] text-rift-500">{t('collection.le_prix_manuel_remplace_le_prix')}</p>
    </div>
  );
}

export default GradingEditor;
