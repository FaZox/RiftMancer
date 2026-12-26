import React, { lazy, Suspense, useMemo, useState } from 'react';

import { getMatcher } from '../../lib/cardMatcher.js';
import { allCards } from '../../lib/catalog.js';
import { getLocalizedName, getLocalizedText, rulesTextHtml, displayLanguage } from '../../lib/cardLocale.js';
import { extractKeywords, keywordReminders, officialKeywordText, searchKeywords, searchRulings, rulingsForPair, foldText, nameMatches } from '../../lib/codex.js';
import { rulingsEntryFr, loadRulingsFr } from '../../lib/rulingsFr.js';
import { useMonde } from '../../lib/worldSources.js';
import { t, locale } from '../../lib/i18n.js';
import { thumbOf, Chip, Grow, H, Head, Tabs } from './bits.jsx';
import { MondeRefresh } from './mondeViews.jsx';
import { RulesSearch } from './reglesViews.jsx';
import { keywordFr as officialNameFr, keywordRank } from './codexKeywordsFr.js';

// The public export omits the private source entirely.
const SituationView = __SITUATION__
  ? lazy(import.meta.glob('./situationViews.jsx')['./situationViews.jsx'])
  : null;

function RulingReference({ url }) {
  return /^https:\/\//i.test(url || '') ? <a href={url} target="_blank" rel="noreferrer" className="jp-src">{t('codex.source_de_la_reponse')} ↗</a> : <small className="jp-src">{t('valeur.source_non_renseignee')}</small>;
}

/**
 * Vues Codex (PLAN-jeux-pages.md § 3, maquette arene-pages.html#codex /
 * arene-mobile.html « Codex ») : 100 % local — mots-clés des vraies cartes
 * (texte de rappel + cartes concernées) et rulings de la FAQ, avec
 * l'arbitrage express (deux cartes → les rulings qui les concernent).
 */

export function useCodex() {
  const kws = useMemo(() => extractKeywords(allCards()), []);
  const remFr = useMemo(() => (displayLanguage() === 'French'
    ? keywordReminders(allCards(), c => { const x = getLocalizedText(c, 'French'); return x?.translated ? x.text : ''; })
    : null), []);
  const m = getMatcher();
  const rulings = m.rulings || null;
  const count = useMemo(() => rulings?.cards?.reduce((n, c) => n + (c.rulings?.length || 0), 0) || 0, [rulings]);
  const [frLoaded, setFrLoaded] = useState(false);
  useMemo(() => { loadRulingsFr().then(() => setFrLoaded(true)).catch(() => {}); }, []);
  return { kws, remFr, rulings, count, version: rulings?.updatedAt || null, catalog: m.cards || [], frLoaded };
}

const keywordFr = (k) => (displayLanguage() === 'French' ? officialNameFr(k) : k);

/** Définition des règles officielles françaises, quand aucune carte ne donne de rappel en français. */
const officialText = (k) => (displayLanguage() === 'French'
  ? officialKeywordText(getMatcher().regles?.rules, officialNameFr(k), keywordRank(k)) : '');

/** Rappel du mot-clé : français s'il existe dans les données, sinon l'anglais signalé. */
function Reminder({ fr, en }) {
  const text = fr || en;
  if (!text) {
    const missing = displayLanguage() === 'French' && !getMatcher().regles;
    return <div className="rem">{missing ? t('codex.definition_dans_les_regles') : t('codex.pas_de_texte_de_rappel_entre')}</div>;
  }
  const html = rulesTextHtml({ text, isHtml: false }, { gold: true });
  const note = !fr && displayLanguage() === 'French' ? ` <small>(${t('codex.definition_en_anglais')})</small>` : '';
  return <div className="rem" dangerouslySetInnerHTML={{ __html: html + note }} />;
}

const nameOf = (c) => (c ? getLocalizedName(c, displayLanguage()) : '—');

/** Petite recherche de carte par nom (slot B de l'arbitrage). */
export function CardPicker({ catalog, onPick, onClose, preferred }) {
  const [q, setQ] = useState('');
  // Le nom français d'une impression peut venir d'une autre (même oracle) : calculé une fois par ouverture.
  const cards = useMemo(() => (catalog || [])
    .map(c => getMatcher().getCardData(c.id) || c)
    .filter(Boolean)
    .map(c => ({ c, nameFr: getLocalizedName(c, 'French') })), [catalog]);
  const results = useMemo(() => {
    const f = foldText(q);
    if (!f && !preferred?.size) return [];
    const matches = cards
      .filter(({ c, nameFr }) => f ? nameMatches(c, f, nameFr) : preferred.has(c.id))
      .map(({ c }) => c);
    if (preferred) matches.sort((a, b) => Number(preferred.has(b.id)) - Number(preferred.has(a.id)));
    return matches.slice(0, 8);
  }, [q, cards, preferred]);
  return (
    <div className="a-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <input className="input-field" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('codex.nom_de_la_carte')} />
      {results.map(c => (
        <button key={c.id} type="button" style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'none', border: 0, color: 'inherit', cursor: 'pointer', textAlign: 'left', font: 'inherit', padding: 4 }}
          onClick={() => { onPick(c); onClose?.(); }}>
          <img src={thumbOf(c.id)} alt="" style={{ width: 30, borderRadius: 3 }} />
          <span>{nameOf(c)}</span>
        </button>
      ))}
      <button type="button" className="a-btn ghost" style={{ padding: '7px 12px', fontSize: 12 }} onClick={onClose}>{t('collection.fermer')}</button>
    </div>
  );
}

/** Arbitrage express : deux cartes → les rulings qui concernent les deux (Codex, appel arbitre de la salle). */
export function DuelExpress({ catalog, rulings, a, b, onA, onB, sub }) {
  const [pick, setPick] = useState(null); // 'a' | 'b'
  const entries = useMemo(() => {
    if (!a || !b || !rulings) return [];
    return rulingsForPair(a, b, rulings, catalog).map(e => ({ entry: e, fr: rulingsEntryFr(e, catalog) }));
  }, [a, b, rulings, catalog]);
  return (
    <div className="kx-duel">
      <H>{t('codex.arbitrage_express')} <span>{sub || t('codex.deux_cartes_une_question')}</span></H>
      <div className="vs">
        <button type="button" className="slot" onClick={() => setPick('a')}>
          {a ? <><img src={thumbOf(a.id)} alt="" /> {nameOf(a).split(',')[0]}</> : <span style={{ color: '#7f8694' }}>{t('codex.choisir_une_carte')}</span>}
        </button>
        <b style={{ textAlign: 'center', font: "italic 700 18px 'Barlow Condensed', sans-serif" }}>VS</b>
        <button type="button" className="slot" onClick={() => setPick('b')}>
          {b ? <><img src={thumbOf(b.id)} alt="" /> {nameOf(b).split(',')[0]}</> : <span style={{ color: '#7f8694' }}>{t('codex.choisir_une_carte')}</span>}
        </button>
      </div>
      {pick && <div style={{ marginTop: 8 }}><CardPicker catalog={catalog} onPick={(c) => (pick === 'a' ? onA(c) : onB(c))} onClose={() => setPick(null)} /></div>}
      <div className="ans">
        {a && b ? (
          entries.length ? (
            entries.flatMap(({ entry, fr }) => (fr?.rulings || entry.rulings).map((r, i) => (
              <div className="rl" key={`${entry.name}-${i}`}>
                <b>{entry.name}</b> — {r.questionFr || r.question}
                <div style={{ marginTop: 4 }} dangerouslySetInnerHTML={{ __html: r.htmlFr || r.html }} /><RulingReference url={entry.url}/>
              </div>
            )))
          ) : t('codex.aucun_ruling_officiel_sur_ce_cas')
        ) : t('codex.choisis_deux_cartes_l_app_cite')}
      </div>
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
        <span className="a-tag"><span className="a-unskew">{t('matchs.regles')}</span></span>
        <h2>{t('codex.documents_officiels')}</h2>
        <p>{t('codex.le_rules_hub_de_riot_core')}</p>
        <p><MondeRefresh /></p>
      </div>
    );
  }
  return (
    <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', minHeight: 0 }}>
      {docs.map((s, i) => (
        <div className="a-card" key={i} style={{ flexShrink: 0 }}>
          <H>{s.title}
            {s.updatedAt && <span>· {t('codex.mis_a_jour_le', { d: new Date(`${s.updatedAt}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }) })}</span>}
          </H>
          {s.links.length === 0 && <p className="a-where">{t('codex.aucun_document_telechargeable_lie_dans')}</p>}
          {s.links.map((l, j) => (
            <div key={j} style={{ marginTop: 6 }}>
              <a href={l.url} target="_blank" rel="noreferrer" style={{ color: '#16e0ff', fontSize: 13 }}>{l.label} ↗</a>
            </div>
          ))}
        </div>
      ))}
      <p className="jp-src" style={{ flexShrink: 0 }}>playriftbound.com · {t('codex.les_liens_s_ouvrent_dans_le')}</p>
    </div>
  );
}

export function CodexBody({ compact = false, onOpenCard }) {
  const { kws, remFr, rulings, count, version, catalog, frLoaded } = useCodex();
  const [tab, setTab] = useState('codex');
  const [q, setQ] = useState('');
  const [kw, setKw] = useState(0);
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);

  const kwsShown = useMemo(() => {
    let list = kws;
    if (q.trim()) {
      const f = foldText(q);
      const byFr = kws.filter(x => foldText(keywordFr(x.k)).includes(f));
      list = [...searchKeywords(kws, q), ...byFr.filter(x => !searchKeywords(kws, q).includes(x))];
    }
    return list.slice(0, 24);
  }, [kws, q]);
  const k = kwsShown[Math.min(kw, kwsShown.length - 1)] || kwsShown[0] || null;
  const foundRulings = useMemo(() => (q.trim() && kwsShown.length === 0 ? searchRulings(rulings, q) : []), [q, kwsShown, rulings]);

  const pick = (c) => { setA(c); onOpenCard?.(c.id); };

  return (
    <>
      <Head>
        <Tabs tabs={[['codex', t('codex.mots_cles_rulings')], ['regles', t('nav.regles')], ...(__SITUATION__ ? [['situation', 'Situation']] : [])]} value={tab} onChange={setTab} ariaLabel={t('codex.volet_du_codex')} />
        {tab === 'codex' && (
          <>
            <div className="srch">⌕
              <input className="input-field" value={q} onChange={(e) => { setQ(e.target.value); setKw(0); }} placeholder={t('codex.mot_cle_carte_ou_question_de')} aria-label={t('codex.rechercher_dans_le_codex')} />
            </div>
            <Grow />
            <Chip c>{t('codex.regles_v', { version: version || '1.0' })}</Chip>
            <Chip>{t('codex.rulings', { n: count })}</Chip>
          </>
        )}
      </Head>

      {__SITUATION__ && tab === 'situation' ? (
        <Suspense fallback={<p role="status">{t('codex.chargement')}</p>}>
          <SituationView compact={compact} catalog={catalog} rulings={rulings} frLoaded={frLoaded} CardPicker={CardPicker} />
        </Suspense>
      ) : tab === 'regles' ? <RulesSearch compact={compact} onOpenCard={onOpenCard} documents={<><MondeRefresh /><RulesDocs /></>} /> : (
      <>
      <div className="codex-duel">
        <DuelExpress catalog={catalog} rulings={rulings} a={a} b={b} onA={setA} onB={setB}  sub={t('codex.choisis_deux_cartes_vois_les_rulings')} />
      </div>
      <div className="kws">
        {kwsShown.map((x, i) => (
          <button type="button" key={x.k} className={`kw${k === x ? ' on' : ''}`} onClick={() => { setKw(i); setA(null); }}>
            <b>{keywordFr(x.k)}</b>
            <small>{keywordFr(x.k) !== x.k ? `${x.k} · ` : ''}{t('collection.cartes_2', { n: x.n })}</small>
          </button>
        ))}
        {kwsShown.length === 0 && <p className="a-where">{t('codex.aucun_mot_cle_pour_cette_recherche')}</p>}
      </div>

      <div className="jp-right">
        {foundRulings.length > 0 ? (
          <div className="kd">
            <span className="a-tag"><span className="a-unskew">{t('codex.rulings_2')}</span></span>
            <H>{t('codex.resultats_dans_les_rulings')} <span>· {foundRulings.length}</span></H>
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {foundRulings.map((r, i) => (
                <div key={i} style={{ borderLeft: '3px solid #16e0ff', background: '#000', padding: '8px 10px' }}>
                  <b style={{ color: '#16e0ff' }}>{r.card}</b>
                  <div style={{ fontWeight: 600 }}>{r.question}</div>
                  <div style={{ fontSize: 13, color: '#dfe3ea' }} dangerouslySetInnerHTML={{ __html: r.html }} /><RulingReference url={r.url}/>
                </div>
              ))}
            </div>
          </div>
        ) : k && (
          <div className="kd">
            <span className="a-tag"><span className="a-unskew">{t('codex.mot_cle')}</span></span>
            <h2>{keywordFr(k.k)}{keywordFr(k.k) !== k.k && <small className="kd-en"> {k.k}</small>}</h2>
            <Reminder fr={remFr?.get(k.k.toUpperCase()) || officialText(k.k)} en={k.rem} />
            <H>{t('codex.cartes_concernees')} <span>· {k.n}</span></H>
            <div className="ex">
              {k.cards.slice(0, compact ? 4 : 5).map(c => (
                <img key={c.id} src={thumbOf(c.id)} alt={nameOf(c)} title={t('codex.mettre_dans_l_arbitrage')} onClick={() => pick(c)} />
              ))}
            </div>
          </div>
        )}

      </div>
      </>
      )}
    </>
  );
}
