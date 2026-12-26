import React, { useEffect, useState } from 'react';

import { useContentNotices } from '../lib/contentNotices.js';
import { APP_VERSION } from '../lib/appVersion.js';
import { estimateText, euro } from '../lib/prices.js';
import LastBackup from '../components/common/LastBackup.jsx';
import { t, locale } from '../lib/i18n.js';

const ago = (ts) => {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return t('collection.a_l_instant');
  if (m < 60) return t('commun.il_y_a_min', { m });
  const h = Math.round(m / 60);
  if (h < 24) return t('collection.il_y_a_h', { h });
  const d = Math.round(h / 24);
  return d > 1 ? t('collection.il_y_a_jours', { d }) : t('collection.il_y_a_1_jour');
};

/**
 * Barre d'état de l'univers Collection, PC (PLAN-collection-ecrin.md § 2.2) :
 * TRÉSOR · valeur (+ depuis lundi) · ajouts de la semaine · complétion · synchro
 * du téléphone · contenu à valider · version. Reprend la « zone d'état » de
 * l'ancienne barre latérale (chaque ligne reste cliquable vers Réglages).
 */
export default function CollectionStatusBar({ summary, onSettings }) {
  const notices = useContentNotices();
  const [devices, setDevices] = useState([]);
  useEffect(() => {
    const api = window.riftboundDesktop;
    if (!api) return undefined;
    const load = () => api.sync.info().then(i => setDevices(i.devices || [])).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    const off = api.sync.onDevicesChanged?.(load);
    return () => { clearInterval(t); off?.(); };
  }, []);
  const last = Math.max(0, ...devices.map(d => d.lastSync || 0));
  const fresh = last && Date.now() - last < 7 * 24 * 3600e3;
  const phone = !devices.length ? t('collection.telephone_pas_encore_appaire') : last ? t('collection.telephone_synchronise', { ago: ago(last) }) : t('collection.telephone_appaire_jamais_synchronise');
  const waiting = notices.cartes
    ? (notices.cartes.added ? t('collection.nouvelle_s_carte_s_disponible_s', { n: notices.cartes.added }) : t('collection.cartes_a_mettre_a_jour'))
    : notices.traductions ? t('collection.traduction_s_disponible_s', { n: notices.traductions.count }) : null;
  const s = summary || {};
  const delta = s.coverage?.unpriced ? null : s.valueSinceMonday;
  return (
    <footer className="cstat" aria-label={t('collection.etat')}>
      <span className="cstat-lab" title={t('collection.tresor_la_valeur_et_l_avancement')}>{t('collection.tresor')}</span>
      {s.hasPrices && (
        <span>{t('nav.valeur')} <b>{estimateText(s.coverage)}</b>
          {delta != null && Math.abs(delta) >= 0.5 && <em className={delta >= 0 ? 'up' : 'dn'}>{delta >= 0 ? '+' : '−'}{euro(Math.abs(delta))} {t('collection.variation_de_la_valeur_totale_depuis_2')}</em>}
        </span>
      )}
      {s.addedWeek > 0 && <span><b>+{s.addedWeek.toLocaleString(locale())}</b> {t('collection.cette_semaine')}</span>}
      <span><b>{Math.round((s.pct || 0) * 100)} %</b> {t('collection.complete')}</span>
      <button type="button" onClick={() => onSettings('sync')} className="cstat-btn">
        <i className={`cstat-dot ${fresh ? 'ok' : 'warn'}`} aria-hidden="true" />{phone}
      </button>
      <LastBackup className="cstat-backup" />
      {waiting && <button type="button" onClick={() => onSettings('content')} className="cstat-btn cstat-wait">{waiting}</button>}
      <button type="button" onClick={() => onSettings('about')} className="cstat-btn cstat-ver">v{APP_VERSION}</button>
    </footer>
  );
}
