import React, { useCallback, useEffect, useRef, useState } from 'react';
import { displayName } from '../../lib/cardLocale.js';
import { largeImageSources, thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { setImage } from '../../lib/setImages.js';
import { motionOk } from '../../lib/motion.js';
import { t } from '../../lib/i18n.js';
import { pullSummary, revealOrder, tierRank } from '../../lib/boosters.js';
import { TIER_LABEL, pullLabel } from './boosterText.js';

const TEAR_MS = 620;
const isBig = (tier) => tierRank(tier) >= tierRank('epic');

function Face({ card, large = false }) {
  return <img src={large ? largeImageSources(card.id)[0] : thumbSrc(card.id)} onError={(e) => handleImageError(e, card.id)} alt="" draggable={false} decoding="async" />;
}

/** Une des quatre cartes à retourner. */
function FlipCard({ pull, card, up, next, onFlip }) {
  const name = displayName(card);
  return (
    <li className={`bo-flip tier-${pull.tier}${up ? ' up' : ''}${next ? ' next' : ''}`}>
      <button type="button" tabIndex={-1} disabled={up} onClick={onFlip} aria-label={up ? `${name}, ${pullLabel(pull)}` : t('boosters.carte_cachee')}>
        <span className="bo-turn">
          <span className="bo-back" aria-hidden="true" />
          <span className={`bo-front${pull.foil ? ' foil' : ''}`}>{up && <Face card={card} large />}</span>
        </span>
      </button>
      <p aria-hidden={!up}>{up && <><b>{name}</b><span>{pullLabel(pull)}</span></>}</p>
    </li>
  );
}

function Pack({ set, tearing, onTear }) {
  const src = setImage(set);
  const art = src ? <img src={src} alt="" draggable={false} /> : <span className="bo-plain">{set}</span>;
  return (
    <button type="button" tabIndex={-1} className={`bo-pack${tearing ? ' tearing' : ''}`} onClick={onTear} aria-label={t('boosters.ouvrir_le_booster')}>
      <span className="bo-pack-low">{art}</span>
      <span className="bo-pack-top" aria-hidden="true">{art}</span>
      <i className="bo-flash" aria-hidden="true" />
    </button>
  );
}

/** Bilan : les plus belles cartes, et la chance face à la moyenne. */
function Recap({ run, pools, getCard, code, onAgain, onBuild }) {
  const [copied, setCopied] = useState(null);
  const best = run.packs.flat().filter(c => c.tier !== 'token').sort((a, b) => tierRank(b.tier) - tierRank(a.tier)).slice(0, 5);
  const luck = pullSummary(run.packs, run.set, pools);
  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopied('ok'); } catch { setCopied('bad'); } };
  const mainRef = useRef(null);
  useEffect(() => { mainRef.current?.focus(); }, []);
  return (
    <div className="bo-recap">
      <h3>{t('boosters.tes_plus_belles_cartes')}</h3>
      <ul className="bo-best">{best.map((p, i) => (
        <li key={i} className={`tier-${p.tier}`}><Face card={getCard(p.id)} large /><b>{displayName(getCard(p.id))}</b><span>{pullLabel(p)}</span></li>
      ))}</ul>
      {run.packs.length > 1 && luck.length > 0 && (
        <dl className="bo-luck">{luck.map(r => (
          <div key={r.tier} className={`tier-${r.tier}`}><dt>{TIER_LABEL[r.tier]()}</dt><dd>{r.got}</dd>
            <dd className="avg">{t('boosters.en_moyenne', { x: r.expected.toLocaleString(t('boosters.locale'), { maximumFractionDigits: 1 }) })}</dd></div>
        ))}</dl>
      )}
      <div className="bo-row center">
        {onBuild ? <button ref={mainRef} type="button" className="mm-btn" onClick={onBuild}>{t('boosters.construire_mon_deck')}</button>
          : <button ref={mainRef} type="button" className="mm-btn" onClick={onAgain}>{t('boosters.ouvrir_un_autre')}</button>}
        {onBuild && <button type="button" className="bo-ghost" onClick={copy}>{copied === 'ok' ? t('boosters.code_copie') : t('boosters.copier_le_code', { code })}</button>}
      </div>
      {onBuild && <p className="bo-fine" role="status">{copied === 'bad' ? t('moments.copie_impossible') : t('boosters.code_explique')}</p>}
    </div>
  );
}

/** Ouverture : déchirer, voir les dix premières cartes, retourner les quatre dernières. Un seul bouton suffit (Espace ou Entrée). */
export default function PackOpening({ run, pools, getCard, code, onOpened, onAgain, onBuild }) {
  const total = run.packs.length;
  const [index, setIndex] = useState(run.opened);
  const [phase, setPhase] = useState('sealed'); // sealed | tearing | cards
  const [up, setUp] = useState(/** @type {number[]} */ ([]));
  const mainRef = useRef(null);
  const timer = useRef(null);
  const pack = run.packs[index];
  const { plain, special } = pack ? revealOrder(pack) : { plain: [], special: [] };
  const next = special.findIndex((_, i) => !up.includes(i));
  const done = phase === 'cards' && next < 0;
  const last = up.at(-1);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { mainRef.current?.focus(); }, [index]);
  useEffect(() => { // images prêtes avant de déchirer
    if (pack) for (const c of revealOrder(pack).special) { const img = new Image(); img.src = largeImageSources(c.id)[0]; }
  }, [pack]);

  const tear = () => {
    if (phase !== 'sealed') return;
    if (!motionOk()) { setPhase('cards'); return; }
    setPhase('tearing');
    timer.current = setTimeout(() => setPhase('cards'), TEAR_MS);
  };
  const flip = (i) => setUp(u => (u.includes(i) ? u : [...u, i]));
  const flipAll = useCallback(() => { if (phase === 'cards') setUp(special.map((_, i) => i)); }, [phase, special]);
  const goNext = () => { onOpened(index + 1); setUp([]); setPhase('sealed'); setIndex(index + 1); };
  const act = () => { if (phase === 'sealed') tear(); else if (phase === 'cards') { if (done) goNext(); else flip(next); } };
  if (!pack) return <Recap {...{ run, pools, getCard, code, onAgain, onBuild }} />;

  const label = phase !== 'cards' ? t('boosters.ouvrir_le_booster') : !done ? t('boosters.retourner')
    : index + 1 < total ? t('boosters.booster_suivant') : t('boosters.voir_mon_tirage');
  return (
    <div className="bo-open" onKeyDown={(e) => { if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) flipAll(); }}>
      <ol className="bo-count" aria-label={t('boosters.booster_sur', { n: index + 1, max: total })}>
        {total > 1 && run.packs.map((_, i) => <li key={i} className={i < index || (i === index && done) ? 'done' : i === index ? 'now' : ''} />)}
      </ol>
      <div className="bo-stage">
        {phase !== 'cards' ? <Pack set={run.set} tearing={phase === 'tearing'} onTear={tear} /> : (
          <>
            {last !== undefined && isBig(special[last].tier) && <i key={`${index}-${last}`} className={`bo-burst tier-${special[last].tier}`} aria-hidden="true" />}
            <ul className="bo-special">{special.map((p, i) => (
              <FlipCard key={`${index}-${i}`} pull={p} card={getCard(p.id)} up={up.includes(i)} next={i === next} onFlip={() => flip(i)} />
            ))}</ul>
            <ul className="bo-plainrow">{plain.map((p, i) => (
              <li key={`${index}-${p.id}`} style={{ '--i': i }} title={displayName(getCard(p.id))}><Face card={getCard(p.id)} /><span className="sr-only">{displayName(getCard(p.id))}</span></li>
            ))}</ul>
          </>
        )}
      </div>
      <p className="sr-only" role="status">{last !== undefined ? `${displayName(getCard(special[last].id))}, ${pullLabel(special[last])}` : ''}</p>
      <div className="bo-row center bo-act">
        <button ref={mainRef} type="button" className="mm-btn" onClick={act} aria-disabled={phase === 'tearing'}>{label}</button>
        {phase === 'cards' && !done && <button type="button" className="bo-ghost" onClick={() => { flipAll(); mainRef.current?.focus(); }}>{t('boosters.tout_retourner')} <kbd>R</kbd></button>}
      </div>
    </div>
  );
}
