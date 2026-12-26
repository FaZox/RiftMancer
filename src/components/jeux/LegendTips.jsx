import { shortageText } from '../../lib/prices.js';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { getMatcher, getCardThumbUrl } from '../../lib/cardMatcher.js';
import { getLocalizedName, getLocalizedText, rulesTextHtml, displayLanguage } from '../../lib/cardLocale.js';
import { groupKey } from '../../lib/cardsBrowser.js';
import { t, locale } from '../../lib/i18n.js';
import { useBackHandler } from '../../lib/backButton.js';
import { useMonde } from '../../lib/worldSources.js';
import { legendBrief, legendKeysOfCard } from '../../lib/legendBrief.js';
import { legendSources, loadLegendTips, tipsFor } from '../../lib/legendTips.js';
import { legendDeckAnalysis } from '../../lib/legendDeckAnalysis.js';
import { onLegendTips } from '../../lib/legendTipsNav.js';
import { planFor, hasPlan } from '../../lib/opponentNotes.js';
import { computeStats } from '../../lib/matchStats.js';
import { deckOfTheMoment } from '../../lib/arena.js';
import { lendersFor, borrowedFor } from '../../lib/bourse.js';
import { readSceaux } from '../../lib/cercle.js';
import { myListId } from '../../lib/friendLists.js';
import { canonicalLegend } from '../matches/MatchesView.jsx';
import useReliquary from '../collection/useReliquary.jsx';
import { artOf, shortLegend } from './bits.jsx';
import DeckOwnershipSummary from './DeckOwnershipSummary.jsx';
import { deckCollectionSummary } from '../../lib/worldTournaments.js';
import { copyWorldDeck } from './mondeViews.jsx';
import { usePrices, euro } from '../../lib/prices.js';
import { domainName } from '../../lib/deckBoard.js';
import { legendVersions, versionOwnership } from '../../lib/legendSheet.js';
import LegendDeckAnalysis from './LegendDeckAnalysis.jsx';
import { BudgetPanel } from './deckTable.jsx';

/**
 * Fiche « Conseils » d'une Légende (archive/maquettes/PLAN-conseils-legende.md,
 * maquette jeux/conseils-legende.html#B « Le briefing ») : grande fiche sur deux
 * colonnes (PC), plein écran avec les chiffres en tête (téléphone).
 */
const cardOf = (id) => (id ? getMatcher().getCardData(id) : null);
const nameOf = (id) => { const c = cardOf(id); return c ? getLocalizedName(c, displayLanguage()) : id; };
const pct = (v, digits = 0) => `${(v * 100).toLocaleString(locale(), { maximumFractionDigits: digits })} %`;
const num = (v) => v.toLocaleString(locale(), { maximumFractionDigits: 1 });
const styleName = (s) => ({ rapide: t('meta.rapide'), sorts: t('meta.sorts'), milieu: t('meta.milieu_de_partie') }[s] || t('meta.style_inconnu'));
/** Les conseils rédigés (ou la phrase générée) d'une Légende. */
export function useLegendAdvice(legendId, { mine = false } = {}) {
  const monde = useMonde();
  const [data, setData] = useState({});
  useEffect(() => { let on = true; loadLegendTips().then(d => { if (on) setData(d); }); return () => { on = false; }; }, []);
  return useMemo(() => {
    const keys = legendKeysOfCard(cardOf(legendId));
    const brief = legendBrief(keys, monde?.meta || {}, cardOf);
    return { brief, ...tipsFor(data, keys, brief, { mine, french: displayLanguage() === 'French' }) };
  }, [monde, data, legendId, mine]);
}

/** Plan et puces, sans le reste : sous mes notes (feuille de la Table, Deck › Adversaires). */
export function LegendAdvice({ legendId, onMore }) {
  const { plan, tips } = useLegendAdvice(legendId);
  return (
    <div className="lt-mini">
      <p className="lt-h">{t('meta.conseils')}</p>
      {plan ? <p className="lt-plan">{plan}</p> : <p className="lt-mu">{t('meta.pas_encore_de_conseils_pour_cette')}</p>}
      {tips.length > 0 && <ul className="lt-tips">{tips.map(t => <li key={t}>{t}</li>)}</ul>}
      {onMore && <button type="button" className="lt-link" onClick={onMore}>{t('meta.toute_la_fiche')}</button>}
    </div>
  );
}

function Stat({ value, label, tone = '' }) {
  return <div><b className={tone}>{value}</b><small>{label}</small></div>;
}

function World({ brief }) {
  const delta = brief.trend != null && Math.abs(brief.trend * 100) >= 0.05 ? brief.trend * 100 : null;
  return (
    <div className="lt-stats">
      <Stat value={brief.share != null ? pct(brief.share, 1) : '—'} label={t('meta.presence_30_j')} />
      <Stat value={delta == null ? '—' : `${delta > 0 ? '▲' : '▼'} ${num(Math.abs(delta))}`} tone={delta == null ? '' : delta > 0 ? 'ok' : 'pk'} label={t('meta.points_vs_30_j_avant')} />
      <Stat value={brief.winRate != null ? pct(brief.winRate) : '—'} label={brief.winRate != null ? t('meta.taux_de_victoire') : t('meta.victoires_pas_assez_de_matchs')} />
    </div>
  );
}

function Experience({ legendId, mine, deck, matches, onOpenDeck }) {
  const id = canonicalLegend(legendId);
  const rec = useMemo(() => {
    const stats = computeStats(matches || [], { legendOf: canonicalLegend });
    return (mine ? stats.byLegend : stats.byOpponent).find(r => r.key === id) || null;
  }, [matches, mine, id]);
  const plan = !mine && deck ? planFor(deck, id) : null;
  const side = (list) => (list.length ? list.map(s => <div key={s.cardId}>{s.quantity}× {nameOf(s.cardId)}</div>) : <div className="lt-mu">{t('meta.rien')}</div>);
  return (
    <>
      <p className="lt-h">{t('meta.mon_experience')}</p>
      {rec ? (
        <p className="lt-rec">
          <b className={rec.win >= rec.loss ? 'ok' : 'pk'}>{t('meta.v_d', { w: rec.win, l: rec.loss })}</b>
          <span>{mine ? t('meta.avec_elle_match', { n: rec.n }) : t('meta.contre_elle_match', { n: rec.n })}</span>
        </p>
      ) : <p className="lt-mu">{mine ? t('meta.pas_encore_de_match_avec_elle') : t('meta.pas_encore_de_match_contre_elle')}</p>}
      {plan && hasPlan(plan) && (
        <>
          {plan.note?.trim() && <p className="lt-note">{plan.note}</p>}
          {(plan.out.length > 0 || plan.in.length > 0) && (
            <div className="lt-io">
              <div><small>{t('meta.sortir')}</small>{side(plan.out)}</div>
              <div><small>{t('meta.rentrer')}</small>{side(plan.in)}</div>
            </div>
          )}
        </>
      )}
      {!mine && deck && (
        <p className="lt-mu">{t('meta.deck', { name: deck.name })}{plan && !hasPlan(plan) ? ` · ${t('meta.pas_encore_de_plan_contre_elle')}` : ''}</p>
      )}
      {!mine && deck && onOpenDeck && <button type="button" className="lt-link" onClick={() => onOpenDeck(deck.id)}>{t('meta.ouvrir_le_deck_adversaires')}</button>}
    </>
  );
}

function Fiche({ req, layout, style = 'amis', org, scannedCards = [], wishlist, notify, onOpenCard, onOpenDeck, onClose, covered }) {
  const { legendId } = req;
  const card = cardOf(legendId);
  const decks = org.decks.items;
  const matches = org.matches.items;
  const deck = useMemo(
    () => decks.find(d => d.id === req.deckId && !d.deleted) || deckOfTheMoment(decks, matches),
    [decks, matches, req.deckId],
  );
  const { brief, tips } = useLegendAdvice(legendId);
  const { prices } = usePrices();
  const [tipsData, setTipsData] = useState({});
  const [tab, setTab] = useState(req.tab || (req.mine || style !== 'compet' ? 'play' : 'counter'));
  const [versionIndex, setVersionIndex] = useState(0);
  useEffect(() => { let ok=true; loadLegendTips().then(d=>ok&&setTipsData(d)); return ()=>{ok=false;}; }, []);
  useEffect(() => setTab(req.tab || (req.mine || style !== 'compet' ? 'play' : 'counter')), [req.legendId, req.tab, req.mine, style]);

  useBackHandler(!covered, () => { onClose(); return true; });
  useEffect(() => {
    if (covered) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [covered, onClose]);

  const title = card?.tags?.length ? shortLegend(brief.name || `${card.tags[0]}, ${card.name}`) : nameOf(legendId);
  const versions = useMemo(() => legendVersions(brief.lists, cardOf), [brief.lists]);
  const version = versions[Math.min(versionIndex, versions.length - 1)] || null;
  const ownedOf = useCallback((cardId) => { const c=cardOf(cardId); if(!c)return 0; const k=groupKey(c); return scannedCards.reduce((n,s)=>n+(s.cardData&&groupKey(s.cardData)===k?s.quantity:0),0); },[scannedCards]);
  const ownership = versionOwnership(version, ownedOf, prices, cardOf);
  const lenders = useMemo(() => {
    if (!ownership) return [];
    const keyOf = id => { const c = cardOf(id); return c ? groupKey(c) : id; };
    const missing = ownership.cards.filter(c => c.missing).map(c => ({ cardId: c.cardId, quantity: c.missing }));
    const borrowed = borrowedFor(org.loans.items, version?.deck?.id, keyOf);
    return lendersFor(missing, readSceaux(), { keyOf, borrowed, selfId: myListId() });
  }, [ownership, org.loans.items, version]);
  const keys = legendKeysOfCard(card);
  const guide = tipsData[keys.find(k => tipsData[k])];
  const written = displayLanguage() === 'French' ? guide : null;
  const discovery = displayLanguage() === 'French' ? guide : guide?.discoveryEn;
  const localized = getLocalizedText(card, displayLanguage());
  const phases = ['debut','milieu','fin'].map((key,i)=>({
    key, title:[t('meta.debut'),t('meta.milieu'),t('meta.fin')][i],
    text:written?.phases?.[key]?.text, cards:(written?.phases?.[key]?.cards ?? []).slice(0,5),
  })).filter(phase => phase.text || phase.cards.length);
  const sigCards=(written?.signatures||[]).map(x=>({cardId:x.card,role:x.role}));
  const signatures=sigCards.length?sigCards:brief.keyCards.slice(0,4).map(x=>({cardId:x.cardId,role:`${pct(x.share)} ${t('meta.des_listes')}`}));
  const versionRows=versions.length?versions:[];
  const addMissing=()=>{ for(const x of ownership?.cards||[])if(x.missing)wishlist?.setWanted?.(x.cardId,x.missing);notify?.(t('meta.cartes_manquantes_ajoutees_aux_souhaits',{n:ownership?.missing||0}),'success'); };
  const play = <>
    <div className="lgx-summary"><div><b>{t('meta.sa_capacite_en_clair')}</b>{written?.ability || !localized?.text ? <p>{written?.ability || t('meta.texte_de_capacite_indisponible')}</p> : <p dangerouslySetInnerHTML={{ __html: rulesTextHtml(localized, { gold: true }) }} />}</div><div className="lgx-badges">{guide?.style && <span>{styleName(guide.style)}</span>}{guide?.difficulty&&<span>{t('meta.difficulte')} {guide.difficulty}/3</span>}</div></div>
    {discovery?.difficultyReason && <p>{discovery.difficultyReason}</p>}
    {discovery?.openingHand && <section className="lgx-panel"><h3>{t('meta.main_de_depart')}</h3><p>{discovery.openingHand}</p></section>}
    {discovery?.commonMistake && <section className="lgx-panel"><h3>{t('meta.erreur_frequente')}</h3><p>{discovery.commonMistake}</p></section>}
    {written?.plan && <p className="lt-plan">{written.plan}</p>}
    {written?.likes?.length>0&&<div className="lgx-like"><div><b>{t('meta.elle_aime')}</b>{written.likes.join(' · ')}</div><div><b>{t('meta.elle_n_aime_pas')}</b>{(written.dislikes||[]).join(' · ')}</div></div>}
    {phases.length > 0 && <section className="lgx-panel"><h3>{t('meta.comment_se_joue_le_deck')}</h3><div className="lgx-phases">{phases.map(p=><article key={p.key}><b>{p.title}</b><p>{p.text}</p><div>{p.cards.map(id=><button type="button" key={id} onClick={()=>onOpenCard(id,p.cards)}><img src={getCardThumbUrl(id)} alt={nameOf(id)} /></button>)}</div></article>)}</div></section>}
    {signatures.length > 0 && <section className="lgx-panel"><h3>{sigCards.length ? t('meta.cartes_essentielles') : t('meta.cartes_frequentes_dans_les_listes')} {sigCards.length === 0 && <small>{t('meta.listes_2', {n:brief.n})}</small>}</h3><div className="lgx-signatures">{signatures.map((x,i)=><button type="button" key={`${x.cardId}-${i}`} onClick={()=>onOpenCard(x.cardId,signatures.map(y=>y.cardId))}><img src={getCardThumbUrl(x.cardId)} alt=""/><span><b>{nameOf(x.cardId)}</b><small>{x.role}</small></span></button>)}</div></section>}
    <button className="a-btn" onClick={() => setTab('decks')}>{t('meta.approfondir')}</button>
    {written?.play?.length>0&&<section className="lgx-panel"><h3>{t('meta.astuces_de_jeu')}</h3><ul>{written.play.map(t=><li key={t}>{t}</li>)}</ul></section>}
  </>;
  const copyAndOpen = entry => { const saved = copyWorldDeck(org, entry, notify); if (saved) onOpenDeck?.(saved.id); };
  const decksPanel=<section className="lgx-panel"><h3>{t('meta.les_decks')} <small>{t('meta.listes_30_jours', {n:brief.n})}</small></h3>{!versionRows.length?<p className="lt-mu">{t('meta.aucune_liste_de_tournoi_recente')}</p>:<><div className="lgx-core"><b>{t('meta.le_c_ur')} · {t('meta.dans_listes',{n:brief.n})}</b><div>{(versions[0]?.core||[]).slice(0,12).map(x=><button key={x.cardId} onClick={()=>onOpenCard(x.cardId)}><img src={getCardThumbUrl(x.cardId)} alt={nameOf(x.cardId)}/></button>)}</div></div>{versionRows.map((v,i)=><article className="lgx-version" key={i}><b>{v.name}</b><span>{t('meta.listes_2',{n:v.n})}</span>{v.discriminator&&<small>{t('meta.differe_par')} {nameOf(v.discriminator)}</small>}</article>)}{brief.lists.slice(0,5).map((l,i)=><div className="lgx-list" key={l.slug||i}><span>{l.player||'—'} · {l.event}<DeckOwnershipSummary summary={deckCollectionSummary(l.deck, ownedOf, prices, cardOf)}/></span><button className="a-btn ghost sm" onClick={()=>copyAndOpen(l.deck)}>{t('meta.partir_de_ce_deck')}</button></div>)}</>}</section>;
  const mePanel=<section className="lgx-panel"><h3>{t('meta.et_moi')} <small>{version?.name||t('meta.pas_de_version')}</small></h3>{versionRows.length>1&&<div className="lgx-version-tabs">{versionRows.map((v,i)=><button key={i} className={i===versionIndex?'on':''} onClick={()=>setVersionIndex(i)}>{v.name}</button>)}</div>}{ownership&&<><DeckOwnershipSummary summary={ownership}/><div className="lgx-owned"><b>{ownership.total-ownership.unknown-ownership.missing}<small>/{ownership.total}</small></b><div><i style={{width:`${ownership.total?100*(ownership.total-ownership.unknown-ownership.missing)/ownership.total:0}%`}}/></div></div><p>{t('meta.il_te_manque_cartes',{n:ownership.missing})} · {ownership.missingCost?shortageText(ownership):'—'}</p>{lenders.length?<div className="lgx-lenders"><b>{t('meta.preteurs_du_cercle')}</b>{lenders.slice(0,5).map(row=><p key={row.key}>{nameOf(row.cardId)} · {row.lenders.map(x=>`${x.name} (${x.have})`).join(', ')||t('meta.aucun_preteur')}</p>)}</div>:<p className="lgx-lenders">{t('meta.aucun_preteur_du_cercle_trouve')}</p>}<ul>{ownership.cards.filter(x=>x.missing).slice(0,10).map(x=><li key={x.cardId}>{x.missing}× {nameOf(x.cardId)} {x.unit!=null&&<small>{euro(x.unit)}</small>}</li>)}</ul><button className="a-btn" onClick={()=>version&&copyAndOpen(version.deck)}>{t('meta.partir_de_ce_deck')}</button><button className="a-btn ghost" onClick={addMissing}>{t('meta.ce_qui_me_manque')}</button></>}</section>;
  const counterPanel=<section className="lgx-panel"><h3>{t('meta.contre_elle')}</h3>{style==='compet'&&<World brief={brief}/>}<ul className="lt-tips">{tips.map(t=><li key={t}>{t}</li>)}</ul><Experience legendId={legendId} mine={false} deck={deck} matches={matches} onOpenDeck={onOpenDeck}/></section>;

  return (
    <div className={`lt-veil ${layout}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`lt-box lgx-box ${layout}${style==='amis'?' calm':''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="lt-art" style={{ '--a': artOf(legendId) }}>
          <span className="lt-tag">{t('collection.legende')}</span>
          <h2>{title}</h2>
          <p>{card ? nameOf(legendId) : ''}</p>
          <div className="lgx-domains">{(card?.domains||[]).map(d=><span key={d}><i style={{background:({fury:'#ef4444',calm:'#22c55e',mind:'#3b82f6',body:'#f97316',chaos:'#a855f7',order:'#eab308'})[d]}}/>{domainName(d)}</span>)}{style==='compet'&&brief.share!=null&&<span>{pct(brief.share,1)} · {t('meta.listes_2',{n:brief.n})}</span>}<em>{written?t('meta.redige'):t('meta.automatique')}</em></div>
          <button type="button" className="lt-x" aria-label={t('collection.fermer')} onClick={onClose}>✕</button>
        </header>
        <nav className="lgx-tabs" role="tablist">{[['play',t('meta.decouvrir')],['analysis',t('meta.analyse_deck')],['decks',t('nav.decks')],['me',t('meta.et_moi_2')],['counter',t('meta.contre_elle')]].map(([k,l])=><button key={k} type="button" role="tab" aria-selected={tab===k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}</button>)}</nav>
        <div className="lgx-content" role="tabpanel" key={tab}>
          {tab === 'play' && play}
          {tab === 'analysis' && <LegendDeckAnalysis analysis={legendDeckAnalysis(guide)} sources={legendSources(guide)} cardOf={cardOf} nameOf={nameOf} onOpenCard={onOpenCard} />}
          {tab === 'counter' && counterPanel}
          {tab === 'decks' && decksPanel}
          {tab === 'me' && <>
            {mePanel}
            {version?.deck?.code && ownership?.missing > 0 && (
              <details className="lgx-panel"><summary>{t('meta.version_budget')}</summary>
                <BudgetPanel entry={version.deck} sum={ownership} ownedOf={ownedOf} prices={prices} org={org}
                  notify={notify} onOpen={onOpenCard} onCopy={copyAndOpen} />
              </details>
            )}
            <Experience legendId={legendId} mine deck={deck} matches={matches}/>
          </>}
          {tab === 'decks' && !version && onOpenDeck && <button className="a-btn" onClick={()=>onOpenDeck(legendId,{create:true})}>{t('meta.creer_un_deck_avec_elle')}</button>}
        </div>
      </div>
    </div>
  );
}

/**
 * L'hôte unique de la fiche (un par interface) : openLegendTips() l'ouvre depuis
 * n'importe quelle page. Au-dessus du compteur de points (z 80-90) ; la fiche
 * carte (Reliquaire) s'ouvre dans la même couche, par-dessus.
 */
export default function LegendTipsHost({ layout, org, scannedCards, wishlist, notify, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, onOpenDeck, style = 'amis' }) {
  const [req, setReq] = useState(null);
  useEffect(() => onLegendTips(setReq), []);
  const zoom = useReliquary({ stacks: scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });
  const close = useCallback(() => setReq(null), []);
  if (!req) return null;
  const layer = (
    <div className="lt-layer">
      <Fiche
        key={`${req.legendId}|${req.mine ? 1 : 0}`} req={req} layout={layout} style={style} org={org} scannedCards={scannedCards} wishlist={wishlist} notify={notify} covered={!!zoom.element}
        onOpenCard={(id, list) => zoom.open(id, { list })}
        onOpenDeck={onOpenDeck ? (deckId, opts = {}) => { close(); onOpenDeck(deckId, opts.create ? { ...opts, legendId: req.legendId } : opts); } : null}
        onClose={close}
      />
      {zoom.element}
    </div>
  );
  // Téléphone : pas de portail, le Reliquaire mobile tient ses styles de .mapp
  return layout === 'pc' ? createPortal(layer, document.body) : layer;
}
