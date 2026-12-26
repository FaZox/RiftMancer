import { toastMsg as setMsg } from '../../lib/notify.js';
import React, { useEffect, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { hasDemoData, loadDemoData, removeDemoData } from '../../lib/demoData.js';
import { t } from '../../lib/i18n.js';

/** Settings: load / remove demo data to try every screen without scanning. */
export default function DemoSection() {
  const [present, setPresent] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { hasDemoData().then(setPresent).catch(() => {}); }, []);

  const run = async (fn, done) => {
    setBusy(true);
    try {
      const n = await fn();
      setMsg(done(n));
      setPresent(await hasDemoData());
    } catch (err) {
      setMsg(t('reglages.erreur', { message: err.message }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel p-4 space-y-3">
      <h2 className="text-sm font-semibold text-rift-100 flex items-center gap-2">
        <FlaskConical className="w-4 h-4 text-gold-400" />
        {t('reglages.donnees_de_demonstration')}
      </h2>
      <p className="text-xs text-rift-400">
        {t('reglages.ajoute_une_petite_collection_d_essai')}
      </p>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy || present} onClick={() => run(loadDemoData, n => t('reglages.exemplaires_de_demonstration_ajoutes', { n }))} className="btn-primary text-sm">
          {t('reglages.charger_la_demo')}
        </button>
        <button disabled={busy || !present} onClick={() => run(removeDemoData, n => t('reglages.elements_de_demonstration_retires', { n }))} className="btn-secondary text-sm">
          {t('reglages.retirer_la_demo')}
        </button>
      </div>
      {present && <p className="text-[12px] text-[#f0c27a]">{t('reglages.la_demo_est_chargee_si_vous')}</p>}
    </section>
  );
}
