import React, { useEffect, useState } from 'react';
import { FileText, Sparkles } from 'lucide-react';
import { useDialog } from '../common/Dialog.jsx';
import Sheet from '../common/Sheet.jsx';
import { WhatsNewList, currentNotes } from '../common/WhatsNew.jsx';
import { getSyncState, subscribeSync } from '../../lib/syncClient.js';
import { t, locale } from '../../lib/i18n.js';

const day = (t) => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * À propos (lot 4.6, B.4 line 9): the version of the other device seen at the
 * last sync, and « Nouveautés » of this version.
 */
export default function AboutVersions() {
  const api = typeof window !== 'undefined' ? window.riftboundDesktop : null;
  const [phones, setPhones] = useState([]);
  const [s, setS] = useState(getSyncState);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (api) { api.sync.info().then(i => setPhones(i.devices || [])).catch(() => {}); return undefined; }
    return subscribeSync(setS);
  }, [api]);
  const notes = currentNotes();
  const { inform } = useDialog();
  const [busy, setBusy] = useState(false);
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
    <div className="space-y-1 text-[13px] text-rift-400">
      {api
        ? phones.filter(d => d.appVersion).map(d => <p key={d.id}>{d.name} : v{d.appVersion} {t('reglages.vu_le')} {day(d.lastSync)})</p>)
        : s.pcVersion && <p>{t('reglages.pc_v')}{s.pcVersion.version} {t('reglages.vu_le')} {day(s.pcVersion.at)})</p>}
      <button onClick={report} disabled={busy} className="inline-flex items-center gap-1.5 text-gold-400 hover:text-gold-300 min-h-[36px] mr-4">
        <FileText size={14} /> {busy ? t('reglages.creation_du_rapport') : t('reglages.creer_un_rapport')}
      </button>
      {notes && (
        <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 text-gold-400 hover:text-gold-300 min-h-[36px]">
          <Sparkles size={14} /> {t('reglages.nouveautes_de_cette_version')}
        </button>
      )}
      {notes && (
        <Sheet open={open} title={t('reglages.nouveautes')} onClose={() => setOpen(false)}>
          <div className="space-y-4 pb-2">
            <p className="text-[13px] text-rift-400">{t('meta.version')} {notes.title}</p>
            <WhatsNewList notes={notes} />
          </div>
        </Sheet>
      )}
    </div>
  );
}
