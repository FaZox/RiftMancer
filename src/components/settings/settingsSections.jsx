import React, { useEffect, useState } from 'react';
import { FileText, Keyboard } from 'lucide-react';
import ShortcutsDialog from '../common/ShortcutsDialog.jsx';
import { requestOpen } from '../../lib/navRequest.js';
import { Field } from '../common/SectionCard.jsx';
import { useDialog } from '../common/Dialog.jsx';
import SyncSection from './SyncSection.jsx';
import BackupsSection, { backupDate } from './BackupsSection.jsx';
import ContentSection from './ContentSection.jsx';
import UpdateSection from './UpdateSection.jsx';
import DemoSection from './DemoSection.jsx';
import AboutVersions from './AboutVersions.jsx';
import CurrencySection from '../value/CurrencySection.jsx';
import { AnimationsSection, CardmarketSection, PriceRefSection, LearningSection } from './PrefsSections.jsx';
import { RecognitionSection, LicencesLink } from './RecognitionSection.jsx';
import { DevSection, VersionTapper } from '../bench/DevMode.jsx';
import { CONDITIONS, LANGUAGES } from '../../data/sampleCards.js';
import { resetBatchDefaults } from '../../lib/batchDefaults.js';
import { useDisplayFrench } from '../../lib/cardLocale.js';
import { usePrefs } from '../../lib/uiPrefs.js';
import { ALERT_PCTS, ALERT_MINS, alertStatus } from '../../lib/priceMoves.js';
import { playScanSound, SOUND_LABELS, VOLUMES } from '../../lib/scanSounds.js';
import { isDesktop } from '../../lib/collectionDB.js';
import { getSyncState, subscribeSync } from '../../lib/syncClient.js';
import { listBackups } from '../../lib/localBackup.js';
import { useContentNotices } from '../../lib/contentNotices.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { deckFormats } from '../../lib/deckRules.js';
import { GAME } from '../../lib/probability.js';
import { APP_VERSION } from '../../lib/appVersion.js';
import { COUNTER_TARGET_KEY } from '../matches/ScoreCounter.jsx';
import { readSkip, writeSkip } from '../../lib/threshold.js';
import { t, getLang, setLang, LANGUAGES as APP_LANGUAGES } from '../../lib/i18n.js';

import { sectionTone } from '../../lib/sectionTones.js';
import { readPlayStyle, writePlayStyle, subscribePlayStyle } from '../../lib/playStyle.js';

/**
 * Réglages (B.4): the same nine sections on the PC and the phone, from what
 * protects the data to what is accessory; « Développeur » tenth, in developer
 * mode only. Each has a one-line status (phone list, PC menu).
 */
export { SECTIONS, DEV_SECTION } from './sectionList.js';

const PRICE_LABEL = { trend: t('reglages.tendance'), avg7: t('reglages.moyenne_7_jours'), low: t('reglages.prix_bas') };
const ago = (ts) => {
  if (!ts) return null;
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return t('collection.a_l_instant');
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return backupDate(ts).toLowerCase();
};

/** Status line of each section (B.4 table). */
export function useSectionStatus() {
  const [prefs] = usePrefs();
  const [allFrench] = useDisplayFrench();
  const notices = useContentNotices();
  const [s, setS] = useState(getSyncState);
  const [pc, setPc] = useState(null);
  const [lastPhoneBackup, setLastPhoneBackup] = useState(null);
  useEffect(() => {
    if (isDesktop) { window.riftboundDesktop.sync.info().then(setPc).catch(() => {}); return undefined; }
    listBackups().then(l => setLastPhoneBackup(l[0]?.at || null)).catch(() => {});
    return subscribeSync(setS);
  }, []);
  const m = getMatcher();
  const ai = m.ai?.state;
  const sync = isDesktop
    ? (pc?.devices?.length ? `${pc.devices[0].name}${pc.devices[0].lastSync ? ` · ${ago(pc.devices[0].lastSync)}` : ''}` : t('reglages.aucun_telephone_appaire'))
    : s.paired ? `${s.pcName || 'PC'}${s.lastSync ? ` · ${ago(s.lastSync)}` : ''}` : t('reglages.pas_encore_appaire');
  const lastBackup = isDesktop ? pc?.lastBackup : lastPhoneBackup;
  const content = isDesktop
    ? (notices.cartes ? (notices.cartes.added ? `${notices.cartes.added} nouvelles cartes` : t('collection.cartes_a_mettre_a_jour')) : notices.traductions ? t('reglages.traductions_disponibles') : t('reglages.a_jour'))
    : (m.catalogInfo?.source === 'downloaded' ? t('reglages.recu_du_pc') : t('reglages.d_origine'));
  return {
    sync,
    backup: lastBackup ? t('reglages.derniere', { toLowerCase: backupDate(lastBackup).toLowerCase() }) : t('reglages.aucune_pour_l_instant'),
    content,
    scan: prefs.recognition === 'grid16' ? t('reglages.couleurs_seules') : ai === 'ready' ? t('reglages.ia_active') : ai === 'error' ? t('reglages.ia_indisponible') : ai === 'loading' ? t('reglages.ia_en_demarrage') : 'IA',
    price: `${PRICE_LABEL[prefs.priceRef] || 'Tendance'} · ${alertStatus(prefs)}`,
    display: [allFrench ? t('reglages.tout_en_francais') : t('scanner.langue_des_cartes'), prefs.textSize === 'large' ? 'texte grand' : null].filter(Boolean).join(' · '),
    game: deckFormats().find(f => f.id === (prefs.gameFormat || 'standard'))?.label || 'Standard',
    help: t('reglages.presentation_rapport'),
    about: `v${APP_VERSION}`,
    dev: t('scanner.collecte_banc_d_essai'),
  };
}

/**
 * Pastille de chaque section (« Hexagones ») : 'ok' (vert) / 'warn' (orange) /
 * null (neutre) — règles pures dans src/lib/sectionTones.js (testées).
 */
export function useSectionTone() {
  const notices = useContentNotices();
  const [s, setS] = useState(getSyncState);
  const [pc, setPc] = useState(null);
  const [lastPhoneBackup, setLastPhoneBackup] = useState(null);
  useEffect(() => {
    if (isDesktop) { window.riftboundDesktop.sync.info().then(setPc).catch(() => {}); return undefined; }
    listBackups().then(l => setLastPhoneBackup(l[0]?.at || null)).catch(() => {});
    return subscribeSync(setS);
  }, []);
  const ai = getMatcher().ai?.state;
  const waiting = !!(notices.cartes || notices.traductions);
  if (isDesktop) {
    const dev = pc?.devices?.[0];
    return sectionTone({
      paired: !!pc?.devices?.length,
      lastSync: dev?.lastSync || null,
      lastBackup: pc?.lastBackup || null,
      notices: waiting ? { cartes: notices.cartes, traductions: notices.traductions } : null,
      ai,
    });
  }
  return sectionTone({
    paired: !!s.paired,
    lastSync: s.lastSync || null,
    lastBackup: lastPhoneBackup,
    notices: null, // les « notices » de contenu ne concernent que le PC
    ai,
  });
}

function Choice({ options, value, onChange, label }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={String(v)} role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`min-h-[40px] px-4 text-[14px] border ${value === v ? 'bg-gold-500/15 border-gold-500/60 text-gold-400 font-semibold' : 'border-rift-600 text-rift-300 hover:text-rift-100'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Scan sounds (lot 8.2): off by default, on top of the vibrations. */
function ScanSoundsSection() {
  const [prefs, setPrefs] = usePrefs();
  return (
    <div>
      <h3 className="text-[15px] font-semibold text-rift-100 mt-2">{t('reglages.sons')}</h3>
      <Field label={t('scanner.sons_du_scan')} help={t('reglages.un_son_court_et_discret_selon')}>
        <label className="flex items-center gap-3 text-[15px] text-rift-100 cursor-pointer min-h-[40px]">
          <input type="checkbox" checked={!!prefs.scanSounds} onChange={e => setPrefs({ scanSounds: e.target.checked })} className="w-4 h-4 accent-[#c8aa6e]" />
          {t('reglages.jouer_un_son_apres_chaque_scan')}
        </label>
      </Field>
      <Field label={t('reglages.volume')}>
        <Choice label={t('reglages.volume')} options={VOLUMES} value={VOLUMES.find(v => v[0] === prefs.scanVolume)?.[0] ?? 0.5} onChange={v => { setPrefs({ scanVolume: v }); playScanSound('success', { force: true }); }} />
      </Field>
      <Field label={t('reglages.ecouter')}>
        <div className="flex flex-wrap gap-2">
          {Object.entries(SOUND_LABELS).map(([k, l]) => (
            <button key={k} onClick={() => playScanSound(k, { force: true })} className="btn-ghost min-h-[40px] px-3 text-[14px] border border-rift-600">{l}</button>
          ))}
        </div>
      </Field>
    </div>
  );
}

/** Alerts on the cards you own (lot 9, B.6.6): ±X % over 7 days, cards worth more than Y €. */
function PriceAlertsSection() {
  const [prefs, setPrefs] = usePrefs();
  const sel = 'bg-rift-700 border border-rift-500 text-rift-100 text-[15px] min-h-[40px] px-2 mx-1 align-middle';
  const n = (v) => String(v).replace('.', ',');
  return (
    <div className="space-y-2">
      <h3 className="text-[15px] font-semibold text-rift-100">{t('reglages.alertes_sur_mes_cartes')}</h3>
      <label className="flex items-center gap-3 text-[15px] text-rift-100 cursor-pointer min-h-[40px]">
        <input type="checkbox" checked={prefs.priceAlertPct > 0} onChange={e => setPrefs({ priceAlertPct: e.target.checked ? 20 : 0 })} className="w-4 h-4 accent-[#c8aa6e]" />
        {t('reglages.me_prevenir_des_fortes_variations')}
      </label>
      {prefs.priceAlertPct > 0 && (
        <p className="text-[15px] leading-[2.6] text-rift-200">
          {t('reglages.me_prevenir_quand_une_de_mes')}
          <select aria-label={t('reglages.variation')} value={prefs.priceAlertPct} onChange={e => setPrefs({ priceAlertPct: Number(e.target.value) })} className={sel}>
            {ALERT_PCTS.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
          {t('reglages.en_7_jours_pour_les_cartes')}
          <select aria-label={t('reglages.valeur_minimale')} value={prefs.priceAlertMin} onChange={e => setPrefs({ priceAlertMin: Number(e.target.value) })} className={sel}>
            {ALERT_MINS.map(v => <option key={v} value={v}>{n(v)}</option>)}
          </select>
          €.
        </p>
      )}
      <p className="text-[13px] text-rift-400">{t('reglages.calcule_seulement_sur_l_historique_des')}</p>
    </div>
  );
}

/** Values given to the cards just scanned (Scanner section). */
function CardsDefaults({ batchDefaults, onUpdateDefaults }) {
  const set = (k, v) => onUpdateDefaults({ ...batchDefaults, [k]: v });
  return (
    <div>
      <h3 className="text-[15px] font-semibold text-rift-100 mt-2">{t('reglages.cartes_scannees')}</h3>
      <p className="text-[13px] text-rift-400">{t('reglages.applique_aux_nouvelles_cartes_scannees')}</p>
      <Field label={t('collection.etat')} help={t('reglages.etat_physique_par_defaut')}>
        <Choice label={t('collection.etat')} options={CONDITIONS.map(c => [c.value, c.label])} value={batchDefaults.condition} onChange={v => set('condition', v)} />
      </Field>
      <Field label={t('collection.langue')} help={t('reglages.langue_imprimee_sur_vos_cartes')}>
        <Choice label={t('collection.langue')} options={LANGUAGES.map(l => [l.value, l.label])} value={batchDefaults.language} onChange={v => set('language', v)} />
      </Field>
      <Field label={t('cartes.foil')} help={t('reglages.une_photo_ne_montre_pas_si')}>
        <Choice label={t('cartes.foil')} options={[[false, t('reglages.non_foil')], [true, t('cartes.foil')]]} value={!!batchDefaults.foil} onChange={v => set('foil', v)} />
      </Field>
      <button onClick={() => onUpdateDefaults(resetBatchDefaults(batchDefaults))} className="btn-ghost min-h-[40px] px-4 text-[14px] mt-3">{t('reglages.retablir_les_valeurs_par_defaut')}</button>
    </div>
  );
}

function DisplaySection() {
  const [allFrench, setAllFrench] = useDisplayFrench();
  const [prefs, setPrefs] = usePrefs();
  const [skipSeuil, setSkipSeuil] = useState(() => readSkip());
  return (
    <div>
      {/* Écran de choix au démarrage (PLAN-ouverture-seuil.md) : inverse de rf_seuil_skip */}
      <Field label={t('reglages.ecran_de_choix_au_demarrage')} help={t('reglages.montre_au_lancement_un_ecran_pour')}>
        <label className="flex items-center gap-3 text-[15px] text-rift-100 cursor-pointer min-h-[40px]">
          <input type="checkbox" checked={!skipSeuil} onChange={(e) => { writeSkip(!e.target.checked); setSkipSeuil(!e.target.checked); }} className="w-4 h-4 accent-[#c8aa6e]" />
          {t('reglages.choisir_collection_ou_jeux_au_lancement')}
        </label>
      </Field>
      {/* Language of the app (i18n.js): both names shown, readable whatever the current language */}
      <Field label="Language · Langue" help={t('reglages.les_noms_et_textes_des_cartes')}>
        <Choice label="Language · Langue" options={APP_LANGUAGES} value={getLang()} onChange={v => { if (v !== getLang()) setLang(v); }} />
      </Field>
      <Field label={t('scanner.langue_des_cartes')} help={t('reglages.la_langue_reelle_de_chaque_exemplaire')}>
        <label className="flex items-center gap-3 text-[15px] text-rift-100 cursor-pointer min-h-[40px]">
          <input type="checkbox" checked={allFrench} onChange={e => setAllFrench(e.target.checked)} className="w-4 h-4 accent-[#c8aa6e]" />
          {t('reglages.afficher_toutes_les_cartes_en_francais')}
        </label>
      </Field>
      <Field label={t('reglages.taille_du_texte')} help={t('reglages.agrandit_tous_les_textes_de_l')}>
        <Choice label={t('reglages.taille_du_texte')} options={[['normal', t('collection.normal')], ['large', t('reglages.grand')]]} value={prefs.textSize || 'normal'} onChange={v => setPrefs({ textSize: v })} />
      </Field>
      <div className="pt-3"><AnimationsSection bare /></div>
    </div>
  );
}

function GameSection() {
  const [prefs, setPrefs] = usePrefs();
  const [target, setTarget] = useState(() => { try { return Number(localStorage.getItem(COUNTER_TARGET_KEY)) || GAME.victoryScore; } catch { return GAME.victoryScore; } });
  const saveTarget = (v) => { const n = Math.max(1, Math.min(30, v)); setTarget(n); try { localStorage.setItem(COUNTER_TARGET_KEY, String(n)); } catch { /* ignore */ } };
  return (
    <div>
      <Field label={t('reglages.mon_style_de_jeu')} help={t('reglages.change_ce_que_la_partie_jeux') }>
        <PlayStyleField />
      </Field>
      <Field label={t('reglages.format_par_defaut')} help={t('reglages.celui_des_nouveaux_decks_modifiable_sur')}>
        <Choice label={t('reglages.format_par_defaut')} options={deckFormats().map(f => [f.id, f.label])} value={prefs.gameFormat || 'standard'} onChange={v => setPrefs({ gameFormat: v })} />
      </Field>
      <Field label={t('reglages.objectif_de_points')} help={t('reglages.compteur_de_points_en_1v1_selon', { victoryScore: GAME.victoryScore })}>
        <div className="flex items-center gap-2">
          <button onClick={() => saveTarget(target - 1)} aria-label={t('reglages.un_point_de_moins')} className="btn-ghost min-h-[40px] min-w-[40px]">−</button>
          <span className="min-w-[3ch] text-center text-[17px] font-semibold text-rift-100" aria-live="polite">{target}</span>
          <button onClick={() => saveTarget(target + 1)} aria-label={t('reglages.un_point_de_plus')} className="btn-ghost min-h-[40px] min-w-[40px]">+</button>
        </div>
      </Field>
      <Field label={t('meta.main_de_depart')} help={t('reglages.regle_officielle_utilisee_par_la')}>
        <p className="text-[15px] text-rift-100 min-h-[40px] flex items-center">{GAME.handSize} {t('reglages.cartes_mulligan_de')} {GAME.mulliganMax} {t('reglages.cartes_au_plus')}</p>
      </Field>
    </div>
  );
}

function PlayStyleField() {
  const [playStyle,setPlayStyle]=useState(()=>readPlayStyle()||'amis');
  useEffect(()=>subscribePlayStyle(setPlayStyle),[]);
  return <Choice label={t('reglages.mon_style_de_jeu')} options={[["amis",t('codex.entre_amis')],["compet",t('nav.competition')]]} value={playStyle} onChange={writePlayStyle} />;
}

function HelpSection() {
  const { inform } = useDialog();
  const [busy, setBusy] = useState(false);
  const [keys, setKeys] = useState(false);
  const report = async () => {
    setBusy(true);
    try {
      const { createReport } = await import('../../lib/diagnosticReport.js');
      const r = await createReport();
      await inform({ title: t('reglages.rapport_cree'), message: t('reglages.versions_reglages_du_scanner_dernieres', { where: r.where }) });
    } catch (err) {
      await inform({ title: t('reglages.rapport_impossible'), message: err.message });
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <Field label={t('reglages.presentation')} help={t('reglages.les_ecrans_du_premier_lancement_scanner')}>
        <button onClick={() => requestOpen({ kind: 'welcome' })} className="btn-ghost min-h-[40px] px-4 text-[14px]">{t('reglages.revoir_la_presentation')}</button>
      </Field>
      <Field label={t('reglages.un_probleme')} help={t('reglages.un_fichier_a_envoyer_a_la')}>
        <button onClick={report} disabled={busy} className="btn-secondary min-h-[40px] px-4 text-[14px]"><FileText className="w-4 h-4" /> {busy ? t('reglages.creation') : t('reglages.creer_un_rapport')}</button>
      </Field>
      {isDesktop && (
        <Field label={t('reglages.raccourcis_clavier')} help={t('reglages.aussi_avec_la_touche_n_importe')}>
          <button onClick={() => setKeys(true)} className="btn-ghost min-h-[40px] px-4 text-[14px]"><Keyboard className="w-4 h-4" /> {t('reglages.voir_les_raccourcis')}</button>
        </Field>
      )}
      {keys && <ShortcutsDialog onClose={() => setKeys(false)} />}
      <DemoSection />
    </div>
  );
}

// Credits (LICENCE-ET-PUBLICATION.md 1.2 and 1.3): original project, Riot Games' policy (official English text below the French)
const ORIGIN_URL = 'https://github.com/Nekoraru22/riftbound-scanner';
const RIOT_EN = t('reglages.riftmancer_was_created_under_riot_games');

function AboutSection() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <img src="/icon-192.png" alt="" className="w-14 h-14" />
        <div>
          <p className="font-display text-xl font-bold text-gold-400">{t('reglages.riftmancer')}</p>
          <VersionTapper className="text-[13px] text-rift-400" />
        </div>
      </div>
      <AboutVersions />
      <UpdateSection />
      <p className="text-[14px] text-rift-300 leading-relaxed">
        {t('reglages.scanner_et_gestionnaire_de_collection')}
      </p>
      <p className="text-[14px] text-rift-300 leading-relaxed">
        {t('reglages.base_sur')}{' '}
        <a href={ORIGIN_URL} target="_blank" rel="noreferrer" className="text-gold-400 underline underline-offset-2">{t('reglages.riftbound_scanner')}</a>
        {' '}{t('reglages.de_nekoraru22_licence_mit_largement')}
      </p>
      <p className="text-[14px] text-rift-300 leading-relaxed">
        {t('reglages.riftmancer_est_un_logiciel_libre_sous')}
      </p>
      <div className="text-[13px] text-rift-400 p-3 border border-rift-600/50 bg-rift-800/40 space-y-2">
        <p className="font-semibold text-rift-300">{t('reglages.projet_de_fan_gratuit_et_non')}</p>
        <p>{t('reglages.riftmancer_a_ete_cree_selon_la')}</p>
        <p lang="en" className="text-rift-500">{RIOT_EN}</p>
      </div>
      <LicencesLink />
    </div>
  );
}

/** The content of section `id`. */
export function SectionContent({ id, batchDefaults, onUpdateDefaults }) {
  switch (id) {
    case 'sync': return <SyncSection />;
    case 'backup': return <BackupsSection />;
    case 'content': return <ContentSection />;
    case 'scan': return (
      <div className="space-y-6">
        <div><h3 className="text-[15px] font-semibold text-rift-100 mb-2">{t('reglages.moteur_de_reconnaissance')}</h3><RecognitionSection bare /></div>
        <div className="border-t border-rift-600/40 pt-4"><h3 className="text-[15px] font-semibold text-rift-100 mb-2">{t('reglages.apprentissage')}</h3><LearningSection bare /></div>
        <div className="border-t border-rift-600/40 pt-2"><ScanSoundsSection /></div>
        <div className="border-t border-rift-600/40 pt-2"><CardsDefaults batchDefaults={batchDefaults} onUpdateDefaults={onUpdateDefaults} /></div>
      </div>
    );
    case 'price': return (
      <div className="space-y-6">
        <div><h3 className="text-[15px] font-semibold text-rift-100 mb-2">{t('reglages.prix_de_reference')}</h3><PriceRefSection bare /></div>
        <div className="border-t border-rift-600/40 pt-4"><CurrencySection /></div>
        <div className="border-t border-rift-600/40 pt-4"><PriceAlertsSection /></div>
        <div className="border-t border-rift-600/40 pt-4"><h3 className="text-[15px] font-semibold text-rift-100 mb-2">{t('reglages.liens_cardmarket')}</h3><CardmarketSection bare /></div>
      </div>
    );
    case 'display': return <DisplaySection />;
    case 'game': return <GameSection />;
    case 'help': return <HelpSection />;
    case 'about': return <AboutSection />;
    case 'dev': return <DevSection bare />;
    default: return null;
  }
}
