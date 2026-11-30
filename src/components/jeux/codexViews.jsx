import React, { useMemo, useState } from 'react';

import { getMatcher } from '../../lib/cardMatcher.js';
import { allCards } from '../../lib/catalog.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { extractKeywords, searchKeywords, searchRulings, rulingsForPair, foldText } from '../../lib/codex.js';
import { rulingsEntryFr, loadRulingsFr } from '../../lib/rulingsFr.js';
import { useMonde } from '../../lib/worldSources.js';
import { tx, locale } from '../../lib/i18n.js';
import { thumbOf, Chip, Grow, H, Head, Tabs } from './bits.jsx';
import { MondeRefresh } from './mondeViews.jsx';

/**
 * Vues Codex (PLAN-jeux-pages.md § 3, maquette arene-pages.html#codex /
 * arene-mobile.html « Codex ») : 100 % local — mots-clés des vraies cartes
 * (texte de rappel + cartes concernées) et rulings de la FAQ, avec
 * l'arbitrage express (deux cartes → les rulings qui les concernent).
 */

export function useCodex() {
  const kws = useMemo(() => extractKeywords(allCards()), []);
  const m = getMatcher();
  const rulings = m.rulings || null;
  const count = useMemo(() => rulings?.cards?.reduce((n, c) => n + (c.rulings?.length || 0), 0) || 0, [rulings]);
  const [frLoaded, setFrLoaded] = useState(false);
  useMemo(() => { loadRulingsFr().then(() => setFrLoaded(true)).catch(() => {}); }, []);
  return { kws, rulings, count, version: rulings?.updatedAt || null, catalog: m.cards || [], frLoaded };
}

const nameOf = (c) => (c ? getLocalizedName(c, displayLanguage()) : '—');

/** Petite recherche de carte par nom (slot B de l'arbitrage). */
export function CardPicker({ catalog, onPick, onClose }) {
  const [q, setQ] = useState('');
  const results = useMemo(() => {
    const f = foldText(q);
    if (!f) return [];
    return (catalog || [])
      .map(c => getMatcher().getCardData(c.id) || c)
      .filter(Boolean)
      .filter(c => foldText(c.nameEn || c.name).includes(f) || foldText(c.name).includes(f))
      .slice(0, 8);
  }, [q, catalog]);
  return (
    <div className="a-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <input className="input-field" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Nom de la carte…')} />
      {results.map(c => (
        <button key={c.id} type="button" style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'none', border: 0, color: 'inherit', cursor: 'pointer', textAlign: 'left', font: 'inherit', padding: 4 }}
          onClick={() => { onPick(c); onClose?.(); }}>
          <img src={thumbOf(c.id)} alt="" style={{ width: 30, borderRadius: 3 }} />
          <span>{nameOf(c)}</span>
        </button>
      ))}
      <button type="button" className="a-btn ghost" style={{ padding: '7px 12px', fontSize: 12 }} onClick={onClose}>{tx('Fermer')}</button>
    </div>
  );
}

/**
 * Corps de la page Codex (PC : grille 2 colonnes via .jp-codex ; téléphone :
 * colonne via .jp.cols). `onOpenCard` ouvre la fiche carte (Reliquaire PC).
 */
/** Onglet « Règles officielles » : les documents du Rules Hub de Riot, lus depuis le PC (couche « monde »). */
export function RulesDocs() {
  const monde = useMonde();
  const docs = monde?.rules || [];
  if (!docs.length) {
    return (
      <div className="a-empty" style={{ gridColumn: '1 / -1' }}>
        <span className="a-tag"><span className="a-unskew">{tx('RÈGLES')}</span></span>
        <h2>{tx('Documents officiels')}</h2>
        <p>{tx('Le « Rules Hub » de Riot (Core Rules, Tournament Rules, légalité) est lu depuis l’app PC, mis en cache, puis partagé au téléphone à la synchro.')}</p>
        <p><MondeRefresh /></p>
      </div>
    );
  }
  return (
    <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', minHeight: 0 }}>
      {docs.map((s, i) => (
        <div className="a-card" key={i} data-help={i === 0 ? 'jeux.codex.regles' : undefined}>
          <H>{s.title}
            {s.updatedAt && <span>· {tx('mis à jour le {d}', { d: new Date(`${s.updatedAt}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }) })}</span>}
          </H>
          {s.links.length === 0 && <p className="a-where">{tx('Aucun document téléchargeable lié dans cette section.')}</p>}
          {s.links.map((l, j) => (
            <div key={j} style={{ marginTop: 6 }}>
              <a href={l.url} target="_blank" rel="noreferrer" style={{ color: '#16e0ff', fontSize: 13 }}>{l.label} ↗</a>
            </div>
          ))}
        </div>
      ))}
      <p className="jp-src">playriftbound.com · {tx('les liens s’ouvrent dans le navigateur')}</p>
    </div>
  );
}

export function CodexBody({ compact = false, onOpenCard }) {
  const { kws, rulings, count, version, catalog } = useCodex();
  const [tab, setTab] = useState('codex');
  const [q, setQ] = useState('');
  const [kw, setKw] = useState(0);
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [pickB, setPickB] = useState(false);

  const kwsShown = useMemo(() => {
    const list = q.trim() ? searchKeywords(kws, q) : kws;
    return list.slice(0, compact ? 12 : 16);
  }, [kws, q, compact]);
  const k = kwsShown[Math.min(kw, kwsShown.length - 1)] || kwsShown[0] || null;
  const foundRulings = useMemo(() => (q.trim() && kwsShown.length === 0 ? searchRulings(rulings, q) : []), [q, kwsShown, rulings]);

  const duelEntries = useMemo(() => {
    if (!a || !b || !rulings) return [];
    return rulingsForPair(a, b, rulings, catalog).map(e => ({ entry: e, fr: rulingsEntryFr(e, catalog) }));
  }, [a, b, rulings, catalog]);

  const pick = (c) => { setA(c); onOpenCard?.(c.id); };

  return (
    <>
      <Head>
        <Tabs tabs={[['codex', tx('Mots-clés & rulings')], ['regles', tx('Règles officielles')]]} value={tab} onChange={setTab} ariaLabel={tx('Volet du Codex')} />
        {tab === 'codex' && (
          <>
            <div className="srch">⌕
              <input value={q} onChange={(e) => { setQ(e.target.value); setKw(0); }} placeholder={tx('Mot-clé, carte ou question de règle…')} aria-label={tx('Rechercher dans le Codex')} />
            </div>
            <Grow />
            <Chip c>{tx('Règles v{version}', { version: version || '1.0' })}</Chip>
            <Chip>{tx('{n} rulings', { n: count })}</Chip>
          </>
        )}
        {tab === 'regles' && (<><Grow /><MondeRefresh /></>)}
      </Head>

      {tab === 'regles' ? <RulesDocs /> : (
      <>
      <div className="kws">
        {kwsShown.map((x, i) => (
          <button type="button" key={x.k} className={`kw${k === x ? ' on' : ''}`} onClick={() => { setKw(i); setA(null); }}>
            <b>{x.k}</b>
            <small>{tx('{n} cartes', { n: x.n })}</small>
          </button>
        ))}
        {kwsShown.length === 0 && <p className="a-where">{tx('Aucun mot-clé pour cette recherche.')}</p>}
      </div>

      <div className="jp-right">
        {foundRulings.length > 0 ? (
          <div className="kd">
            <span className="a-tag"><span className="a-unskew">{tx('RULINGS')}</span></span>
            <H>{tx('Résultats dans les rulings')} <span>· {foundRulings.length}</span></H>
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {foundRulings.map((r, i) => (
                <div key={i} style={{ borderLeft: '3px solid #16e0ff', background: '#000', padding: '8px 10px' }}>
                  <b style={{ color: '#16e0ff' }}>{r.card}</b>
                  <div style={{ fontWeight: 600 }}>{r.question}</div>
                  <div style={{ fontSize: 13, color: '#dfe3ea' }} dangerouslySetInnerHTML={{ __html: r.html }} />
                </div>
              ))}
            </div>
          </div>
        ) : k && (
          <div className="kd">
            <span className="a-tag"><span className="a-unskew">{tx('MOT-CLÉ')}</span></span>
            <h2>{k.k}</h2>
            <div className="rem">{k.rem || tx('Pas de texte de rappel entre parenthèses sur les cartes de ce mot-clé.')}</div>
            <H>{tx('CARTES CONCERNÉES')} <span>· {k.n}</span></H>
            <div className="ex">
              {k.cards.slice(0, compact ? 4 : 5).map(c => (
                <img key={c.id} src={thumbOf(c.id)} alt={nameOf(c)} title={tx('Mettre dans l’arbitrage')} onClick={() => pick(c)} />
              ))}
            </div>
          </div>
        )}

        <div className="duel">
          <H>{tx('ARBITRAGE EXPRESS')} <span>{tx('deux cartes, une question')}</span></H>
          <div className="vs">
            <button type="button" className="slot" onClick={() => setPickB('a')}>
              {a ? <><img src={thumbOf(a.id)} alt="" /> {nameOf(a).split(',')[0]}</> : <span style={{ color: '#7f8694' }}>{tx('+ choisir une carte')}</span>}
            </button>
            <b style={{ textAlign: 'center', font: "italic 700 18px 'Barlow Condensed', Bahnschrift, sans-serif" }}>VS</b>
            <button type="button" className="slot" onClick={() => setPickB('b')}>
              {b ? <><img src={thumbOf(b.id)} alt="" /> {nameOf(b).split(',')[0]}</> : <span style={{ color: '#7f8694' }}>{tx('+ choisir une carte')}</span>}
            </button>
          </div>
          {pickB && <div style={{ marginTop: 8 }}><CardPicker catalog={catalog} onPick={(c) => (pickB === 'a' ? setA(c) : setB(c))} onClose={() => setPickB(null)} /></div>}
          <div className="ans">
            {a && b ? (
              duelEntries.length ? (
                duelEntries.flatMap(({ entry, fr }) => (fr?.rulings || entry.rulings).map((r, i) => (
                  <div className="rl" key={`${entry.name}-${i}`}>
                    <b>{entry.name}</b> — {r.questionFr || r.question}
                    <div style={{ marginTop: 4 }} dangerouslySetInnerHTML={{ __html: r.htmlFr || r.html }} />
                  </div>
                )))
              ) : tx('Aucun ruling officiel sur ce cas.')
            ) : tx('Choisis deux cartes : l’app cite les rulings qui concernent les deux.')}
          </div>
        </div>
      </div>
      </>
      )}
    </>
  );
}
