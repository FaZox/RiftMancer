import React from 'react';

import { BinderCover } from '../organize/BinderObject.jsx';
import { boxKind } from '../../lib/boxes.js';
import { GRID_MAX_COLS, GRID_MAX_ROWS } from '../../lib/gridScan.js';
import { t } from '../../lib/i18n.js';
import '../../styles/scanner-page.css';

/** Pages courantes : [lignes, colonnes]. */
const PRESETS = [[2, 2], [3, 3], [3, 4]];
const clamp = (v, max) => Math.max(1, Math.min(max, v));

export function Stepper({ label, value, onChange, less, more, min = 1, max = Infinity }) {
  return (
    <div className="pg-step">
      <span>{label}</span>
      <button type="button" aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <b>{value}</b>
      <button type="button" aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

/** Le numéro de page du classeur, corrigeable, avec l'alerte « déjà n cartes à cette page ». */
export function PageNumber({ binder }) {
  return (
    <div className="pg-num">
      <Stepper label={t('scanner.page_du_classeur')} value={binder.page} onChange={binder.setPage} less={t('scanner.numero_de_page_precedent')} more={t('scanner.numero_de_page_suivant')} />
      <small className={binder.already ? 'warn' : ''}>{binder.already ? t('scanner.deja_cartes_ici', { n: binder.already }) : t('scanner.a_la_suite')}</small>
    </div>
  );
}

/**
 * Régler le scan d'une page en trois questions : quel classeur, combien de lignes et de
 * colonnes, garder la place des cartes ou non.
 *   grid : réglage de useGridScan ; boxId + onBox(id|null) ; keep + onKeep(bool).
 */
export default function PageSetup({ grid, boxes, copies, boxId, onBox, keep, onKeep }) {
  const fixed = grid.mode === 'fixed';
  const size = (rows, cols) => { grid.setMode('fixed'); grid.setSize(clamp(rows, GRID_MAX_ROWS), clamp(cols, GRID_MAX_COLS)); };
  return (
    <div className="pg-setup">
      <section>
        <h3><i>1</i>{t('scanner.dans_quel_classeur')}</h3>
        <div className="pg-boxes">
          {boxes.map(b => {
            const kind = boxKind(b, copies.filter(c => c.boxId === b.id));
            return (
              <button key={b.id} type="button" className={boxId === b.id ? 'on' : ''} aria-pressed={boxId === b.id} onClick={() => onBox(b.id)}>
                <BinderCover box={b} kind={kind} named={false} /><b>{b.name}</b>
              </button>
            );
          })}
          <button type="button" className={boxId ? '' : 'on'} aria-pressed={!boxId} onClick={() => onBox(null)}><span className="pg-none" aria-hidden="true">–</span><b>{t('scanner.aucun_classeur')}</b></button>
        </div>
      </section>
      <section>
        <h3><i>2</i>{t('scanner.comment_est_la_page')}</h3>
        <div className="pg-size">
          <Stepper label={t('scanner.lignes_2')} value={grid.rows} max={GRID_MAX_ROWS} onChange={v => size(v, grid.cols)} less={t('scanner.une_ligne_de_moins')} more={t('scanner.une_ligne_de_plus')} />
          <Stepper label={t('scanner.colonnes_2')} value={grid.cols} max={GRID_MAX_COLS} onChange={v => size(grid.rows, v)} less={t('scanner.une_colonne_de_moins')} more={t('scanner.une_colonne_de_plus')} />
          <span className={`pg-mini ${fixed ? '' : 'off'}`} style={{ '--c': grid.cols }} aria-hidden="true">{Array.from({ length: grid.rows * grid.cols }, (_, i) => <i key={i} />)}</span>
        </div>
        <div className="pg-pills">
          {PRESETS.map(([r, c]) => <button key={`${r}${c}`} type="button" className={fixed && grid.rows === r && grid.cols === c ? 'on' : ''} aria-pressed={fixed && grid.rows === r && grid.cols === c} onClick={() => size(r, c)}>{r} × {c}</button>)}
          <button type="button" className={fixed ? '' : 'on'} aria-pressed={!fixed} title={t('scanner.la_camera_repere_toutes_les_cartes')} onClick={() => grid.setMode('auto')}>{t('scanner.je_ne_sais_pas')}</button>
        </div>
      </section>
      {boxId && (
        <section>
          <h3><i>3</i>{t('scanner.garder_la_place')}</h3>
          <div className="pg-keep">
            <button type="button" className={keep ? 'on' : ''} aria-pressed={keep} onClick={() => onKeep(true)}><b>{t('scanner.oui_comme_dans_mon_classeur')}</b><small>{t('scanner.page_et_case_de_chaque_carte')}</small></button>
            <button type="button" className={keep ? '' : 'on'} aria-pressed={!keep} onClick={() => onKeep(false)}><b>{t('scanner.non_juste_dedans')}</b><small>{t('scanner.les_cartes_vont_dans_la_mosaique')}</small></button>
          </div>
        </section>
      )}
    </div>
  );
}
