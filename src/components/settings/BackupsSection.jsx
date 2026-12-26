import { toastMsg as setMsg } from '../../lib/notify.js';
import React, { useCallback, useEffect, useState } from 'react';
import { Archive, FolderOpen, RotateCcw, Save, Share2, Usb } from 'lucide-react';
import { SectionCard } from '../common/SectionCard.jsx';
import { useDialog } from '../common/Dialog.jsx';
import { isDesktop } from '../../lib/collectionDB.js';
import { AUTO_KEEP, REASON_LABEL } from '../../lib/autoBackup.js';
import { backupNow, exportAuto, listBackups, restoreAuto, publicCopyInfo, weeklyCopy, onPublicCopy, weeklyCopyAvailable } from '../../lib/localBackup.js';
import { usePrefs } from '../../lib/uiPrefs.js';
import Banner from '../common/Banner.jsx';
import LocalBackupSection from './LocalBackupSection.jsx';
import { t, locale, getLang } from '../../lib/i18n.js';

const PC_KEEP = 30; // electron/backups.cjs
const SHOWN = 8;

export const backupDate = (ts) => {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }).replace(':', getLang() === 'fr' ? ' h ' : ':');
  if (d.toDateString() === today.toDateString()) return t('reglages.aujourd_hui', { time });
  if (d.toDateString() === yesterday.toDateString()) return `Hier, ${time}`;
  return `${d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}, ${time}`;
};
const size = (b) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toLocaleString(locale(), { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round(b / 1024))} Ko`);
const copiesText = (n) => (n == null ? '' : `${t('valeur.exemplaire_s', { n: n.toLocaleString(locale()) })}`);

/** One line of the list (B.6.12): date, copies, size, « Restaurer » (and « Exporter » on the phone). */
function BackupRow({ b, onRestore, onExport, busy }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 border-b border-rift-700/60 last:border-0">
      <div className="flex-1 min-w-[150px]">
        <p className="text-[14px] text-rift-100">{backupDate(b.date ?? b.at)}</p>
        <p className="text-[12px] text-rift-400">
          {[copiesText(b.copies), size(b.size || 0), b.reason && b.reason !== 'quotidienne' ? REASON_LABEL[b.reason] : null].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="flex items-center gap-2 ml-auto">
        {onExport && <button onClick={() => onExport(b)} disabled={busy} className="btn-ghost text-[13px] py-1.5 px-2"><Share2 className="w-3.5 h-3.5" /> {t('reglages.exporter')}</button>}
        <button onClick={() => onRestore(b)} disabled={busy} className="btn-secondary text-[13px] py-1.5 px-3"><RotateCcw className="w-3.5 h-3.5" /> {t('reglages.restaurer')}</button>
      </div>
    </li>
  );
}

function BackupList({ list, ...rest }) {
  const [all, setAll] = useState(false);
  if (!list) return <p className="text-[13px] text-rift-400">{t('codex.chargement')}</p>;
  if (!list.length) return <p className="text-[13px] text-rift-400">{t('reglages.aucune_sauvegarde_pour_l_instant_la')}</p>;
  const shown = all ? list : list.slice(0, SHOWN);
  return (
    <>
      <ul>{shown.map(b => <BackupRow key={b.name} b={b} {...rest} />)}</ul>
      {list.length > SHOWN && (
        <button onClick={() => setAll(a => !a)} className="text-[13px] text-gold-400 mt-1">{all ? t('reglages.afficher_moins') : t('reglages.tout_afficher', { length: list.length })}</button>
      )}
    </>
  );
}


export const restoreMessage = (b, phone) => t('reglages.revenir_a_la_sauvegarde_du_l', { toLowerCase: backupDate(b.date ?? b.at).toLowerCase(), v1: b.copies != null ? ` (${copiesText(b.copies)})` : '', v2: phone
  ? t('reglages.le_pc_recevra_la_collection_restauree')
  : t('reglages.le_telephone_recevra_la_collection') });

// ─── PC ──────────────────────────────────────────────────────────────────

function PcBackups() {
  const api = window.riftboundDesktop;
  const { ask } = useDialog();
  const [list, setList] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [l, i] = await Promise.all([api.backup.list(), api.sync.info()]);
    setList(l);
    setInfo(i);
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (err) { setMsg({ ok: false, text: err.message }); } finally { setBusy(false); }
  };
  const restore = (b) => run(async () => {
    if (!await ask({ title: t('reglages.restaurer_cette_sauvegarde'), message: restoreMessage(b, false), confirmLabel: t('reglages.restaurer') })) return;
    const n = await api.backup.restore(b.name);
    setMsg({ ok: true, text: t('reglages.sauvegarde_restauree_fiches', { n }) });
    await load();
  });
  const extra = info?.extraBackup;

  return (
    <>
      <SectionCard icon={Archive} title={t('reglages.sauvegardes_automatiques')} status={t('reglages.gardees', { PC_KEEP })}>
        <p className="text-[13px] text-rift-400 mb-1">{t('reglages.a_l_ouverture_apres_une_synchro')}</p>
        <BackupList list={list} onRestore={restore} busy={busy} />
        <div className="flex flex-wrap gap-2 mt-3">
          <button onClick={() => run(async () => { await api.backup.now(); await load(); setMsg({ ok: true, text: t('reglages.sauvegarde_faite') }); })} disabled={busy} className="btn-primary text-[13px] py-2 px-3">
            <Save className="w-4 h-4" /> {t('reglages.sauvegarder_maintenant')}
          </button>
          <button onClick={() => api.backup.openFolder()} className="btn-ghost text-[13px] py-2 px-3"><FolderOpen className="w-4 h-4" /> {t('reglages.ouvrir_le_dossier')}</button>
        </div>
      </SectionCard>

      <SectionCard icon={Usb} title={t('reglages.dossier_supplementaire')}
        status={extra && (extra.ok
          ? <span className="text-state-ok font-semibold">{t('reglages.accessible')}</span>
          : <span className="text-state-warn font-semibold">{t('reglages.introuvable')}</span>)}>
        {extra ? (
          <>
            <p className="font-mono text-[13px] text-rift-100 break-all">{extra.dir}</p>
            <p className="text-[13px] text-rift-400 mt-1">
              {extra.ok
                ? t('reglages.chaque_sauvegarde_y_est_copiee_aussi', { PC_KEEP })
                : t('reglages.ce_dossier_n_est_pas_accessible')}
            </p>
          </>
        ) : (
          <p className="text-[13px] text-rift-400">
            {t('reglages.aucun_une_copie_de_chaque_sauvegarde')}
          </p>
        )}
        <div className="flex flex-wrap gap-2 mt-3">
          <button onClick={() => run(async () => { setInfo(await api.backup.chooseExtra()); })} disabled={busy} className="btn-secondary text-[13px] py-2 px-3">
            <FolderOpen className="w-4 h-4" /> {t('reglages.choisir_un_dossier')}
          </button>
          {extra && (
            <button onClick={() => run(async () => {
              if (!await ask({ title: t('reglages.ne_plus_utiliser_ce_dossier'), message: t('reglages.les_sauvegardes_deja_copiees_y_restent'), confirmLabel: t('reglages.ne_plus_utiliser') })) return;
              setInfo(await api.backup.clearExtra());
            })} disabled={busy} className="btn-ghost text-[13px] py-2 px-3">{t('reglages.ne_plus_utiliser')}</button>
          )}
        </div>
      </SectionCard>
    </>
  );
}

// ─── Phone ───────────────────────────────────────────────────────────────

function PhoneBackups() {
  const { ask } = useDialog();
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setList(await listBackups().catch(() => [])), []);
  useEffect(() => { load(); }, [load]);

  const run = async (fn) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (err) { setMsg({ ok: false, text: err.message }); } finally { setBusy(false); }
  };
  const restore = (b) => run(async () => {
    if (!await ask({ title: t('reglages.restaurer_cette_sauvegarde'), message: restoreMessage(b, true), confirmLabel: t('reglages.restaurer') })) return;
    await restoreAuto(b.name);
    setMsg({ ok: true, text: t('reglages.sauvegarde_du_restauree', { toLowerCase: backupDate(b.at).toLowerCase() }) });
    await load();
  });
  const doExport = (b) => run(async () => {
    const where = await exportAuto(b.name);
    setMsg({ ok: true, text: t('reglages.copiee_dans', { where }) });
  });

  return (
    <SectionCard icon={Archive} title={t('reglages.sauvegardes_automatiques')} status={t('reglages.gardees_2', { AUTO_KEEP })}>
      <p className="text-[13px] text-rift-400 mb-1">{t('reglages.une_par_jour_quand_quelque_chose')}</p>
      <BackupList list={list} onRestore={restore} onExport={doExport} busy={busy} />
      <button onClick={() => run(async () => {
        const made = await backupNow();
        await load();
        setMsg(made ? { ok: true, text: t('reglages.sauvegarde_faite') } : { ok: false, text: t('reglages.rien_a_sauvegarder_la_collection_est') });
      })} disabled={busy} className="btn-primary text-[13px] py-2 px-3 mt-3">
        <Save className="w-4 h-4" /> {t('reglages.sauvegarder_maintenant')}
      </button>
      {weeklyCopyAvailable() && <WeeklyCopy />}
    </SectionCard>
  );
}

/** Weekly copy in Documents/Riftbound (CORRECTIONS-v3 D), on by default. */
function WeeklyCopy() {
  const [prefs, setPrefs] = usePrefs();
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => publicCopyInfo().then(setInfo).catch(() => {}), []);
  useEffect(() => { load(); return onPublicCopy(load); }, [load]);
  const on = prefs.weeklyDocCopy !== false;
  const now = async () => { setBusy(true); try { await weeklyCopy({ force: true }); await load(); } finally { setBusy(false); } };
  return (
    <div className="mt-4 pt-3 border-t border-rift-600/40 space-y-2">
      <label className="flex items-center gap-3 text-[15px] text-rift-100 cursor-pointer min-h-[40px]">
        <input type="checkbox" checked={on} onChange={e => setPrefs({ weeklyDocCopy: e.target.checked })} className="w-4 h-4 accent-[#c8aa6e]" />
        {t('reglages.copie_hebdomadaire_dans_documents')}
      </label>
      <p className="text-[13px] text-rift-400">{t('reglages.une_fois_par_semaine_si_quelque')}</p>
      {info?.okAt && <p className="text-[13px] text-rift-300">{t('reglages.derniere_copie')} {backupDate(info.okAt).toLowerCase()}{info.where ? ` · ${info.where}` : ''}</p>}
      {info?.error && (
        <Banner tone="bad" action={{ label: busy ? 'Copie…' : t('scanner.reessayer'), onClick: now }}>
          {t('reglages.la_copie_dans_documents_a_echoue')}{info.error}{t('reglages.vos_sauvegardes_restent_dans_l_appli')}
        </Banner>
      )}
      {on && !info?.error && <button onClick={now} disabled={busy} className="btn-ghost text-[13px] py-1.5 px-3 border border-rift-600"><Share2 className="w-3.5 h-3.5" /> {busy ? t('reglages.copie') : t('reglages.copier_maintenant')}</button>}
    </div>
  );
}

/** Réglages → Sauvegardes (B.6.12): automatic backups, extra folder (PC), backup file. */
export default function BackupsSection() {
  return (
    <div className="space-y-4">
      {isDesktop ? <PcBackups /> : <PhoneBackups />}
      <LocalBackupSection />
    </div>
  );
}
