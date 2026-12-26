import { shortageText } from '../../lib/prices.js';
import { LayoutGrid } from 'lucide-react';
import DeckOwnershipSummary from './DeckOwnershipSummary.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import TrapBox from '../common/TrapBox.jsx';

import { t } from '../../lib/i18n.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { euro, priceRef, PRICE_REF_LABEL, unitPrice, basePrintOf } from '../../lib/prices.js';
import { budgetDeck } from '../../lib/budgetDeck.js';
import { RULES, banStatus, deckFormat, validateDeck } from '../../lib/deckRules.js';
import { getBanlist } from '../../lib/banlist.js';
import { getPrefs } from '../../lib/uiPrefs.js';

import { artOf, thumbOf, legendIdByName, shortLegend } from './bits.jsx';
import { copyAndOpenWorldDeck, worldMissingToWishes, dateShortFr } from './mondeViews.jsx';
import { rfrCodeToDeck } from '../../lib/worldSources.js';
import DeckBoard from '../board/DeckBoard.jsx';
import { useDialog } from '../common/Dialog.jsx';
import { navLabelNow } from '../../lib/navLabels.js';

/**
 * « Table de jeu » — deck ouvert d'un tournoi du monde (maquette retenue 01 de
 * archive/maquettes/jeux/deck-ouvert.html, choisie le 2026-12-01).
 *
 * PC : page dédiée (remplace liste + détail de Tournois) — bandeau vainqueur +
 * 4 chiffres ; à gauche les cartes en grand par section (grisées « −n » si
 * absentes de la collection, cadre rose s'il en manque une partie, prix à
 * l'unité) ; à droite la decklist (j'ai / qté · prix) et les totaux. Survoler
 * une carte allume sa ligne et inversement. Filtre Tout / Il me manque / Je l'ai.
 * Téléphone : écran plein, onglets Cartes / Liste / Il me manque, barre
 * « il te manque » en bas, toucher une carte → détail.
 *
 * `sum` = deckCollectionSummary(entry, ownedOf, prices, getCard) (calculé par
 * MondeTournois) : manque compté par oracle, side inclus, prix non foil.
 */

const ZONES = ['legend', 'champion', 'main', 'rune', 'battlefield', 'side'];
const ZONE_LABEL = {
  legend: () => t('cartes.legende'),
  champion: () => t('cartes.champion'),
  main: () => t('decks.deck_principal'),
  rune: () => t('decks.runes'),
  battlefield: () => t('decks.champs_de_bataille'),
  side: () => t('meta.side'),
};
/** Rangées de visuels : les cartes « seules » (légende, champion, champs) partagent une rangée. */
const VIS_ROWS = [
  [['legend', 'champion', 'battlefield'], () => t('meta.legende_champion_champs_de_bataille')],
  [['main'], () => t('decks.deck_principal')],
  [['rune'], () => t('decks.runes')],
  [['side'], () => t('meta.side')],
];
const DOMAIN_COL = { fury: '#ff5a4e', calm: '#3ddc97', mind: '#4aa3ff', body: '#e8834a', chaos: '#b48cff', order: '#e8c973' };

const hasPrice = (s) => !!s && s.total - s.unknown - s.unpriced > 0;
const money = (v) => (v == null ? '—' : euro(v));

/** Lignes enrichies (nom localisé, type, énergie, domaine) à partir du résumé. */
function useRows(sum) {
  return useMemo(() => {
    const m = getMatcher();
    return (sum?.cards || []).map((c) => {
      const d = m.getCardData(c.cardId) || {};
      return {
        ...c,
        name: getLocalizedName(d, displayLanguage()) || d.name || c.cardId,
        type: d.type || null,
        energy: d.energy ?? null,
        domain: d.domain || null,

      };
    });
  }, [sum]);
}

/**
 * Une carte en visuel : au-dessus, la quantité qui te manque (« il manque 2 ») ;
 * en dessous, son nom. Grisée (absente) / cadre rose (en partie) seulement
 * quand « Voir possédés » est actif (`owned`).
 */
function CardTile({ r, hl, onHover, onOpen, owned = false, showPrice = true }) {
  const all = r.missing > 0 && r.missing >= r.quantity;
  const part = r.missing > 0 && !all;
  return (
    <div className="dt-tile">
      <span className={`dt-need${r.missing ? '' : ' ok'}`}>
        {r.missing ? t('meta.il_manque', { n: r.missing }) : (owned ? `✓ ${t('collection.possedee')}` : '')}
      </span>
      <button
        type="button"
        className={`dt-cd${owned && all ? ' miss' : ''}${owned && part ? ' part' : ''}${owned && !r.missing ? ' have' : ''}${hl ? ' hl' : ''}`}
        style={{ backgroundImage: `url(${thumbOf(r.cardId)})` }}
        onMouseEnter={() => onHover?.(r.cardId)}
        onMouseLeave={() => onHover?.(null)}
        onClick={() => onOpen?.(r.cardId)}
        aria-label={`${r.quantity} × ${r.name}${r.missing ? ` — ${t('meta.il_manque', { n: r.missing })}` : ''}`}
        title={`${r.quantity} × ${r.name}`}
      >
        <span className="q">×{r.quantity}</span>
        {showPrice && r.unit != null && <span className="px">{euro(r.unit)}</span>}
      </button>
      <span className="dt-name" title={r.name}>{r.name}</span>
    </div>
  );
}

/** Bascule « Voir possédés » : grise les cartes absentes de la collection. */
function OwnedToggle({ on, onChange }) {
  return (
    <button type="button" className={`dt-toggle${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      <span>{on ? '◉' : '○'} {t('meta.voir_possedes')}</span>
    </button>
  );
}

const Energy = ({ r }) => (
  <span className="dt-en" style={{ borderColor: DOMAIN_COL[r.domain] || undefined }}>{r.energy == null ? '–' : r.energy}</span>
);

/** Ligne de decklist (maquette .ln) : qté · énergie · nom · j'ai/qté · prix. */
function ListLine({ r, hl, onHover, onOpen }) {
  return (
    <button
      type="button"
      className={`dt-ln${r.missing ? ' miss' : ''}${hl ? ' hl' : ''}`}
      onMouseEnter={() => onHover?.(r.cardId)}
      onMouseLeave={() => onHover?.(null)}
      onClick={() => onOpen?.(r.cardId)}
    >
      <span className="q">{r.quantity}</span>
      <Energy r={r} />
      <span className="n">{r.name}</span>
      <span className="o">{r.owned}/{r.quantity}</span>
      <span className="p">{money(r.unit)}</span>
    </button>
  );
}

/** Texte « liste d'achat » (presse-papiers) : manquantes triées par coût. */
function shoppingText(rows, sum, title) {
  const miss = rows.filter(r => r.missing > 0).sort((a, b) => (b.unit || 0) * b.missing - (a.unit || 0) * a.missing);
  const lines = miss.map(r => `${r.missing} ${r.name}${r.unit != null ? ` — ${euro(r.unit)} / u.` : ''}`);
  return [title, ...lines, hasPrice(sum) ? t('meta.total', { cost: shortageText(sum) }) : ''].filter(Boolean).join('\n');
}

/**
 * « Version budget » : remplaçants des cartes manquantes chères (budgetDeck.js),
 * sous le plafond choisi ; le deck modifié se copie comme le deck d'origine.
 */
export function BudgetPanel({ entry, sum, ownedOf, prices, org, notify, onOpen, onCopy }) {
  const { ask } = useDialog();
  const locked = useRef(false);
  const [cap, setCap] = useState(() => String(Math.floor((sum.missingCost || 0) / 2)));
  const res = useMemo(() => {
    const m = getMatcher();
    const getCard = (id) => m.getCardData(id);
    const ban = getBanlist();
    const format = deckFormat({ format: getPrefs().gameFormat }, ban);
    return budgetDeck({
      code: entry.code,
      sum,
      cards: (m.cards || []).map(c => getCard(c.id)),
      getCard,
      ownedOf,
      priceOf: (id) => unitPrice(prices, basePrintOf(id)?.id || id, false, priceRef()),
      cap: Math.max(0, Number(cap) || 0),
      limitOf: (c) => {
        const st = banStatus(c, ban, format);
        return st?.banned ? 0 : Math.min(RULES.maxCopies, st?.max ?? RULES.maxCopies);
      },
    });
  }, [entry, sum, ownedOf, prices, cap]);
  const nameOf = (id) => getLocalizedName(getMatcher().getCardData(id) || {}, displayLanguage()) || id;
  const card = (id) => <button type="button" className="a-btn ghost sm" onClick={() => onOpen(id)}><span className="a-unskew">{nameOf(id)}</span></button>;
  const budgetEntry = {
    ...entry,
    code: res.code,
    title: `${entry.title || `${entry.playerName} — ${entry.legendName}`} (${t('meta.budget')})`,
  };
  const format = deckFormat({ format: entry.format ?? getPrefs().gameFormat }, getBanlist());
  const legal = res.swaps.length > 0 && validateDeck({ ...rfrCodeToDeck(res.code, id => getMatcher().getCardData(id)), format }).ok;
  const copyBudget = async () => {
    if (!legal || locked.current) return;
    locked.current = true;
    try {
      if (await ask({ title: t('meta.copier_ce_deck'), message: budgetEntry.title })) {
        if (onCopy) onCopy(budgetEntry);
        else copyAndOpenWorldDeck(org, budgetEntry, notify);
      }
    } finally { locked.current = false; }
  };
  return (
    <div style={{ marginBottom: 12 }}>
      <div className="dt-sec">{t('meta.version_budget')} <b>{res.swaps.length}</b></div>
      <label className="dt-legend">
        {t('meta.cartes_manquantes_au_plus')} <input type="number" min="0" step="1" value={cap} onChange={(e) => setCap(e.target.value)} className="input-field" style={{ width: 90 }} /> €
      </label>
      {res.swaps.map(s => (
        <div key={s.zone + s.from + s.to} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6 }}>
          <span className="jp-mono">{s.qty} ×</span>
          {card(s.from)} → {card(s.to)}
          <span className="jp-mono gd">{t('meta.economie', { cost: euro(s.saving) })}{s.owned ? ` · ✓ ${t('collection.possedee')}` : ''}</span>
          {s.zone === 'side' && <span className="jp-mono">{t('meta.side')}</span>}
        </div>
      ))}
      <p className="dt-legend">
        {res.swaps.length
          ? t('meta.manquantes', { before: euro(res.before), after: euro(res.after) })
          : t('meta.aucun_remplacement_a_proposer')}
        {res.swaps.length && !res.reached ? ` · ${t('meta.plafond_non_atteint')}` : ''}
      </p>
      {org && res.swaps.length > 0 && (
        <button type="button" className="a-btn sm" disabled={!legal} onClick={copyBudget}><span className="a-unskew">{legal ? t('meta.copier_dans_decks') : t('meta.deck_illegal')}</span></button>
      )}
    </div>
  );
}

export function DeckTable({ layout = 'pc', entry, row, sum, event, slug, onBack, onOpenCard, org, wishlist, notify, ownedOf, prices, backLabel = t('meta.retour_au_tournoi'), onCopy, onWishes }) {
  const [owned, setOwned] = useState(false);     // « Voir possédés » : grise les absentes (désactivé par défaut)
  const [hover, setHover] = useState(null);
  const [tab, setTab] = useState('cartes');     // téléphone : cartes | liste
  const [peek, setPeek] = useState(null);       // téléphone : carte touchée
  const [boardOpen, setBoardOpen] = useState(false); // planche plein écran (PLAN-planche-deck.md)
  const rows = useRows(sum);
  const [budgetOpen, setBudgetOpen] = useState(false); // « Version budget » (PC)

  // Échap = retour au tournoi · P = planche (PC)
  useEffect(() => {
    if (layout !== 'pc') return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { if (!boardOpen) onBack?.(); return; }
      if (e.key.toLowerCase() === 'p' && !boardOpen && !/INPUT|TEXTAREA/.test(e.target?.tagName || '')) setBoardOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layout, onBack, boardOpen]);

  // Le même modèle de deck que « mes decks » pour la planche (rfrCodeToDeck).
  const boardDeck = useMemo(() => rfrCodeToDeck(entry?.code || '', (id) => getMatcher().getCardData(id)), [entry]);

  const legendId = legendIdByName(entry.legendName) || rows.find(r => r.zone === 'legend')?.cardId || null;
  const championId = rows.find(r => r.zone === 'champion')?.cardId || null;
  const place = row?.placementNum ? (row.placementNum === 1 ? t('meta.1er') : t('meta.e', { n: row.placementNum })) : null;
  const ctxShort = (entry.tournamentContext || '').replace(/\s*\(\d{4}-\d{2}-\d{2}\)$/, '') || event?.name || '';
  const interdites = row?.interdites || [];
  const priced = hasPrice(sum);
  const fullPrice = priced ? `${sum.unpriced || sum.unknown ? '≥ ' : ''}${euro(sum.price)}` : '—';
  const missCost = priced ? shortageText(sum) : '—';
  const refLabel = PRICE_REF_LABEL[priceRef()] || priceRef();

  const copy = onCopy ?? (() => copyAndOpenWorldDeck(org, entry, notify));
  const toWishes = onWishes ?? (() => worldMissingToWishes(entry, ownedOf, prices, wishlist, notify));
  const copyShopping = async () => {
    try {
      await navigator.clipboard.writeText(shoppingText(rows, sum, `${entry.playerName} — ${entry.legendName}`));
      notify?.(t('meta.liste_d_achat_copiee'), 'success');
    } catch { notify?.(t('valeur.copie_impossible'), 'info'); }
  };
  const open = (id) => {
    if (layout === 'mobile') setPeek(id);
    else onOpenCard?.(id);
  };

  // Planche de deck (plein écran) : « {joueur} ({rang}) · {tournoi} » (PLAN-planche-deck.md § 8)
  const boardTitle = `${entry.playerName}${place ? ` (${place})` : ''} · ${ctxShort}`;
  const boardFooter = `RiftMancer · Riftbound France · ${dateShortFr((entry.fetchedAt || '').slice(0, 10))}`;
  const boardEl = boardOpen && slug ? (
    <DeckBoard open deck={boardDeck} boardId={`world:${slug}`} title={boardTitle} footer={boardFooter}
      ownedOf={ownedOf} onClose={() => setBoardOpen(false)} layout={layout} />
  ) : null;

  const canBudget = priced && sum.missingCost > 0;
  const budgetProps = { entry, sum, ownedOf, prices, org, notify, onOpen: open };
  const zoneRows = (z) => rows.filter(r => r.zone === z);
  const count = (list) => list.reduce((s, r) => s + r.quantity, 0);

  // ─── Téléphone ──────────────────────────────────────────────────────────────
  if (layout === 'mobile') {
    const peekRow = rows.find(r => r.cardId === peek) || null;
    return (
      <div className="dt-m">
        <button type="button" className="wt-back" onClick={onBack}>‹ {backLabel}</button>
        <div className="dt-mhead">
          <span className="dt-cd static" style={{ backgroundImage: `url(${thumbOf(legendId)})` }} />
          <div style={{ minWidth: 0 }}>
            <b>{entry.playerName}</b>
            <span>{shortLegend(entry.legendName || '')}{place ? ` · ${place}` : ''} · {t('collection.cartes_2', { n: sum.total })} · {fullPrice}</span>
          </div>
        </div>
        <div className="dt-mtabs" role="tablist">
          {[['cartes', t('nav.cartes')], ['liste', t('meta.liste')], ...(canBudget ? [['budget', t('meta.budget_2')]] : [])].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{l}</span></button>
          ))}
          {tab === 'cartes' && <OwnedToggle on={owned} onChange={setOwned} />}
        </div>
        <div className="dt-mbody">
          {tab === 'budget' && <BudgetPanel {...budgetProps} />}
          {tab === 'cartes' && VIS_ROWS.map(([zs, label]) => {
            const rs = zs.flatMap(zoneRows);
            if (!rs.length) return null;
            return (
              <div key={zs.join()}>
                <div className="dt-sec">{label()} <b>{count(rs)}</b></div>
                <div className="dt-grid">{rs.map(r => <CardTile key={r.cardId + r.zone} r={r} onOpen={open} owned={owned} showPrice={false} />)}</div>
              </div>
            );
          })}
          {tab === 'liste' && ZONES.map(z => {
            const rs = zoneRows(z);
            if (!rs.length) return null;
            return (
              <div key={z}>
                <div className="dt-lsec">{ZONE_LABEL[z]()}<span>{count(rs)}</span></div>
                {rs.map(r => <ListLine key={r.cardId + r.zone} r={r} onOpen={open} />)}
              </div>
            );
          })}
        </div>
        <DeckOwnershipSummary summary={sum}/><div className="dt-mbar">
          <div><b className="pk">{sum.missing}</b> <small>{t('meta.manquantes_2')}</small><br /><b className="pk">{missCost}</b> <small>{t('decks.a_completer')}</small></div>
          <span className="jp-grow" />
          {slug && <button type="button" className="a-btn ghost sm" onClick={() => setBoardOpen(true)}><span className="a-unskew"><LayoutGrid className="w-4 h-4" aria-hidden="true" /> {navLabelNow('planche')}</span></button>}
          {org && <button type="button" className="a-btn ghost sm" onClick={copy}><span className="a-unskew">{t('collection.copier')}</span></button>}
          {wishlist && <button type="button" className="a-btn pink sm" disabled={!sum.missing} onClick={toWishes}><span className="a-unskew">♥ {t('collection.souhaits')}</span></button>}
        </div>
        {peekRow && (
          <div className="dt-peek" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setPeek(null); } }}>
            <div className="dt-peek-bg" aria-hidden="true" onClick={() => setPeek(null)} />
            <TrapBox label={peekRow.name} style={{ position: 'relative' }}>
              <span className="dt-cd static" style={{ backgroundImage: artOf(peekRow.cardId) }} />
              <div>
                <b>{peekRow.name}</b>
                <span className="jp-mono">×{peekRow.quantity} · {t('meta.j_en_ai', { n: peekRow.owned })}</span>
                {peekRow.missing > 0 && <span className="jp-mono pk">{t('meta.il_manque', { n: peekRow.missing })}</span>}
                <span className="jp-mono gd">{peekRow.unit != null ? t('meta.u', { cost: euro(peekRow.unit) }) : t('collection.sans_prix')}</span>
                <button type="button" className="a-btn ghost sm" onClick={() => setPeek(null)}><span className="a-unskew">{t('collection.fermer')}</span></button>
              </div>
            </TrapBox>
          </div>
        )}
        {boardEl}
      </div>
    );
  }

  // ─── PC : page dédiée ──────────────────────────────────────────────────────
  return (
    <div className="dt-page">
      <div className="dt-crumb">
        <button type="button" className="dt-backbtn" onClick={onBack}>‹ {backLabel}</button>
        <span>{t('nav.tournois')} › {event?.name || ctxShort}</span>
        <span className="jp-grow" />
        <span>{t('meta.source')} <b>Riftbound France</b> · {t('meta.lu_le', { date: dateShortFr((entry.fetchedAt || '').slice(0, 10)) })}</span>
      </div>
      <div className="dt-hero" style={{ '--a': artOf(legendId) }}>
        {legendId && <span className="dt-cd static" style={{ backgroundImage: `url(${thumbOf(legendId)})` }} />}
        {championId && <span className="dt-cd static sm" style={{ backgroundImage: `url(${thumbOf(championId)})` }} />}
        <div className="in">
          <span className="wt-tag gd">{place ? `${place} · ` : ''}{ctxShort}</span>
          <h3>{entry.playerName}</h3>
          <div className="ctx">
            {entry.legendName}
            {event?.set ? ` · ${t('cartes.set_2')} ${event.set}` : ''}
            {' · '}
            <span className={interdites.length ? 'pk' : ''}>
              {interdites.length ? `⚠ ${t('meta.cartes_interdites', { n: interdites.length, list: interdites.join(', ') })}` : t('meta.aucune_carte_interdite')}
            </span>
          </div>
          <div className="acts">
            {org && <button type="button" className="a-btn" onClick={copy}><span className="a-unskew">{t('meta.copier_dans_decks')}</span></button>}
            {wishlist && (
              <button type="button" className="a-btn pink" disabled={!sum.missing} onClick={toWishes}>
                <span className="a-unskew">♥ {t('meta.manquantes_3', { n: sum.missing })}</span>
              </button>
            )}
            <button type="button" className="a-btn ghost" disabled={!sum.missing} onClick={copyShopping}><span className="a-unskew">{t('meta.liste_d_achat')}</span></button>
            {canBudget && (
              <button type="button" className="a-btn ghost" aria-pressed={budgetOpen} onClick={() => setBudgetOpen(!budgetOpen)}><span className="a-unskew">{t('meta.version_budget')}</span></button>
            )}
            {slug && <button type="button" className="a-btn ghost" onClick={() => setBoardOpen(true)}><span className="a-unskew"><LayoutGrid className="w-4 h-4" aria-hidden="true" /> {navLabelNow('planche')}</span></button>}
          </div>
        </div>
        <DeckOwnershipSummary summary={sum}/><div className="dt-stats">
          <div><b>{sum.total}</b><small>{t('collection.cartes')}</small></div>
          <div className="gd"><b>{fullPrice}</b><small>{t('meta.deck_complet')}</small></div>
          <div className={sum.missing ? 'pk' : 'ok'}><b>{sum.missing}</b><small>{t('meta.manquantes_2')}</small></div>
          <div className={sum.missing ? 'pk' : 'ok'}><b>{sum.missing ? missCost : '✓'}</b><small>{t('decks.a_completer')}</small></div>
        </div>
      </div>
      <div className="dt-body">
        <div className="dt-vis wt-scroll">
          {budgetOpen && <BudgetPanel {...budgetProps} />}
          <div className="dt-tools">
            <OwnedToggle on={owned} onChange={setOwned} />
            <span className="jp-grow" />
            <span className="dt-legend">
              {owned
                ? t('meta.grisee_absente_de_ta_collection_cadre', { ref: refLabel })
                : t('meta.il_manque_n_au_dessus_de', { ref: refLabel })}
            </span>
          </div>
          {VIS_ROWS.map(([zs, label]) => {
            const rs = zs.flatMap(zoneRows);
            if (!rs.length) return null;
            return (
              <div key={zs.join()}>
                <div className="dt-sec">{label()} <b>{count(rs)}</b></div>
                <div className="dt-grid">
                  {rs.map(r => <CardTile key={r.cardId + r.zone} r={r} hl={hover === r.cardId} onHover={setHover} onOpen={open} owned={owned} />)}
                </div>
              </div>
            );
          })}
          {sum.unknown > 0 && <p className="dt-legend">{t('meta.cartes_non_reconnues_dans_le_catalogue', { n: sum.unknown })}</p>}
        </div>
        <div className="dt-list">
          <h4>{t('meta.decklist')} <span>{t('collection.cartes_2', { n: sum.total })}</span><span className="jp-grow" /><span className="jp-mono">{t('meta.j_ai_qte_prix')}</span></h4>
          <div className="wt-scroll">
            {ZONES.map(z => {
              const rs = zoneRows(z);
              if (!rs.length) return null;
              return (
                <div key={z}>
                  <div className="dt-lsec">{ZONE_LABEL[z]()}<span>{count(rs)}</span></div>
                  {rs.map(r => <ListLine key={r.cardId + r.zone} r={r} hl={hover === r.cardId} onHover={setHover} onOpen={open} />)}
                </div>
              );
            })}
          </div>
          <div className="dt-foot">
            <div><span>{t('meta.deck_complet_2')}</span><b className="gd">{fullPrice}</b></div>
            <div><span>{sum.missing ? t('meta.il_te_manque_cartes', { n: sum.missing }) : `✓ ${t('meta.complet')}`}</span><b className="pk">{sum.missing ? missCost : ''}</b></div>
            {entry.priceTotal != null && <div className="mu"><span>{t('meta.prix_riftbound_france')}</span><span className="jp-mono">{euro(entry.priceTotal)}</span></div>}
          </div>
        </div>
      </div>
      {boardEl}
    </div>
  );
}
