import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useDialog } from './Dialog.jsx';
import { isDesktop } from '../../lib/collectionDB.js';
import { listBackups, restoreAuto } from '../../lib/localBackup.js';
import { backupDate, restoreMessage } from '../settings/BackupsSection.jsx';
import { toastMsg } from '../../lib/notify.js';
import { t } from '../../lib/i18n.js';

/** Dernière sauvegarde automatique (PC : api.backup, téléphone : localBackup) + restauration en un clic, avec confirmation. */
export default function LastBackup({ className = '' }) {
  const { ask } = useDialog();
  const [last, setLast] = useState(undefined); // undefined = chargement, null = aucune
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const api = window.riftboundDesktop;
      const list = isDesktop && api?.backup ? await api.backup.list() : await listBackups();
      const sorted = [...(list || [])].sort((a, b) => (b.date ?? b.at ?? 0) - (a.date ?? a.at ?? 0));
      setLast(sorted[0] || null);
    } catch { setLast(null); }
  }, []);
  useEffect(() => { load(); }, [load]);
  if (last === undefined) return null;
  const date = last ? backupDate(last.date ?? last.at) : '';
  const restore = async () => {
    if (!last || busy) return;
    const phone = !(isDesktop && window.riftboundDesktop?.backup);
    if (!await ask({ title: t('reglages.restaurer_cette_sauvegarde'), message: restoreMessage(last, phone), confirmLabel: t('reglages.restaurer') })) return;
    setBusy(true);
    try {
      if (phone) await restoreAuto(last.name); else await window.riftboundDesktop.backup.restore(last.name);
      toastMsg({ ok: true, text: t('reglages.sauvegarde_du_restauree', { toLowerCase: date.toLowerCase() }) });
      await load();
    } catch (err) { toastMsg({ ok: false, text: err.message }); } finally { setBusy(false); }
  };
  return (
    <div className={`flex items-center gap-2 text-[13px] text-rift-300 ${className}`} data-testid="last-backup">
      <span>{last ? t('commun.derniere_sauvegarde_auto', { date }) : t('commun.aucune_sauvegarde_auto')}</span>
      {last && (
        <button type="button" onClick={restore} disabled={busy} aria-label={t('commun.restaurer_sauvegarde_du', { date })}
          className="inline-flex items-center gap-1 text-gold-400 underline-offset-2 hover:underline min-h-[28px] px-1">
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />{t('reglages.restaurer')}
        </button>
      )}
    </div>
  );
}
