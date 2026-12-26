import React, { useState } from 'react';
import { usePrefs } from '../../lib/uiPrefs.js';
import { useAIStatus, startRecognition, retryRecognition, runSpeedTest } from '../../lib/recognition.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { t } from '../../lib/i18n.js';

const STATE_LABEL = {
  off: t('reglages.desactivee'),
  loading: t('reglages.chargement_du_modele'),
  ready: t('reglages.prete'),
  error: t('reglages.indisponible_empreinte_couleurs_utilisee'),
};

/** « Tester la vitesse »: detection model measured (see runSpeedTest). */
const DETECTION_CHOICES = [
  ['camera', t('reglages.camera_320_px')],
  ['photo', t('reglages.photo_et_grilles_416_px')],
];

/**
 * Réglages → Scanner → « Moteur de reconnaissance »: AI (DINOv2 + colours,
 * recommended) or colour fingerprint alone; state of the AI; speed test (4.6).
 */
export function RecognitionSection({ bare = false }) {
  const [prefs, setPrefs] = usePrefs();
  const status = useAIStatus();
  const engine = prefs.recognition === 'grid16' ? 'grid16' : 'ai';
  const [test, setTest] = useState(null);
  const [detection, setDetection] = useState('camera');
  const options = [
    ['ai', t('reglages.ia_recommande'), t('reglages.modele_d_image_dinov2_combine_a')],
    ['grid16', t('reglages.empreinte_couleurs_leger'), t('reglages.compare_seulement_les_couleurs_de_l')],
  ];
  const choose = (v) => {
    setPrefs({ recognition: v });
    // setPrefs is synchronous: startRecognition reads the new choice
    startRecognition();
  };
  const speed = async () => {
    setTest({ running: true, done: 0, total: 20 });
    try {
      const r = await runSpeedTest({ n: 20, detection, onProgress: (done, total) => setTest({ running: true, done, total }) });
      setTest({ result: r });
    } catch (err) {
      setTest({ error: String(err?.message || err) });
    }
  };
  const body = (
    <div className="space-y-2">
      {options.map(([v, l, d]) => (
        <button key={v} onClick={() => choose(v)} aria-pressed={engine === v}
          className={`w-full text-left px-3 py-2 border ${engine === v ? 'bg-gold-500/15 border-gold-500/60' : 'border-rift-600'}`}>
          <span className={`block text-sm ${engine === v ? 'text-gold-400 font-semibold' : 'text-rift-100'}`}>{l}</span>
          <span className="block text-[12px] text-rift-400">{d}</span>
        </button>
      ))}
      {getMatcher().catalogInfo?.ignored && (
        <p className="text-[12px] text-amber-300">
          {t('reglages.catalogue_recu_du_pc_ignore')}{getMatcher().catalogInfo.ignored}{t('reglages.catalogue_de_l_application_utilise')}
        </p>
      )}
      {engine === 'ai' && (
        <div className="flex items-center gap-2 text-xs">
          <span className={`flex-1 ${status.state === 'error' ? 'text-red-400' : 'text-rift-300'}`}>
            {t('reglages.ia')} {status.state === 'off' ? t('reglages.demarre_avec_le_scanner') : STATE_LABEL[status.state] || status.state}
            {status.state === 'error' && status.error && <span className="block text-[12px] text-rift-400">{status.error}</span>}
          </span>
          {status.state === 'error' && (
            <button onClick={() => retryRecognition()} className="btn-ghost text-xs py-1.5 px-3">{t('scanner.reessayer')}</button>
          )}
        </div>
      )}
      <div className="flex items-center gap-2 pt-1">
        <button onClick={speed} disabled={test?.running} className="btn-ghost text-xs py-1.5 px-3">
          {test?.running ? t('reglages.test', { done: test.done, total: test.total }) : t('reglages.tester_la_vitesse')}
        </button>
        <span className="flex-1 text-[12px] text-rift-400">{t('reglages.20_cartes_du_catalogue_detection_puis')}</span>
      </div>
      <label className="flex items-center gap-2 text-[12px] text-rift-400">
        {t('reglages.detection_testee')}
        <select value={detection} onChange={e => setDetection(e.target.value)} disabled={test?.running}
          className="flex-1 bg-rift-900 border border-rift-600 text-rift-100 text-xs px-2 py-1">
          {DETECTION_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      {test?.result && (
        <div className="text-xs text-rift-200 p-3 border border-rift-600/50 bg-rift-800/40 space-y-0.5">
          <p>{t('reglages.moteur')} <b>{test.result.engine === 'ai' ? t('reglages.ia_couleurs') : t('reglages.empreinte_couleurs')}</b> {t('reglages.c_urs_utilises')} {test.result.threads}</p>
          <p className="text-rift-400">{t('reglages.memoire_partagee')} {test.result.sharedMemory ? 'oui' : 'non'} {t('reglages.page_isolee')} {test.result.isolated ? 'oui' : 'non'}</p>
          <p>{t('reglages.detection_yolo')} {test.result.yoloModel}) : <b>{test.result.yoloMs} {t('reglages.ms')}</b> {t('reglages.par_carte')}</p>
          {test.result.cropMs != null && <p>{t('reglages.decoupe_en_perspective')} <b>{test.result.cropMs} {t('reglages.ms')}</b> {t('reglages.par_carte')}</p>}
          <p>{t('reglages.identification')} <b>{test.result.identifyMs} {t('reglages.ms')}</b> {t('reglages.par_carte_en_moyenne')}</p>
          {test.result.engine === 'ai' && (
            <p>{t('reglages.quand_les_couleurs_hesitent')}{test.result.aiUsed}/{test.result.n} {t('reglages.ici')} <b>{test.result.withAIMs} {t('reglages.ms')}</b>{t('reglages.dont_modele_ia')} {test.result.aiMs} {t('reglages.ms')}</p>
          )}
          <p>{t('reglages.total')} <b>{test.result.totalMs} {t('reglages.ms')}</b> {t('reglages.par_carte')}</p>
          {test.result.stableMs != null && (
            <p>{t('reglages.scan_auto_image_immobile_coins')} <b>{test.result.stableMs} {t('reglages.ms')}</b> {t('reglages.par_carte_2')}{test.result.stableN}/{test.result.n})</p>
          )}
          <p className="text-rift-400">{t('reglages.cartes_detectees')} {test.result.detected}/{test.result.n} {t('reglages.reconnues')} {test.result.right}/{test.result.n}</p>
        </div>
      )}
      {test?.error && <p className="text-xs text-red-400">{test.error}</p>}
    </div>
  );
  if (bare) return body;
  return (
    <section className="rounded-2xl bg-rift-800/60 border border-rift-600/20 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-rift-100">{t('reglages.moteur_de_reconnaissance')}</h2>
      {body}
    </section>
  );
}

/** « Licences » (Réglages → À propos): the app's licence (MIT of the original project), then the third-party licences — all shipped with the app. */
export function LicencesLink() {
  const [text, setText] = useState(null);
  const toggle = async () => {
    if (text !== null) { setText(null); return; }
    try {
      const read = async (url) => { const r = await fetch(url); return r.ok ? r.text() : null; };
      const [notice, licence, others] = await Promise.all([read('/NOTICE.txt'), read('/LICENSE.txt'), read('/THIRD_PARTY_LICENSES.md')]);
      const own = [notice, licence].filter(Boolean).map(t => t.trim()).join('\n\n────────\n\n');
      setText(own || others
        ? [own && t('reglages.licence_de_l_appli', { trim: own.trim() }), others && others.trim()].filter(Boolean).join('\n\n════════════════════════\n\n')
        : t('reglages.fichier_des_licences_introuvable'));
    } catch {
      setText(t('reglages.fichier_des_licences_introuvable'));
    }
  };
  return (
    <div className="space-y-2">
      <button onClick={toggle} className="btn-ghost text-xs py-1.5 px-3">{text === null ? t('reglages.licences') : t('reglages.masquer_les_licences')}</button>
      {text !== null && (
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-[12px] text-rift-300 p-3 border border-rift-600/50 bg-rift-900/60">{text}</pre>
      )}
    </div>
  );
}
