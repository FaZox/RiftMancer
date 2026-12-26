import React from 'react';

import { BINDER_SIZES, binderModel, boxArt, boxColor } from '../../lib/boxes.js';

/** Dark ink on the gold model, gold on leather, silver on the others. */
const inkOf = (box, kind) => {
  const color = boxColor(box);
  if (color === 'gold') return 'dark';
  return kind === 'binder' && binderModel(box) === 'leather' ? 'gold' : 'silver';
};

/** Font size (shelf units) so the name fits in `room`: long names are drawn smaller (never under a readable size: the cover wraps). */
const fit = (name, room, max) => Math.min(max, (room / Math.max(1, String(name || '').length)) * 1.45);

/** The cover alone: the picture of the model, or the photo of the real binder, with its name. */
export function BinderCover({ box, kind = 'binder', className = '', style, named = true }) {
  const [, h, w] = BINDER_SIZES[kind === 'binder' ? binderModel(box) : 'box'];
  return (
    <span className={`bk-cover ${inkOf(box, kind)} ${kind === 'binder' ? binderModel(box) : 'crate'} ${className}`} style={{ aspectRatio: `${w} / ${h}`, ...style }}>
      <img src={boxArt(box, kind).cover} alt="" draggable={false} />
      {box?.photo && <img src={box.photo} alt="" draggable={false} className="bk-photo" />}
      {named && box?.name && <b style={{ '--fs': Math.max(kind === 'binder' ? 0.17 : 0.15, fit(box.name, w * 0.8, kind === 'binder' ? 0.24 : 0.2)) / w }}>{box.name}</b>}
    </span>
  );
}

/**
 * A box or a binder standing on the shelf, drawn at its real size (`--u` : one unit).
 * A binder shows its spine; `out` : pulled from the row, turned to show its cover.
 */
export default function BinderObject({ box, kind, out = false, dim = false, label, onClick, onDropCards = null }) {
  const [over, setOver] = React.useState(false);
  const binder = kind === 'binder';
  const [t, h, w] = BINDER_SIZES[binder ? binderModel(box) : 'box'];
  const drop = onDropCards ? {
    onDragOver: (e) => { if (e.dataTransfer.types.includes('application/x-rm-card')) { e.preventDefault(); setOver(true); } },
    onDragLeave: () => setOver(false),
    onDrop: (e) => { e.preventDefault(); setOver(false); onDropCards(e.dataTransfer.getData('application/x-rm-card')); },
  } : {};
  return (
    <button type="button" className={`bk ${binder ? 'binder' : 'crate'} ${out ? 'out' : ''} ${dim ? 'dim' : ''} ${over ? 'over' : ''}`}
      style={{ '--t': t, '--h': h, '--w': w }} aria-label={label} aria-pressed={out} title={box.name} onClick={onClick} {...drop}>
      {binder ? (
        <span className="bk-3d">
          <span className={`bk-spine ${inkOf(box, kind)} ${binderModel(box)}`}>
            <img src={boxArt(box, kind).spine} alt="" draggable={false} />
            <b style={{ '--fs': fit(box.name, h * (binderModel(box) === 'rings' ? 0.5 : 0.62), 0.24) }}>{box.name}</b>
          </span>
          <BinderCover box={box} kind={kind} className="bk-face" />
        </span>
      ) : <BinderCover box={box} kind={kind} />}
    </button>
  );
}
