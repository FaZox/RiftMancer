import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play, X } from 'lucide-react';
import ModalFrame from '../common/ModalFrame.jsx';
import useTilt from '../common/useTilt.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { displayName } from '../../lib/cardLocale.js';
import { domainName } from '../../lib/deckBoard.js';
import { domainColor, setColor, DOMAIN_COLORS, DEFAULT_SET_COLOR } from '../../lib/setColors.js';
import { largeImageSources, thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { neighbours, tourIndex, tourRooms } from '../../lib/cardTour.js';
import { motionOk } from '../../lib/motion.js';
import { requestOpen } from '../../lib/navRequest.js';
import { t } from '../../lib/i18n.js';
import '../../styles/moments.css';
import '../../styles/card-tour.css';

const SLIDE_MS = 8000;
const IDLE_MS = 3000;
const SWIPE_PX = 48;
const WAYS = [
  { by: 'set', label: () => t('moments.par_extension') },
  { by: 'illustrator', label: () => t('moments.par_illustrateur') },
  { by: 'domain', label: () => t('moments.par_domaine') },
];
const cardOf = (id) => getMatcher().getCardData(id);
const roomName = (by, room) => (by === 'domain' ? domainName(room.key) : room.label || t('moments.illustrateur_inconnu'));
const accentOf = (by, room) => (by === 'set' ? setColor(room.key) : by === 'domain' ? DOMAIN_COLORS[room.key] || DEFAULT_SET_COLOR : domainColor(cardOf(room.cards[room.cards.length - 1].id)));

/** Affiche d'une salle (ou d'une visite), illustrée par sa plus belle carte. */
function Poster({ id, title, note, accent, onClick }) {
  return (
    <button type="button" className="ct-poster" style={{ '--accent': accent }} onClick={onClick}>
      <img src={thumbSrc(id)} onError={(e) => handleImageError(e, id)} alt="" loading="lazy" decoding="async" draggable={false} />
      <span><b>{title}</b>{note && <small>{note}</small>}</span>
    </button>
  );
}

/** La carte en grand : l'ancienne reste affichée tant que la nouvelle n'est pas chargée (jamais d'écran vide). */
function Stage({ id, dir }) {
  const tilt = useTilt(7);
  const [ready, setReady] = useState(id);
  const [loaded, setLoaded] = useState(null);
  // Une nouvelle carte doit se charger de nouveau, même si elle vient d'être vue
  const [asked, setAsked] = useState(id);
  if (asked !== id) { setAsked(id); setLoaded(null); }
  const shown = ready === id ? [id] : [ready, id];
  const onLoad = (k) => { setLoaded(k); if (!motionOk()) setReady(k); };
  return (
    <div {...tilt} className={`ct-frame rf-holo${/battlefield/i.test(cardOf(id)?.type || '') ? ' land' : ''}`} style={{ '--dir': dir }}>
      {shown.map((k) => (
        <img key={k} src={largeImageSources(k)[0]} alt={displayName(cardOf(k))} draggable={false}
          className={k !== id ? (loaded === id ? 'out' : '') : loaded === id ? 'in' : ready === id ? '' : 'wait'}
          onLoad={() => onLoad(k)} onError={(e) => handleImageError(e, k)}
          onAnimationEnd={() => { if (k === id) setReady(k); }} />
      ))}
    </div>
  );
}

function Room({ by, room, onBack, onClose }) {
  const n = room.cards.length;
  const [at, setAt] = useState({ i: 0, dir: 1 });
  const [playing, setPlaying] = useState(() => motionOk() && n > 1);
  const [idle, setIdle] = useState(false);
  const [full, setFull] = useState(false);
  const rootRef = useRef(null);
  const swipe = useRef(null);
  const idleTimer = useRef(0);
  const i = Math.min(at.i, n - 1);
  const { id } = room.cards[i];
  const card = cardOf(id);
  const go = useCallback((delta) => setAt((a) => ({ i: tourIndex(a.i, delta, n), dir: delta < 0 ? -1 : 1 })), [n]);
  const jump = (k) => setAt((a) => ({ i: k, dir: k < a.i ? -1 : 1 }));

  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), IDLE_MS);
  }, []);
  useEffect(() => { wake(); return () => clearTimeout(idleTimer.current); }, [wake]);

  useEffect(() => { rootRef.current?.focus(); }, []);
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => go(1), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [playing, at, go]);
  useEffect(() => {
    const onHide = () => { if (document.hidden) setPlaying(false); };
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener('visibilitychange', onHide);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      document.removeEventListener('fullscreenchange', onFull);
      if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {});
    };
  }, []);
  useEffect(() => {
    for (const k of neighbours(i, n)) new Image().src = largeImageSources(room.cards[k].id)[0];
  }, [i, n, room]);

  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current.closest('[role="dialog"]').requestFullscreen();
    } catch { /* plein écran refusé : la visite continue en fenêtre */ }
  };

  const onKeyDown = (e) => {
    wake();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = {
      ArrowRight: () => go(1), ArrowLeft: () => go(-1), Home: () => jump(0), End: () => jump(n - 1),
      ' ': () => { if (!e.repeat) setPlaying((p) => !p && n > 1); }, f: toggleFull, F: toggleFull,
    }[e.key];
    if (act) { e.preventDefault(); act(); }
  };
  const onPointerUp = (e) => {
    const from = swipe.current; swipe.current = null;
    if (from == null) return;
    const dx = e.clientX - from;
    if (Math.abs(dx) >= SWIPE_PX) go(dx < 0 ? 1 : -1);
  };
  const name = displayName(card);

  return (
    <div ref={rootRef} tabIndex={-1} className={`ct-room${playing && idle ? ' idle' : ''}`} style={{ '--accent': accentOf(by, room) }}
      onKeyDown={onKeyDown} onKeyUp={(e) => { if (e.key === ' ') e.preventDefault(); }} onPointerMove={wake} onPointerDownCapture={wake}>
      <div className="ct-backdrop" aria-hidden="true"><img key={id} src={thumbSrc(id)} onError={(e) => handleImageError(e, id)} alt="" /></div>
      <header className="ct-head ct-chrome">
        <button type="button" className="ct-text-btn" onClick={onBack}><ArrowLeft aria-hidden="true" /> <span>{roomName(by, room)}</span></button>
        <button type="button" className="ct-btn" onClick={() => setPlaying((p) => !p)} disabled={n < 2} aria-label={playing ? t('moments.pause') : t('moments.lecture')}>{playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
        {document.fullscreenEnabled && <button type="button" className="ct-btn ct-full" onClick={toggleFull} aria-label={full ? t('moments.quitter_plein_ecran') : t('moments.plein_ecran')}>{full ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}</button>}
        <button type="button" className="ct-btn" onClick={onClose} aria-label={t('moments.fermer')}><X aria-hidden="true" /></button>
      </header>
      <div className="ct-view" onPointerDown={(e) => { swipe.current = e.clientX; }} onPointerUp={onPointerUp} onPointerCancel={() => { swipe.current = null; }}>
        <Stage id={id} dir={at.dir} />
      </div>
      <button type="button" className="ct-btn ct-arrow prev ct-chrome" onClick={() => go(-1)} disabled={n < 2} aria-label={t('moments.carte_precedente')}><ChevronLeft aria-hidden="true" /></button>
      <button type="button" className="ct-btn ct-arrow next ct-chrome" onClick={() => go(1)} disabled={n < 2} aria-label={t('moments.carte_suivante')}><ChevronRight aria-hidden="true" /></button>
      <footer className="ct-foot ct-chrome">
        <h3>{name}</h3>
        <p>{card.illustrator || t('moments.illustrateur_inconnu')}</p>
        <p className="ct-pos">{i + 1} / {n}</p>
      </footer>
      <p className="sr-only" aria-live="polite">{playing ? '' : name}</p>
    </div>
  );
}

/** « Visite » : la collection montrée comme un musée, une salle puis une carte à la fois. */
export default function CardTour({ copies = [], onClose }) {
  const [by, setBy] = useState(null);
  const [roomKey, setRoomKey] = useState(null);
  const ways = useMemo(() => WAYS.map((w) => ({ ...w, rooms: tourRooms(copies, cardOf, { by: w.by }) })), [copies]);
  const rooms = ways.find((w) => w.by === by)?.rooms || [];
  const room = roomKey === null ? null : rooms.find((r) => r.key === roomKey);
  const hallRef = useRef(null);
  useEffect(() => { if (!room) hallRef.current?.focus(); }, [room, by]);

  // Échap : la salle ramène aux salles, puis la visite se ferme (le plein écran est quitté d'abord par le navigateur)
  const escape = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {});
    else if (room) setRoomKey(null);
    else onClose();
  };
  const empty = !ways[0].rooms.length;
  // Une affiche différente par visite tant que la collection le permet
  const covers = useMemo(() => {
    const used = new Set();
    return ways.map(({ rooms: list }) => {
      const ids = list.flatMap((r) => r.cards.map((c) => c.id).reverse());
      const id = ids.find((k) => !used.has(k)) || ids[0];
      used.add(id);
      return id;
    });
  }, [ways]);
  const openCards = () => { onClose(); requestOpen({ kind: 'cards', query: '', ownership: 'all' }); };

  return (
    <ModalFrame onClose={escape} label={t('moments.visite_titre')} className="mm-layer ct" backdropClassName="mm-backdrop" panelClassName="ct-panel">
      {room ? <Room key={`${by}-${room.key}`} by={by} room={room} onBack={() => setRoomKey(null)} onClose={onClose} /> : (
        <div ref={hallRef} tabIndex={-1} className="ct-hall">
          <header className="ct-head">
            {by && <button type="button" className="ct-btn" onClick={() => setBy(null)} aria-label={t('moments.changer_de_visite')}><ArrowLeft aria-hidden="true" /></button>}
            <h2>{by ? WAYS.find((w) => w.by === by).label() : t('moments.visite_titre')}</h2>
            <button type="button" className="ct-btn" onClick={onClose} aria-label={t('moments.fermer')}><X aria-hidden="true" /></button>
          </header>
          {empty ? (
            <div className="ct-empty">
              <h3>{t('moments.visite_vide')}</h3>
              <p>{t('moments.visite_vide_texte')}</p>
              <button type="button" className="mm-btn" onClick={openCards}>{t('moments.voir_les_cartes')}</button>
            </div>
          ) : !by ? (
            <ul className="ct-ways">
              {ways.map((w, k) => <li key={w.by}><Poster id={covers[k]} title={w.label()} note={t('moments.n_salles', { n: w.rooms.length })} accent={domainColor(cardOf(covers[k]))} onClick={() => setBy(w.by)} /></li>)}
            </ul>
          ) : (
            <ul className="ct-rooms">
              {rooms.map((r) => <li key={r.key}><Poster id={r.cards[r.cards.length - 1].id} title={roomName(by, r)} note={t('moments.n_cartes', { n: r.cards.length })} accent={accentOf(by, r)} onClick={() => setRoomKey(r.key)} /></li>)}
            </ul>
          )}
        </div>
      )}
    </ModalFrame>
  );
}
