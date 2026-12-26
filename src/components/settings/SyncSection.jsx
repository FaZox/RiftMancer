import React, { useEffect, useState, useCallback } from 'react';
import { SyncLog } from './SyncHistory.jsx';
import { usePrefs } from '../../lib/uiPrefs.js';
import { REMINDER_DAYS } from '../../lib/syncReminder.js';
import Banner from '../common/Banner.jsx';
import { APP_VERSION } from '../../lib/appVersion.js';
import { phoneCompat, pcCompat } from '../../lib/versionCompat.js';
import { PROTO } from '../../lib/syncProtocol.js';
import QRCode from 'qrcode';
import { RefreshCw, Smartphone, Monitor, QrCode, Wifi, WifiOff, Unlink, KeyRound, Image as ImageIcon, Upload, Download, Send, Search, ShieldCheck, AlertTriangle } from 'lucide-react';
import { isDesktop } from '../../lib/collectionDB.js';
import {
  getSyncState, subscribeSync, syncNow, pair, unpair, setFullImages, searchPcOnNetwork,
} from '../../lib/syncClient.js';
import { isNative } from '../../lib/nativeAssets.js';
import QrScanner from './QrScanner.jsx';
import { useDialog } from '../common/Dialog.jsx';
import { t, locale } from '../../lib/i18n.js';

function timeAgo(ts) {
  if (!ts) return 'jamais';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return t('collection.a_l_instant');
  const m = Math.round(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return new Date(ts).toLocaleDateString(locale());
}

const sectionClass = 'rounded-2xl bg-rift-800/60 border border-rift-600/20 p-5 space-y-4';

/** Settings section: phone ↔ PC synchronisation. */
export default function SyncSection() {
  return isDesktop ? <DesktopSync /> : <PhoneSync />;
}

// ─── PC side: show the pairing QR code and the paired phones ─────────────
function DesktopSync() {
  const { ask } = useDialog();
  const api = window.riftboundDesktop;
  const [info, setInfo] = useState(null);
  const [qr, setQr] = useState(null);
  const [, setTick] = useState(0);

  const refresh = useCallback(async () => setInfo(await api.sync.info()), [api]);

  useEffect(() => {
    refresh();
    const off = api.sync.onDevicesChanged(refresh);
    const t = setInterval(() => setTick(x => x + 1), 30000);
    return () => { off(); clearInterval(t); };
  }, [api, refresh]);

  // Pairing is accepted only while this QR code is shown (5 min, renewed).
  useEffect(() => {
    api.sync.openPairing?.();
    const t = setInterval(() => api.sync.openPairing?.(), 4 * 60 * 1000);
    return () => clearInterval(t);
  }, [api]);

  const code = info && JSON.stringify({
    t: 'riftbound-pair', v: 2, id: info.pcId, n: info.name, p: info.port, h: info.ips, k: info.token,
  });

  useEffect(() => {
    if (!code) return;
    QRCode.toDataURL(code, { margin: 1, width: 240, errorCorrectionLevel: 'M' }).then(setQr);
  }, [code]);

  if (!info) return null;
  // A phone paired in the last 7 days: remind to renew the key if it was not ours.
  const recent = info.devices.filter(d => d.firstSync && Date.now() - d.firstSync < 7 * 24 * 3600 * 1000);

  return (
    <section className={sectionClass}>
      <h2 className="text-sm font-semibold text-rift-100 flex items-center gap-2">
        <Monitor className="w-4 h-4 text-gold-400" />
        {t('reglages.synchronisation_avec_le_telephone')}
      </h2>
      <label className="flex items-center justify-between gap-3 text-xs text-rift-200">
        <span>
          {t('reglages.autoriser_la_synchronisation_sur_le')}
          <span className="block text-[12px] text-rift-500">{t('reglages.desactive_le_pc_n_est_plus')}</span>
        </span>
        <input type="checkbox" checked={info.lanSync !== false} onChange={async (e) => setInfo(await api.sync.setLan(e.target.checked))} />
      </label>
      <p className="text-[12px] text-rift-400 flex items-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-green-400" />
        {t('reglages.echanges_chiffres_une_cle_par_telephone')}
      </p>
      {recent.length > 0 && (
        <p className="text-[12px] text-amber-300 flex items-start gap-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 p-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
          <span>
            {t('reglages.appareil_appaire_recemment')} {recent.map(d => d.name).join(', ')}{t('reglages.si_ce_n_est_pas_le')}
          </span>
        </p>
      )}
      <p className="text-xs text-rift-400">
        {t('reglages.dans_l_application_android_reglages')}
      </p>

      <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
        {qr && <img src={qr} alt={t('reglages.qr_code_d_appairage')} className="w-48 h-48 rounded-xl bg-white p-2" />}
        <div className="space-y-2 text-xs text-rift-300 w-full">
          <p><span className="text-rift-500">{t('reglages.pc')}</span> {info.name}</p>
          <p><span className="text-rift-500">{t('reglages.adresse')}{info.ips.length > 1 ? 's' : ''} :</span> {info.ips.length ? info.ips.map(ip => `${ip}:${info.port}`).join(', ') : t('reglages.aucun_reseau_detecte')}</p>
          {info.devices.map(d => pcCompat({ myVersion: info.appVersion, phoneVersion: d.appVersion, phoneName: d.name })).filter(Boolean).map((c, i) => (
            <Banner key={i} tone={c.tone}>{c.text}</Banner>
          ))}
          <div>
            <p className="text-rift-500 mb-1">{t('reglages.telephones_appaires')}</p>
            {info.devices.length === 0 ? (
              <p className="text-rift-400">{t('reglages.aucun_pour_l_instant')}</p>
            ) : info.devices.map(d => (
              <p key={d.id} className="flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-gold-400" />
                <span className="flex-1">{d.name}{d.appVersion ? ` (v${d.appVersion})` : ''} — {d.lastSync ? `synchro ${timeAgo(d.lastSync)}` : t('reglages.appaire', { timeAgo: timeAgo(d.pairedAt || d.firstSync) })}</span>
                <button
                  onClick={async () => {
                    if (!await ask({ title: t('reglages.dissocier', { name: d.name }), message: t('reglages.sa_cle_est_supprimee_il_ne'), confirmLabel: t('reglages.dissocier_2'), destructive: true })) return;
                    setInfo(await api.sync.removeDevice(d.id));
                  }}
                  className="btn-ghost text-[12px] py-1 px-2 rounded-lg text-red-400"
                >
                  <Unlink className="w-3 h-3" /> {t('reglages.dissocier_2')}
                </button>
              </p>
            ))}
          </div>
          <button
            onClick={() => navigator.clipboard?.writeText(code)}
            className="btn-ghost text-xs py-1.5 px-3 rounded-xl"
          >
            {t('reglages.copier_le_code_d_appairage')}
          </button>
        </div>
      </div>

      <p className="text-[12px] text-amber-400/80">
        {t('reglages.si_le_telephone_ne_trouve_pas')}
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={async () => {
            if (!await ask({ title: t('reglages.changer_le_qr_code'), message: t('reglages.les_qr_codes_deja_affiches_ou'), confirmLabel: t('reglages.changer_le_qr_code_2') })) return;
            setInfo(await api.sync.regenerateToken());
          }}
          className="btn-ghost text-xs py-2 px-3 rounded-xl"
        >
          <KeyRound className="w-3.5 h-3.5" /> {t('reglages.nouveau_qr_code')}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {info.phoneOffer ? (
          <>
            <span className="text-xs text-state-warn flex-1 min-w-[200px]">{t('reglages.envoi_prepare_le_telephone_affichera_le')}</span>
            <button onClick={async () => setInfo(await api.sync.offer(false))} className="btn-ghost text-xs py-2 px-3">{t('reglages.annuler_l_envoi')}</button>
          </>
        ) : (
          <button onClick={async () => setInfo(await api.sync.offer(true))} className="btn-secondary text-xs py-2 px-3">
            <Send className="w-3.5 h-3.5" /> {t('reglages.envoyer_sur_le_telephone')}
          </button>
        )}
      </div>
      <p className="text-[12px] text-rift-500">
        {t('reglages.le_pc_ne_peut_pas_joindre')}
      </p>
      <SyncLog refreshKey={info.devices.map(d => d.lastSync).join()} />
      <p className="text-[12px] text-rift-500">
        {t('reglages.sauvegardes_reglages_sauvegardes')}{info.lastBackup ? t('reglages.derniere_2', { timeAgo: timeAgo(info.lastBackup) }) : ''}
      </p>
    </section>
  );
}

// ─── Phone side: pair, status, sync now ──────────────────────────────────
/**
 * The three manual sync directions. Nothing is ever synchronised
 * automatically: each button is one exchange, when you decide.
 */
export function SyncButtons({ s }) {
  const syncing = s.status === 'syncing';
  return (
    <div className="space-y-2">
      {s.pcOffer && (
        <div className="flex items-center gap-2 px-3 py-2 border border-state-warn/55 bg-state-warn/10 text-[13px] text-rift-100">
          <Download className="w-4 h-4 text-state-warn flex-shrink-0" />
          <span className="flex-1">{t('reglages.le_pc_veut_vous_envoyer_ses')}{new Date(s.pcOffer).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}).</span>
          <button onClick={() => syncNow('pull')} disabled={syncing} className="btn-primary text-xs py-1.5 px-3">{t('reglages.recevoir')}</button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => syncNow('push')} disabled={syncing} className="btn-secondary text-xs py-2 px-2">
          <Upload className="w-4 h-4" /> {t('reglages.envoyer_sur_le_pc')}{s.pending ? ` (${s.pending})` : ''}
        </button>
        <button onClick={() => syncNow('pull')} disabled={syncing} className="btn-secondary text-xs py-2 px-2">
          <Download className="w-4 h-4" /> {t('reglages.recevoir_du_pc')}
        </button>
      </div>
      <button onClick={() => syncNow('both')} disabled={syncing} className="btn-primary w-full text-sm">
        <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} /> {t('reglages.synchroniser_les_deux_sens')}
      </button>
      <p className="text-[12px] text-rift-500">
        {t('reglages.envoyer_vos_changements_partent_sur_le')}
      </p>
      <ReminderSetting />
    </div>
  );
}

/** Lot 3.2: after how many days unsent changes are recalled on the Collection screen. */
function ReminderSetting() {
  const [prefs, setPrefs] = usePrefs();
  const days = prefs.syncReminderDays ?? 7;
  return (
    <div className="pt-1">
      <p className="text-[12px] text-rift-300 mb-1">{t('reglages.rappel_quand_des_changements_attendent')}</p>
      <div className="seg" role="radiogroup" aria-label={t('reglages.rappel_de_synchro')}>
        {[...REMINDER_DAYS, 0].map(d => (
          <button key={d} role="radio" aria-checked={days === d} onClick={() => setPrefs({ syncReminderDays: d, syncReminderDismissedAt: null })}>
            {d ? `${d} j` : t('reglages.jamais')}
          </button>
        ))}
      </div>
    </div>
  );
}

function PhoneSync() {
  const { ask } = useDialog();
  const [s, setS] = useState(getSyncState());
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const off = subscribeSync(setS);
    const t = setInterval(() => setTick(x => x + 1), 30000);
    return () => { off(); clearInterval(t); };
  }, []);

  const doPair = useCallback(async (text) => {
    setScanning(false);
    setBusy(true);
    setMessage(null);
    try {
      await pair(text);
      setMessage({ ok: true, text: t('reglages.appaire_appuyez_sur_synchroniser') });
      setManual('');
    } catch (err) {
      setMessage({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }, []);

  const statusText = {
    idle: s.lastSync ? t('reglages.derniere_synchro', { timeAgo: timeAgo(s.lastSync) }) : t('reglages.jamais_synchronise'),
    syncing: 'Synchronisation…',
    ok: t('reglages.synchronise', { timeAgo: timeAgo(s.lastSync) }),
    offline: t('reglages.pc_injoignable_derniere_synchro', { timeAgo: timeAgo(s.lastSync) }),
    error: s.lastError || 'Erreur',
  }[s.status];

  return (
    <section className={sectionClass}>
      <h2 className="text-sm font-semibold text-rift-100 flex items-center gap-2">
        <Smartphone className="w-4 h-4 text-gold-400" />
        {t('reglages.synchronisation_avec_le_pc')}
      </h2>

      {!s.paired ? (
        <>
          <p className="text-xs text-rift-400">
            {t('reglages.ouvrez_l_application_pc_allez_dans')}
          </p>
          <button onClick={() => setScanning(true)} disabled={busy} className="btn-primary text-xs py-2 px-4 rounded-xl">
            <QrCode className="w-4 h-4" /> {busy ? t('reglages.connexion') : t('reglages.scanner_le_qr_code_du_pc')}
          </button>
          <details className="text-xs text-rift-400">
            <summary className="cursor-pointer">{t('reglages.ou_coller_le_code_d_appairage')}</summary>
            <textarea
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              rows={3}
              className="mt-2 w-full bg-rift-800/50 border border-rift-600/30 rounded-xl text-xs text-rift-100 p-2 focus:outline-none focus:border-gold-500/60"
              placeholder='{"t":"riftbound-pair",…}'
            />
            <button onClick={() => doPair(manual)} disabled={!manual.trim() || busy} className="btn-secondary text-xs py-1.5 px-3 rounded-xl mt-2">
              {t('reglages.appairer')}
            </button>
          </details>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 text-xs">
            {s.status === 'offline' || s.status === 'error'
              ? <WifiOff className="w-4 h-4 text-amber-400" />
              : <Wifi className="w-4 h-4 text-green-400" />}
            <span className="text-rift-200">{s.pcName}</span>
            <span className={s.status === 'error' ? 'text-red-400' : 'text-rift-400'}>· {statusText}</span>
          </div>
          <p className="text-[12px] text-rift-400">
            {s.pending > 0
              ? t('reglages.modification_a_envoyer_au_pc', { n: s.pending })
              : t('reglages.aucune_modification_en_attente')}
            {' '}{t('reglages.en_cas_de_modification_de_la')}
          </p>
          {(() => {
            const c = s.status === 'error' && s.pcProto != null ? null : phoneCompat({ myProto: PROTO, pcProto: s.pcProto, myVersion: APP_VERSION, pcVersion: s.pcVersion?.version });
            return c && <Banner tone={c.tone}>{c.text}</Banner>;
          })()}
          {Math.abs(s.clockSkew || 0) > 2 * 60 * 1000 && (
            <p className="text-[12px] text-amber-300">
              {t('reglages.l_heure_du_telephone_a')} {Math.round(Math.abs(s.clockSkew) / 60000)} {t('reglages.min')} {s.clockSkew > 0 ? 'de retard' : t('reglages.d_avance')} {t('reglages.sur_le_pc_les_dates_sont')}
            </p>
          )}
          {s.images && (
            <div className="space-y-1">
              <p className="text-[12px] text-rift-400 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" /> {t('reglages.images')} {s.images.done} / {s.images.total}
              </p>
              <div className="h-1.5 rounded-full bg-rift-700 overflow-hidden">
                <div className="h-full bg-gold-400" style={{ width: `${(100 * s.images.done) / Math.max(1, s.images.total)}%` }} />
              </div>
            </div>
          )}
          {isNative && (
            <label className="flex items-center justify-between text-xs text-rift-300">
              <span>{t('reglages.telecharger_les_images_en_grand_130')}</span>
              <input type="checkbox" checked={s.fullImages} onChange={(e) => setFullImages(e.target.checked)} />
            </label>
          )}
          <SyncButtons s={s} />
          {s.status === 'offline' && (
            <div className="space-y-1">
              <p className="text-[12px] text-rift-400">
                {t('reglages.le_pc_a_peut_etre_change')}
              </p>
              <button
                onClick={async () => {
                  setMessage(null);
                  const ok = await searchPcOnNetwork();
                  setMessage(ok ? { ok: true, text: t('reglages.pc_retrouve_vous_pouvez_synchroniser') } : { ok: false, text: t('reglages.pc_introuvable_sur_ce_reseau') });
                }}
                disabled={!!s.searching}
                className="btn-secondary text-xs py-2 px-3 rounded-xl"
              >
                <Search className="w-3.5 h-3.5" />
                {s.searching ? t('reglages.recherche', { done: s.searching.done, total: s.searching.total }) : t('reglages.rechercher_le_pc_sur_le_reseau')}
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={async () => { if (await ask({ title: t('reglages.dissocier_ce_telephone_du_pc'), message: t('reglages.les_cartes_restent_sur_le_telephone'), confirmLabel: t('reglages.dissocier_2'), destructive: true })) unpair(); }}
              className="btn-ghost text-xs py-2 px-3 rounded-xl text-red-400"
            >
              <Unlink className="w-3.5 h-3.5" /> {t('reglages.dissocier_2')}
            </button>
          </div>
        </>
      )}

      {message && <p className={`text-xs ${message.ok ? 'text-green-400' : 'text-red-400'}`}>{message.text}</p>}
      {s.paired && <SyncLog refreshKey={s.lastSync} />}
      {scanning && <QrScanner onResult={doPair} onClose={() => setScanning(false)} />}
    </section>
  );
}
