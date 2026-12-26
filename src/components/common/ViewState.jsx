import React from 'react';
import { t } from '../../lib/i18n.js';
import { viewState } from '../../lib/viewState.js';

/** Message d'état d'une vue sans données : vide, chargement, erreur ou hors ligne, avec une action utile. */
export default function ViewState({ loading, error, offline, count = 0, empty, action, onAction, onRetry }) {
  const state = viewState({ loading, error, offline, count });
  if (state === 'ready') return null;
  const text = {
    loading: t('codex.chargement'),
    error: t('commun.les_donnees_n_ont_pas_pu'),
    offline: t('commun.hors_ligne_aucune_donnee_gardee_sur'),
    empty: empty || t('commun.rien_a_afficher_pour_l_instant'),
  }[state];
  return <div className="view-state" role={state === 'error' ? 'alert' : 'status'} data-state={state}>
    <p>{text}</p>
    {state === 'empty' && action && <button type="button" className="btn-secondary min-h-[44px]" onClick={onAction}>{action}</button>}
    {(state === 'error' || state === 'offline') && onRetry && <button type="button" className="btn-secondary min-h-[44px]" onClick={onRetry}>{t('scanner.reessayer')}</button>}
  </div>;
}
