import { toastMsg as setMsg } from '../../lib/notify.js';
import React, { useState } from 'react';
import { Download, Upload, HardDrive } from 'lucide-react';
import { SectionCard } from '../common/SectionCard.jsx';
import { useDialog } from '../common/Dialog.jsx';
import { exportBackup, parseBackup, restoreBackup } from '../../lib/localBackup.js';
import { t, locale } from '../../lib/i18n.js';

/** Settings: save the whole collection in a file / restore it (no PC needed). */
export default function LocalBackupSection() {
  const { ask } = useDialog();
  const [busy, setBusy] = useState(false);

  const doExport = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await exportBackup();
      setMsg({ ok: true, text: t('reglages.sauvegarde_enregistree_cartes', { copies: r.copies, where: r.where }) });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally { setBusy(false); }
  };

  const doImport = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true); setMsg(null);
    try {
      const b = parseBackup(await f.text());
      const date = b.at ? new Date(b.at).toLocaleString(locale()) : '?';
      const ok = await ask({
        title: t('reglages.restaurer_ce_fichier'),
        message: t('reglages.remplacer_toute_la_collection_par_cette', { date, copies: b.copies }),
        confirmLabel: t('reglages.restaurer'),
      });
      if (!ok) return;
      await restoreBackup(b);
      setMsg({ ok: true, text: t('reglages.sauvegarde_du_restauree_2', { date }) });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally { setBusy(false); }
  };

  return (
    <SectionCard icon={HardDrive} title={t('reglages.fichier_de_sauvegarde')}>
      <p className="text-[13px] text-rift-400">{t('reglages.toute_la_collection_cartes_souhaits')}</p>
      <div className="flex flex-wrap gap-2 mt-3">
        <button onClick={doExport} disabled={busy} className="btn-secondary text-[13px] py-2 px-3"><Download className="w-4 h-4" /> {t('reglages.enregistrer_une_sauvegarde')}</button>
        <label className={`btn-ghost text-[13px] py-2 px-3 cursor-pointer ${busy ? 'opacity-40 pointer-events-none' : ''}`}>
          <Upload className="w-4 h-4" /> {t('reglages.restaurer_un_fichier')}
          <input type="file" accept=".json,application/json" onChange={doImport} className="hidden" />
        </label>
      </div>
    </SectionCard>
  );
}
