import React from 'react';

import { gridSlots, gridHoles, cellLabel } from '../../lib/gridScan.js';

import { tx } from '../../lib/i18n.js';

/** Raccourcis de grille (maquette d4 / S4). */
export const GRID_PRESETS = [[3, 3, 'Classeur 3 × 3'], [3, 4, '3 × 4'], [2, 2, '2 × 2'], [2, 4, '2 × 4'], [1, 5, '1 × 5']];
export const GRID_MAX_ROWS = 5;
export const GRID_MAX_COLS = 6;

const clampSize = (rows, cols) => [
  Math.max(1, Math.min(GRID_MAX_ROWS, rows | 0 || 1)),
  Math.max(1, Math.min(GRID_MAX_COLS, cols | 0 || 1)),
];

/**
 * Panneau « Détection des cartes » du mode Grille (maquette scanner.html d4, PC ;
 * feuille du bas S4, téléphone) : choix Auto / Lignes × colonnes, steppers en
 * hexagones, raccourcis, encart « N cartes attendues », progression + mini-grille.
 *
 *   mode / rows / cols + onMode / onSize   — réglage retenu dans les préférences
 *   view                                   — état du watcher ({ state, count, boxes, holes, settled, expected })
 *   mobile                                 — steppers au pouce (rcm) et rangées de raccourcis défilantes
 *   showMode                               — false sur téléphone (le segment Auto | Lignes × col. est dans la barre du haut)
 */
export default function GridSetup({ mode, rows, cols, onMode, onSize, view, mobile = false, showMode = true }) {
  const fixed = mode === 'fixed';
  const [r, c] = clampSize(rows, cols);
  const n = r * c;
  const count = view?.count || 0;
  const boxes = view?.boxes || [];
  // Cases réellement occupées (numéros 1…n) et cases vides de la grille attendue
  const present = new Set(gridSlots(boxes).slots.filter(s => s >= 1 && s <= n));
  const holes = fixed ? (view?.holes?.length ? view.holes : gridHoles(boxes, r, c)) : [];
  const want = fixed ? n : Math.max(count, present.size, 1);
  const found = fixed ? n - holes.length : count;
  const settled = !!view?.settled;

  const step = (key, delta) => {
    const [nr, nc] = key === 'rows' ? clampSize(r + delta, c) : clampSize(r, c + delta);
    onSize(nr, nc);
  };

  const mini = Array.from({ length: n }, (_, i) => {
    const slot = i + 1;
    let cls = '';
    if (fixed) cls = holes.includes(slot) ? (settled || view?.state === 'missing' ? 'miss' : 'wait') : 'ok';
    else cls = present.has(slot) || i < count ? 'ok' : '';
    const label = cls === 'ok' ? '✓' : cls === 'miss' ? '✕' : cls === 'wait' ? '…' : '';
    return <i key={slot} className={cls} title={cellLabel(slot, c)}>{label}</i>;
  });

  return (
    <>
      {showMode && (
        <div>
          <div className="cap">{tx('Détection des cartes')}</div>
          <div className="dmode">
            <button className={mode === 'auto' ? 'on' : ''} onClick={() => onMode('auto')}>
              <b>{tx('Auto')}</b>
              {tx('La caméra repère toutes les cartes qu’elle trouve, quel que soit leur nombre.')}
            </button>
            <button className={fixed ? 'on' : ''} onClick={() => onMode('fixed')}>
              <b>{tx('Lignes × colonnes')}</b>
              {tx('Tu indiques la grille : le scan ne part que quand il a trouvé toutes les cartes.')}
            </button>
          </div>
        </div>
      )}

      {fixed ? (
        <>
          <div>
            <div className="cap">{tx('Grille attendue')}</div>
            {mobile ? (
              <div className="rcm">
                <div>
                  <div className="s">
                    <button onClick={() => step('rows', -1)} aria-label={tx('Une ligne de moins')}>−</button>
                    <b>{r}</b>
                    <button onClick={() => step('rows', 1)} aria-label={tx('Une ligne de plus')}>＋</button>
                  </div>
                  <small>{tx('lignes')}</small>
                </div>
                <span className="x">×</span>
                <div>
                  <div className="s">
                    <button onClick={() => step('cols', -1)} aria-label={tx('Une colonne de moins')}>−</button>
                    <b>{c}</b>
                    <button onClick={() => step('cols', 1)} aria-label={tx('Une colonne de plus')}>＋</button>
                  </div>
                  <small>{tx('colonnes')}</small>
                </div>
              </div>
            ) : (
              <>
                <div className="rc">
                  {tx('Lignes')}
                  <div className="stp3">
                    <button onClick={() => step('rows', -1)} aria-label={tx('Une ligne de moins')}>−</button>
                    <b>{r}</b>
                    <button onClick={() => step('rows', 1)} aria-label={tx('Une ligne de plus')}>＋</button>
                  </div>
                </div>
                <div className="rc" style={{ marginTop: 8 }}>
                  {tx('Colonnes')}
                  <div className="stp3">
                    <button onClick={() => step('cols', -1)} aria-label={tx('Une colonne de moins')}>−</button>
                    <b>{c}</b>
                    <button onClick={() => step('cols', 1)} aria-label={tx('Une colonne de plus')}>＋</button>
                  </div>
                </div>
              </>
            )}
            <div className={mobile ? 'presm' : 'presets'} style={mobile ? undefined : { marginTop: 10 }}>
              {GRID_PRESETS.map(([pr, pc, label]) => (
                <button key={label} className={r === pr && c === pc ? 'on' : ''} onClick={() => onSize(pr, pc)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="expect" style={mobile ? { marginTop: 10 } : undefined}>
            <span className="n">{n}</span>
            <p><b>{tx('{n} cartes attendues', { n })}</b> ({r} × {c}). {tx('Si une seule manque ou n’est pas reconnue, la photo n’est pas prise : remets la carte ou corrige la grille.')}</p>
          </div>
        </>
      ) : (
        <div className="expect" style={mobile ? { marginTop: 0 } : undefined}>
          <span className="n">{want}</span>
          <p><b>{tx('{n} cartes repérées', { n: want })}</b> {tx('sur la page. Les pochettes vides sont ignorées ; la photo est prise dès que toutes les cartes visibles sont reconnues.')}</p>
        </div>
      )}

      <div>
        <div className="cap">{tx('Progression')} <small>{found} / {want}</small></div>
        <div className={mobile ? 'progm' : 'prog'}><i style={{ width: `${want ? (found / want) * 100 : 0}%` }} /></div>
        <div className="mini9" style={{ gridTemplateColumns: `repeat(${c},1fr)`, marginTop: 10, maxWidth: c * 44 }}>{mini}</div>
      </div>
    </>
  );
}
