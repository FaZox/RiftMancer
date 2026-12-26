import React from 'react';
import { useLearnedCount, learnedCardCount, forgetLearning } from '../../lib/learning.js';
import { notifyPricesChanged } from '../../lib/prices.js';
import { Sparkles, ExternalLink } from 'lucide-react';
import { usePrefs, CM_COUNTRIES, CM_LANGUAGES, CM_CONDITIONS } from '../../lib/uiPrefs.js';
import { useDialog } from '../common/Dialog.jsx';
import { t } from '../../lib/i18n.js';

const panel = 'rounded-2xl bg-rift-800/60 border border-rift-600/20 p-5 space-y-4';
const select = 'select-field rounded-xl';

/** « Animations des cartes » on / off (legend effects and deck cards floating stay). */
/** Scanner: learn from the user's corrections (learning.js). */
export function LearningSection({ bare = false }) {
  const { ask } = useDialog();
  const [prefs, setPrefs] = usePrefs();
  const n = useLearnedCount();
  const on = prefs.learnFromCorrections !== false;
  const body = (
    <div className="space-y-2">
      <label className="flex items-center justify-between gap-3 text-sm text-rift-100">
        <span>
          {t('reglages.apprendre_de_mes_corrections')}
          <span className="block text-[12px] text-rift-400">
            {t('reglages.quand_vous_choisissez_vous_meme_la')}
          </span>
        </span>
        <input type="checkbox" checked={on} onChange={(e) => setPrefs({ learnFromCorrections: e.target.checked })} />
      </label>
      <div className="flex items-center gap-2">
        <span className="flex-1 text-xs text-rift-300">{n ? `${n} exemple${n > 1 ? 's' : ''} appris (${learnedCardCount()} carte${learnedCardCount() > 1 ? 's' : ''})` : t('reglages.rien_d_appris_pour_l_instant')}</span>
        {n > 0 && (
          <button onClick={async () => { if (await ask({ title: t('reglages.oublier_l_apprentissage'), message: t('reglages.tout_ce_que_le_scanner_a'), confirmLabel: t('reglages.oublier'), destructive: true })) forgetLearning(); }}
            className="btn-ghost text-xs py-1.5 px-3 text-red-400">{t('reglages.oublier')}</button>
        )}
      </div>
    </div>
  );
  if (bare) return body;
  return (
    <section className="rounded-2xl bg-rift-800/60 border border-rift-600/20 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-rift-100">{t('reglages.apprentissage_du_scanner')}</h2>
      {body}
    </section>
  );
}

export function AnimationsSection({ bare = false }) {
  const [prefs, setPrefs] = usePrefs();
  const body = (
    <label className="flex items-start gap-3 text-sm text-rift-200 cursor-pointer">
      <input type="checkbox" checked={prefs.cardAnimations} onChange={e => setPrefs({ cardAnimations: e.target.checked })} className="mt-0.5 w-4 h-4 accent-[#c8aa6e]" />
      <span>
        {t('reglages.animations_des_cartes')}
        <span className="block text-xs text-rift-500 mt-0.5">
          {t('reglages.quand_c_est_decoche_la_carte')}
        </span>
      </span>
    </label>
  );
  if (bare) return body;
  return (
    <section className={panel}>
      <h2 className="text-sm font-semibold text-rift-100 flex items-center gap-2"><Sparkles className="w-4 h-4 text-gold-400" /> {t('reglages.animations')}</h2>
      {body}
    </section>
  );
}

/** « Prix de référence »: which Cardmarket price values the collection. */
export function PriceRefSection({ bare = false }) {
  const [prefs, setPrefs] = usePrefs();
  const options = [
    ['trend', t('reglages.tendance'), t('reglages.prix_tendance_cardmarket_par_defaut')],
    ['avg7', t('reglages.moyenne_7_jours'), t('reglages.moyenne_des_ventes_de_la_semaine')],
    ['low', t('reglages.prix_bas'), t('reglages.offre_la_moins_chere_tous_etats')],
  ];
  const body = (
    <div className="space-y-2">
      <p className="text-xs text-rift-400">{t('reglages.utilise_pour_la_valeur_de_la')}</p>
      {options.map(([v, l, d]) => (
        <button key={v} onClick={() => { setPrefs({ priceRef: v }); notifyPricesChanged(); }} aria-pressed={(prefs.priceRef || 'trend') === v}
          className={`w-full text-left px-3 py-2 border ${(prefs.priceRef || 'trend') === v ? 'bg-gold-500/15 border-gold-500/60' : 'border-rift-600'}`}>
          <span className={`block text-sm ${(prefs.priceRef || 'trend') === v ? 'text-gold-400 font-semibold' : 'text-rift-100'}`}>{l}</span>
          <span className="block text-[12px] text-rift-400">{d}</span>
        </button>
      ))}
    </div>
  );
  if (bare) return body;
  return (
    <section className="rounded-2xl bg-rift-800/60 border border-rift-600/20 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-rift-100">{t('reglages.prix_de_reference')}</h2>
      {body}
    </section>
  );
}

/** Filters applied to every Cardmarket link (seller country, languages, minimum condition). */
export function CardmarketSection({ bare = false }) {
  const [prefs, setPrefs] = usePrefs();
  const cm = prefs.cm;
  const toggleLang = (v) => {
    const set = new Set(cm.languages);
    if (set.has(v)) set.delete(v); else set.add(v);
    setPrefs({ cm: { languages: CM_LANGUAGES.map(l => l[0]).filter(x => set.has(x)) } });
  };
  const body = (
    <div className="space-y-4">
      <p className="text-xs text-rift-400">
        {t('reglages.appliques_aux_liens_acheter_sur')}
      </p>
      <div>
        <label className="text-[12px] font-medium text-rift-300 uppercase tracking-wider mb-1.5 block">{t('reglages.pays_du_vendeur')}</label>
        <select value={cm.country} onChange={e => setPrefs({ cm: { country: e.target.value } })} className={select}>
          {CM_COUNTRIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div>
        <p className="text-[12px] font-medium text-rift-300 uppercase tracking-wider mb-1.5">{t('scanner.langue_des_cartes')}</p>
        <div className="flex flex-wrap gap-2">
          {CM_LANGUAGES.map(([v, l]) => (
            <button key={v} onClick={() => toggleLang(v)} aria-pressed={cm.languages.includes(v)}
              className={`h-9 px-3 text-sm border ${cm.languages.includes(v) ? 'bg-gold-500/15 border-gold-500/60 text-gold-400 font-semibold' : 'border-rift-600 text-rift-300'}`}>
              {l}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-rift-500 mt-1">{t('reglages.aucune_langue_cochee_toutes_les_langues')}</p>
      </div>
      <div>
        <label className="text-[12px] font-medium text-rift-300 uppercase tracking-wider mb-1.5 block">{t('reglages.etat_minimum')}</label>
        <select value={cm.minCondition} onChange={e => setPrefs({ cm: { minCondition: e.target.value } })} className={select}>
          {CM_CONDITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
    </div>
  );
  if (bare) return body;
  return (
    <section className={panel}>
      <h2 className="text-sm font-semibold text-rift-100 flex items-center gap-2"><ExternalLink className="w-4 h-4 text-gold-400" /> {t('reglages.cardmarket')}</h2>
      {body}
    </section>
  );
}
