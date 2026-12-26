import React from 'react';

import { t } from '../../lib/i18n.js';

/**
 * Un hexagone de la grille « Réglages » (PC 84×96, téléphone 76×86) : bord
 * dégradé or, icône or dans le fond nuit, pastille hexagonale en haut à droite
 * (verte « ok » / orange « warn »), nom en Cinzel et ligne d'état colorée.
 * `open` : section actuellement ouverte (cadre or).
 */
export default function SettingsHex({ s, status, tone, open, onClick }) {
  return (
    <button type="button" className={`hcell ${open ? 'on' : ''}`} onClick={onClick}
      aria-current={open ? 'page' : undefined} aria-label={`${s.label} — ${status || ''}`}>
      <span className="h">
        <span className="hin"><s.icon aria-hidden="true" /></span>
        {tone && (
          <span className={`badge ${tone}`} role="img"
            aria-label={tone === 'ok' ? t('reglages.tout_va_bien') : t('reglages.quelque_chose_a_faire')}
            title={tone === 'ok' ? t('reglages.tout_va_bien') : t('reglages.quelque_chose_a_faire')} />
        )}
      </span>
      <b>{s.label}</b>
      {status && <small className={tone || ''}>{status}</small>}
    </button>
  );
}
