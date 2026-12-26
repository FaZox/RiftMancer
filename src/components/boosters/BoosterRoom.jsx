import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import ModalFrame from '../common/ModalFrame.jsx';
import { allCards, catalogSets } from '../../lib/catalog.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { setImage } from '../../lib/setImages.js';
import { motionOk } from '../../lib/motion.js';
import { t } from '../../lib/i18n.js';
import { BOOSTER_SETS, boosterPools, drawCode, newSeed, oddsRows, openBoosters, openableSets, parseDrawCode } from '../../lib/boosters.js';
import { LIMITED, emptyDeck, mainCount, poolOf, readRun, writeRun } from '../../lib/limitedDeck.js';
import PackOpening from './PackOpening.jsx';
import LimitedBuilder from './LimitedBuilder.jsx';
import HandTable from './HandTable.jsx';
import { TIER_LABEL, percent } from './boosterText.js';
import '../../styles/moments.css';
import '../../styles/boosters.css';

const getCard = (id) => (id ? getMatcher().getCardData(id) : null);

/** Tableau des chances : chiffre, provenance, et ce que l'application estime. */
function Odds({ set, pools }) {
  const spec = BOOSTER_SETS[set];
  return (
    <section className="bo-odds" aria-labelledby="bo-odds-title">
      <h3 id="bo-odds-title">{t('boosters.dans_un_booster')}</h3>
      <p>{t('boosters.composition')}{!spec.slotsOfficial && ` ${t('boosters.composition_joueurs')}`}</p>
      <table>
        <thead><tr><th scope="col">{t('boosters.carte')}</th><th scope="col">{t('boosters.chance')}</th><th scope="col">{t('boosters.source')}</th></tr></thead>
        <tbody>{oddsRows(set, pools).map(r => (
          <tr key={r.tier} className={`tier-${r.tier}`}>
            <th scope="row"><i aria-hidden="true" />{TIER_LABEL[r.tier]()}</th>
            <td>{t('boosters.un_sur', { n: r.oneIn })} <small>{percent(r.perPack)}</small></td>
            <td>{r.official ? t('boosters.officiel') : t('boosters.estime')}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="bo-fine">{t('boosters.note_estimation')}</p>
      <p className="bo-fine">
        <a href={spec.source} target="_blank" rel="noreferrer">{spec.slotsOfficial ? t('boosters.page_officielle') : t('boosters.releves')}</a>
        {spec.ratesSource && <> · <a href={spec.ratesSource} target="_blank" rel="noreferrer">{t('boosters.releves')}</a></>}
      </p>
    </section>
  );
}

function CodeField({ onCode }) {
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const submit = (e) => { e.preventDefault(); const code = parseDrawCode(text); if (code) onCode(code); else setBad(true); };
  return (
    <form className="bo-code" onSubmit={submit}>
      <label htmlFor="bo-code">{t('boosters.code_d_un_ami')}</label>
      <div>
        <input id="bo-code" type="text" value={text} autoComplete="off" spellCheck={false} placeholder="RAD-3K9XQ2" aria-invalid={bad}
          aria-describedby={bad ? 'bo-code-bad' : undefined} onChange={(e) => { setText(e.target.value); setBad(false); }} />
        <button type="submit" className="bo-ghost" disabled={!text.trim()}>{t('boosters.ouvrir_ce_code')}</button>
      </div>
      {bad && <p id="bo-code-bad" role="alert">{t('boosters.code_invalide')}</p>}
    </form>
  );
}

function Lobby({ sets, names, pools, set, setSet, run, onStart, onResume }) {
  const chosen = useRef(null);
  useEffect(() => { chosen.current?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [set]);
  return (
    <div className="bo-lobby">
      <div className="bo-shelf" role="radiogroup" aria-label={t('boosters.choisis_l_extension')}>
        {sets.map((s) => (
          <label key={s} ref={s === set ? chosen : undefined} className={`bo-stand${s === set ? ' on' : ''}`}>
            <input type="radio" name="bo-set" className="sr-only" value={s} checked={s === set} onChange={() => setSet(s)} />
            {setImage(s) ? <img src={setImage(s)} alt="" draggable={false} /> : <span className="bo-plain">{s}</span>}
            <b>{names[s] || s}</b>
          </label>
        ))}
      </div>
      <div className="bo-desk">
        <section className="bo-pitch">
          <h3>{t('boosters.tournoi_scelle')}</h3>
          <p>{t('boosters.pitch', { packs: LIMITED.packs, min: LIMITED.mainMin })}</p>
          <div className="bo-row">
            <button type="button" className="mm-btn" onClick={() => onStart({ set, seed: newSeed() }, LIMITED.packs)}>{t('boosters.ouvrir_n', { n: LIMITED.packs })}</button>
            <button type="button" className="bo-ghost" onClick={() => onStart({ set, seed: newSeed() }, 1)}>{t('boosters.ouvrir_n', { n: 1 })}</button>
          </div>
          {run && (
            <div className="bo-resume">
              <p>{t('boosters.tirage_en_cours', { set: names[run.set] || run.set })} {run.opened < LIMITED.packs
                ? t('boosters.boosters_ouverts', { n: run.opened, max: LIMITED.packs }) : t('boosters.cartes_dans_le_deck', { n: mainCount(run.deck) })}</p>
              <button type="button" className="bo-ghost" onClick={onResume}>{t('boosters.reprendre')}</button>
              <p className="bo-fine">{t('boosters.nouveau_remplace')}</p>
            </div>
          )}
          <CodeField onCode={(code) => { setSet(code.set); onStart(code, LIMITED.packs); }} />
          <p className="bo-fine">{t('boosters.rien_dans_la_collection')}</p>
        </section>
        <Odds set={set} pools={pools} />
      </div>
    </div>
  );
}

/** « Boosters » : ouverture virtuelle, puis deck scellé et mains d'essai. Plein écran, chargé à l'usage. */
export default function BoosterRoom({ onClose }) {
  const cards = allCards();
  const sets = useMemo(() => openableSets(cards), [cards]);
  const names = useMemo(() => Object.fromEntries(catalogSets().map(s => [s.set, s.setName])), []);
  const [set, setSet] = useState(sets[0]);
  const [run, setRun] = useState(() => readRun(getCard));
  const [single, setSingle] = useState(null);
  const [step, setStep] = useState('lobby'); // lobby | open | deck | hand
  const bodyRef = useRef(null);
  const pools = useMemo(() => (set ? boosterPools(cards, set) : null), [cards, set]);
  const current = single || run;
  const pool = useMemo(() => (run ? poolOf(run.packs, getCard) : new Map()), [run]);
  useEffect(() => { // l'écran change : garder le focus dans la fenêtre, sinon Échap et le clavier ne répondent plus
    const body = bodyRef.current;
    body?.scrollTo?.(0, 0);
    if (body && !body.closest('[role="dialog"]')?.contains(document.activeElement)) body.focus({ preventScroll: true });
  }, [step]);

  const save = useCallback((patch) => setRun((r) => { const next = { ...r, ...patch }; writeRun(next); return next; }), []);
  const start = (code, count) => {
    const next = { ...code, packs: openBoosters(cards, code.set, code.seed, count), opened: 0, deck: emptyDeck() };
    if (count === 1) setSingle(next);
    else { setSingle(null); writeRun(next); setRun(next); }
    setSet(code.set); setStep('open');
  };
  const resume = () => { setSingle(null); setSet(run.set); setStep(run.opened < LIMITED.packs ? 'open' : 'deck'); };
  const opened = useCallback((n) => { if (single) setSingle(s => ({ ...s, opened: n })); else save({ opened: n }); }, [single, save]);

  const ready = !single && run && run.opened >= LIMITED.packs && step !== 'lobby';
  const tabs = [['open', t('boosters.etape_boosters')], ['deck', t('boosters.etape_deck')], ['hand', t('boosters.etape_main')]];
  return (
    <ModalFrame onClose={onClose} label={t('boosters.titre')} className={`mm-layer bo${motionOk() ? '' : ' calm'}`} backdropClassName="mm-backdrop" panelClassName="bo-panel">
      <header className="bo-head">
        <h2>{step === 'lobby' ? t('boosters.titre') : (names[current.set] || current.set)}</h2>
        {step !== 'lobby' && !single && (
          <nav aria-label={t('boosters.etapes')}><ol>{tabs.map(([id, label]) => (
            <li key={id}><button type="button" aria-current={step === id ? 'step' : undefined} disabled={id !== 'open' && !ready} onClick={() => setStep(id)}>{label}</button></li>
          ))}</ol></nav>
        )}
        <div className="bo-head-end">
          {step !== 'lobby' && <button type="button" className="bo-ghost" onClick={() => { setSingle(null); setStep('lobby'); }}>{t('boosters.changer')}</button>}
          <button type="button" className="mm-close" onClick={onClose} aria-label={t('moments.fermer')}><X aria-hidden="true" /></button>
        </div>
      </header>
      <div className="bo-body" tabIndex={-1} ref={bodyRef}>
        {!sets.length ? <p className="mm-note">{t('boosters.catalogue_absent')}</p>
          : step === 'lobby' ? <Lobby {...{ sets, names, pools, set, setSet, run }} onStart={start} onResume={resume} />
            : step === 'open' ? (
              <PackOpening key={`${current.set}-${current.seed}`} run={current} pools={pools} getCard={getCard} code={drawCode(current.set, current.seed)}
                onOpened={opened} onAgain={() => start({ set: current.set, seed: newSeed() }, 1)} onBuild={single ? null : () => setStep('deck')} />
            )
              : step === 'deck' ? <LimitedBuilder deck={run.deck} pool={pool} getCard={getCard} onChange={(deck) => save({ deck })} onHand={() => setStep('hand')} />
                : <HandTable deck={run.deck} getCard={getCard} onDeck={() => setStep('deck')} />}
      </div>
    </ModalFrame>
  );
}
