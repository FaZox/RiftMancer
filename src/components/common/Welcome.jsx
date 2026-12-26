import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ListChecks, ShieldCheck, ShieldAlert } from 'lucide-react';
import { usePrefs } from '../../lib/uiPrefs.js';
import { onRequest } from '../../lib/navRequest.js';
import { useBackHandler } from '../../lib/backButton.js';
import { isDesktop } from '../../lib/collectionDB.js';
import { getSyncState } from '../../lib/syncClient.js';
import { shouldWelcome } from '../../lib/welcome.js';
import { START_INTENTS, INTENT_STYLE } from '../../lib/startIntent.js';
import { writePlayStyle, markStyleChoiceSeen } from '../../lib/playStyle.js';
import FirstSteps, { firstStepsHidden } from './FirstSteps.jsx';
import { t, getLang, setLang, LANGUAGES as APP_LANGUAGES } from '../../lib/i18n.js';

/**
 * First launch (lot 6 g, B.6.9; mockups tel-10 to tel-12, pc-12). Phone: three
 * screens — scan, nothing added without you, keep your data safe (pair with
 * the PC, later, or demo data). PC: one window with the pairing QR code and
 * the Windows firewall explanation. « Passer » / « Plus tard » close it;
 * Réglages → Aide → « Revoir la présentation » shows it again.
 */
const SCAN_ICON = (
  <svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16" />
  </svg>
);
const STEPS = [
  { icon: SCAN_ICON, title: t('commun.scanne_tes_cartes'), text: t('commun.cadre_une_carte_pour_que_l') },
  { icon: <ListChecks size={56} strokeWidth={1.8} aria-hidden="true" />, title: t('commun.valide_tes_scans'), text: t('commun.retrouve_les_cartes_scannees_dans_a') },
  { icon: <ShieldCheck size={56} strokeWidth={1.8} aria-hidden="true" />, title: t('commun.garde_tes_donnees_en_securite'), text: t('commun.le_telephone_sauvegarde_tes_donnees') },
];

async function loadDemo() {
  const { loadDemoData } = await import('../../lib/demoData.js');
  await loadDemoData();
}

function Hex({ children }) {
  return (
    <span className="hexagon w-[120px] h-[134px] flex items-center justify-center text-gold-400" style={{ background: 'rgba(200,168,78,.14)' }}>
      {children}
    </span>
  );
}

function StartChoices({ onIntent }) {
  return <div className="grid gap-2 sm:grid-cols-2">
    {Object.entries(START_INTENTS).map(([id, label]) => (
      <button key={id} type="button" className="btn-secondary min-h-[44px] px-3 text-sm" onClick={() => onIntent(id)}>{label}</button>
    ))}
  </div>;
}

function PhoneWelcome({ onDone, onPair, onIntent }) {
  const [i, setI] = useState(-1);
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div role="dialog" aria-modal="true" aria-label={t('reglages.presentation')} className="fixed inset-0 z-[80] bg-rift-900 flex flex-col md:items-center md:justify-center md:p-6" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {/* Wide screen: a centred card (480 px); phone: the whole screen */}
      <div className="flex-1 min-h-0 w-full flex flex-col overflow-y-auto md:flex-none md:max-w-[480px] md:h-[640px] md:max-h-full md:bg-rift-800 md:border md:border-gold-500/40">
      <div className="flex justify-end px-4 py-3">
        <button onClick={onDone} className="min-h-[44px] px-2 text-[15px] text-rift-400">{t('commun.passer')}</button>
      </div>
      {i < 0 ? <div className="flex-1 flex flex-col justify-center gap-5 p-6">
        <h1 className="welcome-title h-title text-[22px]">{t('commun.bienvenue_dans_riftmancer')}</h1>
        <StartChoices onIntent={onIntent} />
        <button onClick={() => setI(0)} className="btn-ghost min-h-[44px]">{t('commun.voir_la_presentation')}</button>
      </div> : <>
      <div className="flex-1 flex flex-col items-center justify-center text-center px-8" key={i}>
        <Hex>{s.icon}</Hex>
        <h1 className="welcome-title h-title text-[22px] mt-6">{s.title}</h1>
        <p className="text-[15px] text-rift-300 mt-3 max-w-[320px]">{s.text}</p>
      </div>
      <div className="px-6 pb-7">
        <div className="flex gap-2.5 justify-center" aria-label={t('commun.ecran_sur', { v0: i + 1, length: STEPS.length })}>
          {STEPS.map((_, k) => <i key={k} className={`w-2 h-2 rotate-45 ${k === i ? 'bg-gold-400' : 'bg-rift-600'}`} />)}
        </div>
        <div className="flex flex-col gap-3 mt-6">
          {!last ? (
            <button onClick={() => setI(i + 1)} className="btn-primary w-full text-[15px] py-3">{t('commun.continuer')}</button>
          ) : (
            <>
              <button onClick={onPair} className="btn-primary w-full text-[15px] py-3">{t('commun.appairer_avec_mon_pc')}</button>
              <button onClick={onDone} className="btn-secondary w-full text-[15px] py-3">{t('commun.plus_tard')}</button>
              <button onClick={async () => { await loadDemo(); onDone(); }} className="text-[14px] text-gold-400 underline underline-offset-4 min-h-[40px]">{t('commun.essayer_avec_des_donnees_de')}</button>
            </>
          )}
        </div>
      </div>
      </>}
      </div>
    </div>
  );
}

function PcWelcome({ onDone, onIntent }) {
  const api = window.riftboundDesktop;
  const [qr, setQr] = useState(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const info = await api.sync.info();
      await api.sync.openPairing?.(); // pairing accepted while the QR code is shown
      const code = JSON.stringify({ t: 'riftbound-pair', v: 2, id: info.pcId, n: info.name, p: info.port, h: info.ips, k: info.token });
      const url = await QRCode.toDataURL(code, { margin: 1, width: 240, errorCorrectionLevel: 'M' });
      if (alive) setQr(url);
    })().catch(() => {});
    const t = setInterval(() => api.sync.openPairing?.(), 4 * 60 * 1000);
    return () => { alive = false; clearInterval(t); };
  }, [api]);
  return (
    <div className="fixed inset-0 z-[80] bg-rift-900/80 flex items-center justify-center p-6">
      <div role="dialog" aria-modal="true" aria-label={t('commun.bienvenue')} className="w-[820px] max-w-full max-h-full overflow-y-auto bg-rift-800 border border-gold-500/40 p-8 flex gap-8">
        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex justify-center gap-1" role="group" aria-label="Language · Langue">
            {APP_LANGUAGES.map(([id, name]) => (
              <button key={id} onClick={() => { if (id !== getLang()) setLang(id); }} aria-pressed={getLang() === id} className={`chip px-3 h-9 text-sm ${getLang() === id ? 'text-gold-400 border-gold-500/60' : ''}`}>{name}</button>
            ))}
          </div>
          <h1 className="welcome-title h-title text-[26px] leading-tight">{t('commun.bienvenue_dans_riftmancer')}</h1>
          <StartChoices onIntent={onIntent} />
          <h2 className="text-[16px] font-semibold text-rift-100 pt-2">{t('commun.appairer_le_telephone')}</h2>
          <p className="text-[14px] text-rift-300">{t('commun.dans_l_appli_du_telephone_plus')}</p>
          <p className="flex gap-2 text-[14px] text-rift-200 border border-state-warn/40 bg-state-warn/10 p-3">
            <ShieldAlert size={18} className="text-state-warn flex-shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t('commun.si_windows_demande_d_autoriser_l')} <strong>{t('commun.reseaux_prives')}</strong>.</span>
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button onClick={onDone} className="btn-secondary text-[14px] py-2 px-4">{t('commun.passer')}</button>
            <button onClick={async () => { await loadDemo(); onDone(); }} className="text-[14px] text-gold-400 underline underline-offset-4">{t('commun.essayer_avec_des_donnees_de')}</button>
          </div>
        </div>
        <div className="flex-shrink-0 flex items-center">
          {qr ? <img src={qr} alt={t('reglages.qr_code_d_appairage')} className="w-[220px] h-[220px] bg-white p-2" /> : <div className="w-[220px] h-[220px] bg-rift-700" />}
        </div>
      </div>
    </div>
  );
}

/**
 * Shown at the first launch of a new install, never to someone who already
 * has cards (an update); again on request (Réglages → Aide).
 * `copies`: exemplaires in the collection; `onPair`: phone → Synchronisation.
 */
export default function Welcome({ copies = 0, pending = 0, onPair, onIntent, onVisibility }) {
  const [prefs, setPrefs] = usePrefs();
  const [open, setOpen] = useState(false);
  const [replay, setReplay] = useState(false); // rouverte depuis les Réglages : retour et Échap la ferment
  const [steps, setSteps] = useState(null); // intention dont on affiche les « Premiers pas »
  useEffect(() => { onVisibility?.(open); }, [open, onVisibility]);
  useEffect(() => onRequest((r) => { if (r.kind === 'welcome') { setReplay(true); setOpen(true); } }), []);
  useEffect(() => {
    if (prefs.onboardingDone) return;
    let active = true;
    (async () => {
      let paired = false;
      if (isDesktop) { try { paired = ((await window.riftboundDesktop.sync.info()).devices || []).length > 0; } catch { /* ignore */ } } else paired = getSyncState().paired;
      if (!active) return;
      if (shouldWelcome({ done: prefs.onboardingDone, copies, pending, paired })) setOpen(true);
      else setPrefs({ onboardingDone: true });
    })();
    return () => { active = false; };
  }, [prefs.onboardingDone, copies, pending, setPrefs]);
  const done = () => { setOpen(false); setPrefs({ onboardingDone: true }); };
  useBackHandler(open && replay, () => { done(); return true; });
  useEffect(() => {
    if (!open || !replay) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); done(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // Une seule question : l'intention fixe aussi le style de jeu (plus de second écran « Comment tu joues ? »).
  const choose = (intent) => {
    done();
    if (INTENT_STYLE[intent]) { writePlayStyle(INTENT_STYLE[intent]); markStyleChoiceSeen(); }
    onIntent?.(intent);
    if (!firstStepsHidden()) setSteps(intent);
  };
  const panel = steps && <FirstSteps intent={steps} mobile={!isDesktop} onGo={(i) => onIntent?.(i)} onClose={() => setSteps(null)} />;
  if (!open) return panel || null;
  return isDesktop ? <PcWelcome onDone={done} onIntent={choose} /> : <PhoneWelcome onDone={done} onIntent={choose} onPair={() => { done(); onPair?.(); }} />;
}
