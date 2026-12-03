import React, { useEffect, useState } from 'react';

import { useContentNotices } from '../lib/contentNotices.js';
import { APP_VERSION } from '../lib/appVersion.js';
import { euro } from '../lib/prices.js';
import { tx, locale } from '../lib/i18n.js';

const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return tx('à l’instant');
  if (m < 60) return tx('il y a {m} min', { m });
  const h = Math.round(m / 60);
  if (h < 24) return tx('il y a {h} h', { h });
  const d = Math.round(h / 24);
  return d > 1 ? tx('il y a {d} jours', { d }) : tx('il y a 1 jour');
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
  const phone = !devices.length ? tx('Téléphone : pas encore appairé') : last ? tx('Téléphone : synchronisé {ago}', { ago: ago(last) }) : tx('Téléphone : appairé, jamais synchronisé');
  const waiting = notices.cartes
    ? (notices.cartes.added ? tx('{n} nouvelle(s) carte(s) disponible(s)', { n: notices.cartes.added }) : tx('Cartes à mettre à jour'))
    : notices.traductions ? tx('{n} traduction(s) disponible(s)', { n: notices.traductions.count }) : null;
  const s = summary || {};
  const delta = s.valueSinceMonday;
  return (
    <footer className="cstat" aria-label={tx('État')}>
      <span className="cstat-lab">{tx('TRÉSOR')}</span>
      {s.hasPrices && (
        <span>{tx('Valeur')} <b>{euro(s.value || 0)}</b>
          {delta != null && Math.abs(delta) >= 0.5 && <em className={delta >= 0 ? 'up' : 'dn'}>{delta >= 0 ? '+' : '−'}{euro(Math.abs(delta))} {tx('depuis lundi')}</em>}
        </span>
      )}
      {s.addedWeek > 0 && <span><b>+{s.addedWeek.toLocaleString(locale())}</b> {tx('cette semaine')}</span>}
      <span><b>{Math.round((s.pct || 0) * 100)} %</b> {tx('complète')}</span>
      <button type="button" onClick={() => onSettings('sync')} className="cstat-btn">
        <i className={`cstat-dot ${fresh ? 'ok' : 'warn'}`} aria-hidden="true" />{phone}
      </button>
      {waiting && <button type="button" onClick={() => onSettings('content')} className="cstat-btn cstat-wait">{waiting}</button>}
      <button type="button" onClick={() => onSettings('about')} className="cstat-btn cstat-ver">v{APP_VERSION}</button>
    </footer>
  );
}
