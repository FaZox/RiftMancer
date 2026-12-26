import { toastMsg as setMsg } from '../../lib/notify.js';
import React, { useCallback, useEffect, useState } from 'react';
import { Download, ExternalLink, RefreshCw, RotateCw } from 'lucide-react';
import Banner from '../common/Banner.jsx';
import { isDesktop } from '../../lib/collectionDB.js';
import { APP_VERSION } from '../../lib/appVersion.js';
import { fetchLatestRelease } from '../../lib/releaseCheck.js';
import { t } from '../../lib/i18n.js';

/**
 * Mise à jour (lot L3) : PC → electron/updater.cjs (téléchargement et installation seulement après le
 * clic) ; Android → notification et lien vers la release GitHub. L'installeur n'est pas signé.
 */
const api = () => window.riftboundDesktop?.update;

/** { state, check, download, install, openRelease } : l'état de la mise à jour, tenu à jour par les événements du PC. */
export function useUpdate() {
  const [s, setS] = useState({ plan: 'off', available: null, progress: null, downloaded: false, error: null, checking: false });
  const refresh = useCallback(async () => { try { const st = await api()?.state(); if (st) setS({ ...st }); } catch { /* old app */ } }, []);
  useEffect(() => {
    if (!isDesktop || !api()) return undefined;
    refresh();
    return api().on(() => refresh());
  }, [refresh]);
  return {
    state: s,
    check: async () => { setS(x => ({ ...x, checking: true })); try { const st = await api().check(); setS({ ...st }); } catch { refresh(); } },
    download: async () => { setS(x => ({ ...x, progress: 0 })); await api().download(); refresh(); },
    install: () => api().install(),
    openRelease: () => api().openRelease(),
  };
}

function PhoneUpdate() {
  const [found, setFound] = useState(null);
  const check = async () => {
    setMsg(null);
    try { const r = await fetchLatestRelease(APP_VERSION); setFound(r); if (!r) setMsg(t('reglages.l_appli_est_a_jour')); } catch { setMsg(t('reglages.impossible_de_joindre_github_pour_l')); }
  };
  return (
    <div className="space-y-3">
      <p className="text-[14px] text-rift-200">{t('reglages.version_installee', { v: APP_VERSION })}</p>
      <button onClick={check} className="btn-secondary text-[14px] py-2 px-3"><RefreshCw className="w-4 h-4" /> {t('reglages.rechercher_une_mise_a_jour')}</button>
      {found && (
        <Banner tone="info" action={{ label: t('reglages.notes_de_version'), onClick: () => window.open(found.url, '_blank', 'noopener') }}>
          {t('reglages.la_version_est_disponible_telechargez_la', { v: found.version })}
        </Banner>
      )}
    </div>
  );
}

export default function UpdateSection() {
  const u = useUpdate();
  if (!isDesktop || !api()) return <PhoneUpdate />;
  const s = u.state;
  const off = s.plan === 'off';
  return (
    <div className="space-y-3">
      <p className="text-[14px] text-rift-200">{t('reglages.version_installee', { v: s.current || APP_VERSION })}</p>
      {off ? (
        <p className="text-[13px] text-rift-400">{t('reglages.la_recherche_de_mise_a_jour')}</p>
      ) : (
        <>
          <button onClick={u.check} disabled={s.checking} className="btn-secondary text-[14px] py-2 px-3">
            <RefreshCw className="w-4 h-4" /> {s.checking ? t('reglages.recherche_2') : t('reglages.rechercher_une_mise_a_jour')}
          </button>
          {s.error && <p className="text-[13px] text-state-bad">{t('reglages.mise_a_jour_impossible', { err: s.error })}</p>}
          {!s.available && !s.checking && !s.error && s.checkedAt && <p className="text-[13px] text-rift-300">{t('reglages.l_appli_est_a_jour')}</p>}
          {s.available && (
            <div className="p-3 bg-rift-800 border border-rift-700 border-l-[3px] border-l-gold-400 space-y-2">
              <p className="text-[14px] text-rift-100">{t('reglages.la_version_est_disponible', { v: s.available.version })}</p>
              {s.progress != null && !s.downloaded && <progress className="w-full" max="100" value={s.progress} aria-label={t('reglages.telechargement')} />}
              <div className="flex flex-wrap gap-2">
                {s.plan === 'auto' && !s.downloaded && s.progress == null && (
                  <button onClick={u.download} className="btn-primary text-[14px] py-2 px-3"><Download className="w-4 h-4" /> {t('reglages.telecharger_la_mise_a_jour')}</button>
                )}
                {s.downloaded && <button onClick={u.install} className="btn-primary text-[14px] py-2 px-3"><RotateCw className="w-4 h-4" /> {t('reglages.redemarrer_et_installer')}</button>}
                <button onClick={u.openRelease} className="btn-ghost text-[14px] py-2 px-3"><ExternalLink className="w-4 h-4" /> {t('reglages.notes_de_version')}</button>
              </div>
              {s.plan === 'notify' && <p className="text-[13px] text-rift-400">{t('reglages.cette_version_contient_les_cartes')}</p>}
              {s.available.notes && <pre className="text-[12px] text-rift-300 whitespace-pre-wrap max-h-40 overflow-auto">{s.available.notes}</pre>}
            </div>
          )}
          <p className="text-[12px] text-rift-500">{t('reglages.l_installeur_n_est_pas_signe')}</p>
        </>
      )}
    </div>
  );
}

/** Bandeau discret en bas de l'appli PC quand une mise à jour est prête (ou à signaler). */
export function UpdateBanner({ onOpen }) {
  const u = useUpdate();
  const [hidden, setHidden] = useState(null);
  const s = u.state;
  const v = s.available?.version;
  if (!isDesktop || !v || hidden === v) return null;
  const ready = s.downloaded;
  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[560px] w-[calc(100%-24px)]">
      <Banner tone={ready ? 'ok' : 'info'} onClose={() => setHidden(v)}
        action={ready ? { label: t('reglages.redemarrer_et_installer'), onClick: u.install } : { label: t('meta.voir'), onClick: onOpen }}>
        {ready ? t('reglages.la_version_est_prete_a_etre', { v }) : t('reglages.la_version_est_disponible', { v })}
      </Banner>
    </div>
  );
}
