import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { t } from '../../lib/i18n.js';
import { firstStepsFor, FIRST_STEPS_KEY } from '../../lib/startIntent.js';

/** Le panneau a-t-il été masqué pour de bon (« Ne plus afficher ») ? */
export function firstStepsHidden(storage = globalThis.localStorage) {
  try { return storage?.getItem(FIRST_STEPS_KEY) === '1'; } catch { return false; }
}

/**
 * « Premiers pas » (PLAN-10-SUR-10, L2) : 3 étapes courtes selon l'intention choisie à l'accueil.
 * Se ferme avec Échap ; « Ne plus afficher » le masque définitivement (rf_first_steps_done).
 */
export default function FirstSteps({ intent, mobile = false, onGo, onClose }) {
  const steps = firstStepsFor(intent, mobile);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!steps.length) return null;
  const never = () => { try { globalThis.localStorage?.setItem(FIRST_STEPS_KEY, '1'); } catch { /* ignore */ } onClose?.(); };
  return (
    <aside role="dialog" aria-label={t('commun.premiers_pas')} className="fixed z-[70] bottom-20 right-4 left-4 md:left-auto md:bottom-6 md:w-[340px] bg-rift-800 border border-gold-500/40 p-4 shadow-xl">
      <div className="flex items-start justify-between gap-2">
        <h2 className="h-title text-[16px]">{t('commun.premiers_pas')}</h2>
        <button type="button" onClick={onClose} aria-label={t('collection.fermer')} className="min-h-[32px] min-w-[32px] text-rift-400"><X size={18} aria-hidden="true" /></button>
      </div>
      <ol className="mt-3 space-y-3">
        {steps.map((st, i) => (
          <li key={i}>
            <p className="text-[14px] text-rift-100"><b className="text-gold-400">{i + 1}.</b> {st.title}</p>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {st.actions.map(a => <button key={a.intent} type="button" className="btn-secondary min-h-[36px] px-3 text-[13px]" onClick={() => { onGo?.(a.intent); }}>{a.label}</button>)}
            </div>
          </li>
        ))}
      </ol>
      <button type="button" onClick={never} className="mt-3 text-[13px] text-rift-400 underline underline-offset-4">{t('commun.ne_plus_afficher')}</button>
    </aside>
  );
}
