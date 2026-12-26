import { toastMsg as setMsg } from '../../lib/notify.js';
import React, { useRef, useState, lazy, Suspense } from 'react';
import { Wrench, Camera, ChevronRight } from 'lucide-react';
import { usePrefs } from '../../lib/uiPrefs.js';
import { APP_VERSION, buildDateLabel } from '../../lib/appVersion.js';
import { t } from '../../lib/i18n.js';

const BenchCollect = lazy(() => import('./BenchCollect.jsx'));

const TAPS = 7;

/**
 * Version number of « À propos »: 7 taps switch the developer mode on (as on
 * Android). The remaining taps are shown from the 4th one.
 */
export function VersionTapper({ className = '' }) {
  const [prefs, setPrefs] = usePrefs();
  const count = useRef({ n: 0, at: 0 });
  const tap = () => {
    if (prefs.devMode) { setMsg(t('scanner.le_mode_developpeur_est_deja_active')); return; }
    const now = Date.now();
    if (now - count.current.at > 2000) count.current.n = 0;
    count.current.at = now;
    count.current.n++;
    const left = TAPS - count.current.n;
    if (left <= 0) {
      count.current.n = 0;
      setPrefs({ devMode: true });
      setMsg(t('scanner.mode_developpeur_active_voir_la_section'));
    } else if (left <= 3) {
      setMsg(t('scanner.encore_appui_pour_activer_le_mode', { n: left }));
    }
  };
  return (
    <span className="block">
      <button type="button" onClick={tap} className={`select-none text-left ${className}`}>
        <span className="font-mono">v{APP_VERSION}</span>
        {buildDateLabel() && <span> · {buildDateLabel()}</span>}
      </button>
    </span>
  );
}

/**
 * « Développeur » section (only when the mode is on): the bench collection,
 * the option to keep doubtful scans, and switching the mode off.
 */
export function DevSection({ bare = false }) {
  const [prefs, setPrefs] = usePrefs();
  const [open, setOpen] = useState(false);
  if (!prefs.devMode) return null;
  const body = (
    <div className="space-y-3">
      <button onClick={() => setOpen(true)}
        className="w-full flex items-center gap-3 px-3 min-h-[56px] border border-rift-600/60 bg-rift-800/40 hover:border-gold-500/50 text-left">
        <Camera className="w-5 h-5 text-gold-400 flex-shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-rift-100">{t('scanner.collecte_banc_d_essai')}</span>
          <span className="block text-xs text-rift-400">{t('scanner.photos_de_test_etiquetees_et_confirmees')}</span>
        </span>
        <ChevronRight className="w-5 h-5 text-rift-500" />
      </button>
      <label className="flex items-start gap-2 text-sm text-rift-200 cursor-pointer">
        <input type="checkbox" checked={!!prefs.benchKeepHesitant} onChange={e => setPrefs({ benchKeepHesitant: e.target.checked })} className="mt-0.5 rounded" />
        <span>
          {t('scanner.proposer_de_garder_les_scans_hesitants')}
          <span className="block text-[12px] text-rift-500">{t('scanner.quand_le_scanner_demande_laquelle_est')}</span>
        </span>
      </label>
      <button onClick={() => setPrefs({ devMode: false, benchKeepHesitant: false })} className="btn-ghost w-full text-xs text-rift-400">
        {t('scanner.desactiver_le_mode_developpeur')}
      </button>
      <p className="text-[12px] text-rift-500">{t('scanner.la_collecte_deja_prise_reste_sur')}</p>
    </div>
  );
  return (
    <>
      {bare ? body : (
        <section className="rounded-2xl bg-rift-800/60 border border-rift-600/20 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-rift-100 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-gold-400" />
            {t('scanner.developpeur')}
          </h2>
          {body}
        </section>
      )}
      {open && (
        <Suspense fallback={null}>
          <BenchCollect onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
