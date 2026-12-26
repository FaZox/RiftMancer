import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import ModalFrame from '../common/ModalFrame.jsx';
import useTilt from '../common/useTilt.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { displayName } from '../../lib/cardLocale.js';
import { catalogSets } from '../../lib/catalog.js';
import { domainName } from '../../lib/deckBoard.js';
import { DOMAIN_COLORS, domainColor, setColor } from '../../lib/setColors.js';
import { legendReferences, canonicalLegendId } from '../../lib/legends.js';
import { largeImageSources, thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { usePrices, unitPrice, priceRef, valueHistory, euro } from '../../lib/prices.js';
import { buildRetrospective, retroYear, retroYears } from '../../lib/retrospective.js';
import { posterToPngBlob } from '../../lib/retroPaint.js';
import { saveBlobFile } from '../../lib/saveText.js';
import { t, locale } from '../../lib/i18n.js';
import '../../styles/moments.css';

const TITLES = {
  champion: () => t('moments.titre_champion'), duelist: () => t('moments.titre_duelist'), archivist: () => t('moments.titre_archivist'),
  hunter: () => t('moments.titre_hunter'), explorer: () => t('moments.titre_explorer'), summoner: () => t('moments.titre_summoner'),
};
const cardOf = (id) => getMatcher().getCardData(id);
const nf = (n) => n.toLocaleString(locale());
const pct = (v) => new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0 }).format(v);
const dayText = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long' });
const setNameOf = (code) => catalogSets().find(s => s.set === code)?.setName || code;

function CardArt({ id, className = '' }) {
  const card = cardOf(id);
  return <img src={largeImageSources(id)[0]} onError={(e) => handleImageError(e, id)} alt={card ? displayName(card) : ''} width="300" height="420" decoding="async" draggable={false} className={className} />;
}

function Fan({ ids }) {
  const spots = [0, -1, 1, -2, 2];
  return <div className="rt-fan">{ids.map((id, i) => <span key={id} style={{ '--k': spots[i], '--d': Math.abs(spots[i]) }}><CardArt id={id} /></span>)}</div>;
}

function Months({ values, label }) {
  const max = Math.max(1, ...values);
  const name = (i, style) => new Date(2024, i, 15).toLocaleDateString(locale(), { month: style });
  return (
    <ol className="rt-months" aria-label={label}>
      {values.map((v, i) => (
        <li key={i} aria-label={`${name(i, 'long')} : ${v}`}>
          <b>{v || ''}</b><i style={{ '--h': v / max }} className={v === max ? 'top' : ''} /><small aria-hidden="true">{name(i, 'narrow')}</small>
        </li>
      ))}
    </ol>
  );
}

function ValueLine({ points }) {
  const vs = points.map(p => p.v);
  const min = Math.min(...vs); const span = Math.max(...vs) - min || 1;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * 600).toFixed(1)} ${(150 - ((p.v - min) / span) * 130).toFixed(1)}`).join('');
  return <svg className="rt-line" viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true"><path className="area" d={`${d}L600 160L0 160Z`} /><path className="line" d={d} /></svg>;
}

function Treasure({ id, price }) {
  const tilt = useTilt(9);
  return (
    <div className="rt-split">
      <div {...tilt} className="rf-holo rf-holo-on rt-hero-card"><CardArt id={id} /></div>
      <div><p className="rt-lead">{t('moments.piece_de_l_annee')}</p><h3>{displayName(cardOf(id))}</h3><p className="rt-text">{t('moments.valeur_actuelle', { price: euro(price) })}</p></div>
    </div>
  );
}

function Slide({ kind, r }) {
  const { collection: c, games: g, value: v, year } = r;
  if (kind === 'cover') return <div className="rt-center">{c && <Fan ids={c.showcase} />}<h3 className="rt-big">{t('moments.ton_annee', { year })}</h3></div>;
  if (kind === 'collection') return (
    <div className="rt-center">
      <h3 className="rt-big">{t('moments.cartes_ajoutees', { n: nf(c.added), count: c.added })}</h3>
      {c.discovered > 0 && <p className="rt-lead">{t('moments.nouvelles_cartes', { n: c.discovered })}</p>}
      <Months values={c.months} label={t('moments.ajouts_par_mois')} />
      {c.bestDay && <p className="rt-text">{t('moments.plus_grosse_journee', { n: c.bestDay.count, day: dayText(c.bestDay.day) })}</p>}
    </div>
  );
  if (kind === 'treasure') return <Treasure id={c.treasure.cardId} price={c.treasure.price} />;
  if (kind === 'taste') return (
    <div className="rt-center">
      <img className="rt-domain" src={`${import.meta.env.BASE_URL}sym/${c.domain.id}.svg`} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />
      <h3 className="rt-big">{t('moments.ton_domaine', { name: domainName(c.domain.id) })}</h3>
      <p className="rt-lead">{t('moments.part_du_domaine', { pct: pct(c.domain.share) })}</p>
      {c.set && <p className="rt-text">{t('moments.ton_extension', { name: setNameOf(c.set.code), pct: pct(c.set.share) })}</p>}
    </div>
  );
  if (kind === 'games') return (
    <div className={g.legend ? 'rt-split' : 'rt-center'}>
      {g.legend && <div className="rt-hero-card"><CardArt id={g.legend.id} /></div>}
      <div>
        <h3>{t('moments.matchs_joues', { n: g.n })}</h3>
        <p className="rt-score">{t('moments.bilan', { win: g.win, loss: g.loss, draw: g.draw })}</p>
        {g.legend && <p className="rt-lead">{t('moments.legende_fetiche', { name: displayName(cardOf(g.legend.id)) })}</p>}
        {g.streak > 0 && <p className="rt-text">{t('moments.plus_belle_serie', { n: g.streak })}</p>}
        {g.rival && <p className="rt-text">{t('moments.rival', { name: g.rival.name, n: g.rival.n })}</p>}
      </div>
    </div>
  );
  if (kind === 'value') return (
    <div className="rt-center">
      <p className="rt-lead">{t('moments.valeur_de_la_collection')}</p>
      <h3 className="rt-big">{v.change > 0 ? '+' : ''}{euro(v.change)}</h3>
      <ValueLine points={v.points} />
      <p className="rt-text">{t('moments.de_a', { from: euro(v.from.v), d1: dayText(v.from.d), to: euro(v.to.v), d2: dayText(v.to.d) })}</p>
    </div>
  );
  return null;
}

function Finale({ r, accent }) {
  const [status, setStatus] = useState(null); // null | 'busy' | 'bad' | { name }
  const { collection: c, games: g, year } = r;
  const stats = [
    c && { value: nf(c.added), label: t('moments.cartes') },
    g && { value: nf(g.n), label: t('moments.matchs') },
    g && g.win > 0 && { value: nf(g.win), label: t('moments.victoires') },
  ].filter(Boolean);
  const title = TITLES[r.title]();
  const save = async () => {
    setStatus('busy');
    try {
      const cardIds = c?.showcase || (g?.legend ? [g.legend.id] : []);
      const blob = await posterToPngBlob({ heading: t('moments.ton_annee', { year }), kicker: t('moments.tu_es'), title, accent, stats, cardIds });
      setStatus({ name: await saveBlobFile(`riftmancer-${year}.png`, blob) });
    } catch { setStatus('bad'); }
  };
  return (
    <div className="rt-center rt-finale">
      {c && <Fan ids={c.showcase} />}
      <p className="rt-lead">{t('moments.tu_es')}</p>
      <h3 className="rt-big">{title}</h3>
      <dl className="mm-stats">{stats.map(s => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>
      <button type="button" className="mm-btn" disabled={status === 'busy'} onClick={save}><Download aria-hidden="true" /> {status === 'busy' ? t('moments.enregistrement') : t('moments.enregistrer_l_affiche')}</button>
      <p className="mm-note" role="status">{status === 'bad' ? t('moments.affiche_impossible') : status?.name ? t('moments.affiche_enregistree', { name: status.name }) : ''}</p>
    </div>
  );
}

/** « Rétrospective » : l'année en quelques écrans, au rythme du joueur (clic, flèches), puis une affiche à enregistrer. */
export default function Retrospective({ copies = [], matches = [], onClose }) {
  const { prices, history } = usePrices();
  const years = useMemo(() => retroYears(copies, matches), [copies, matches]);
  const [year, setYear] = useState(() => (years.length && !years.includes(retroYear()) ? years[0] : retroYear()));
  const [i, setI] = useState(0);
  const refs = useMemo(() => legendReferences((getMatcher().cards || []).filter(c => /legend/i.test(c.type || ''))), []);
  const r = useMemo(() => buildRetrospective({
    copies, matches, points: valueHistory(history), year, cardOf,
    priceOf: prices ? (c) => unitPrice(prices, c.cardId, !!c.foil, priceRef(), !!c.promo) : undefined,
    legendOf: (id) => canonicalLegendId(id, cardOf, refs),
  }), [copies, matches, history, prices, year, refs]);
  const n = r.slides.length;
  const kind = r.slides[Math.min(i, n - 1)];
  const { collection: c } = r;
  const accent = (kind === 'treasure' && domainColor(cardOf(c.treasure.cardId))) || (kind === 'games' && r.games.legend && domainColor(cardOf(r.games.legend.id)))
    || (kind === 'collection' && c.set && setColor(c.set.code)) || (c?.domain && DOMAIN_COLORS[c.domain.id]) || '#c8a84e';
  // Fond de l'écran : une carte du joueur, différente à chaque étape
  const backdrop = { treasure: c?.treasure?.cardId, games: r.games?.legend?.id }[kind] || (c ? c.showcase[i % c.showcase.length] : r.games?.legend?.id);
  const go = (d) => setI(x => Math.max(0, Math.min(n - 1, x + d)));
  const onKeyDown = (e) => {
    if (e.target.tagName === 'SELECT') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  };

  return (
    <ModalFrame onClose={onClose} label={t('moments.retrospective', { year })} className="mm-layer rt" backdropClassName="mm-backdrop" panelClassName="rt-panel">
      <div className="rt-stage" style={{ '--accent': accent }} onKeyDown={onKeyDown}>
        {backdrop && <div key={backdrop} className="rt-backdrop" aria-hidden="true"><img src={thumbSrc(backdrop)} onError={(e) => handleImageError(e, backdrop)} alt="" /></div>}
        <header className="rt-head">
          <ol className="rt-dots" aria-label={n ? t('moments.ecran', { n: i + 1, max: n }) : undefined}>{r.slides.map((s, k) => <li key={s} className={k <= i ? 'on' : ''} />)}</ol>
          {years.length > 1 && <select className="rt-year" aria-label={t('moments.annee')} value={year} onChange={(e) => { setYear(Number(e.target.value)); setI(0); }}>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>}
          <button type="button" className="mm-close" onClick={onClose} aria-label={t('moments.fermer')}><X aria-hidden="true" /></button>
        </header>
        <div key={`${year}-${kind}`} className="rt-slide" aria-live="polite">
          {!n ? <div className="rt-center"><h3>{t('moments.annee_vide', { year })}</h3><p className="rt-text">{t('moments.annee_vide_texte')}</p></div>
            : kind === 'finale' ? <Finale r={r} accent={accent} /> : <Slide kind={kind} r={r} />}
        </div>
        {n > 0 && (
          <footer className="rt-nav">
            <button type="button" className="rt-prev" onClick={() => go(-1)} disabled={i === 0}><ChevronLeft aria-hidden="true" /> {t('moments.precedent')}</button>
            {i < n - 1
              ? <button type="button" className="mm-btn" onClick={() => go(1)}>{i === 0 ? t('moments.commencer') : t('moments.suivant')} <ChevronRight aria-hidden="true" /></button>
              : <button type="button" className="rt-prev" onClick={onClose}>{t('moments.fermer')}</button>}
          </footer>
        )}
      </div>
    </ModalFrame>
  );
}
