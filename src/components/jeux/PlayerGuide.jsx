import React from 'react';
import { t } from '../../lib/i18n.js';

export default function PlayerGuide({ onNavigate }) {
  return <details className="qg-guide">
    <summary>{t('codex.decouvrir_riftbound_en_trois_etapes')}</summary>
    <ol className="list-decimal pl-5 space-y-3">
      <li>{t('codex.choisis_une_legende_ses_domaines')}</li>
      <li>{t('codex.en_construit_prepare_40_cartes_dont')}</li>
      <li>{t('codex.a_ton_tour_redresse_tes_cartes')}</li>
    </ol>
    <p>{t('codex.en_duel_standard_vise_8_points')}</p>
    <p>{t('codex.mulligan_echange_de_depart_reserve')}</p>
    <div className="a-cta">
      <button type="button" className="a-btn ghost" onClick={() => onNavigate?.('legendes')}>{t('codex.explorer_les_legendes')}</button>
      <button type="button" className="a-btn ghost" onClick={() => onNavigate?.('codex')}>{t('codex.regles_du_jeu')}</button>
    </div>
  </details>;
}
