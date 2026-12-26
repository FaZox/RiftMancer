import React, { useRef, useState } from 'react';
import { ArrowLeftRight, Hand, Trash2, Undo2, UserPlus, X } from 'lucide-react';

import BorrowForm from './BorrowForm.jsx';
import { DAY, EMPTY_CALC, TradeProposal, itemsOf, useLoansBoard } from './LoansBoard.jsx';
import { Trades, Doubles } from '../collection/TradesView.jsx';
import EmptyState from '../common/EmptyState.jsx';
import Sheet from '../common/Sheet.jsx';
import { Calculator, sourceDate, useListFiles } from '../friends/FriendsView.jsx';
import { useBackHandler } from '../../lib/backButton.js';
import { dayLabel, isBorrow, loanSize } from '../../lib/bourse.js';
import { displayName } from '../../lib/cardLocale.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { count, readKeep } from '../../lib/friendLists.js';
import { locale, t } from '../../lib/i18n.js';
import { fullImageSrc, handleImageError, thumbSrc } from '../../lib/nativeAssets.js';
import { estimateText, euro, unitPrice, usePrices } from '../../lib/prices.js';
import { offerUndo } from '../../lib/undo.js';
import '../../styles/collection-echanges.css';

const LATE_DAYS = 30; // un prêt sans date de retour est « en retard » après 30 jours
const dateOf = (ts) => new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'long' });
const initial = (name) => (name || '?').slice(0, 1).toUpperCase();
const daysSince = (ts) => Math.max(0, Math.floor((Date.now() - ts) / DAY));

/** Jours de retard d'un prêt ou d'un emprunt (0 : à l'heure). */
function lateDays(loan) {
  const due = loan.dueAt || (isBorrow(loan) ? null : loan.startedAt + LATE_DAYS * DAY);
  return due && due < Date.now() ? Math.max(1, daysSince(due)) : 0;
}

function Gem({ value, label, tone = '' }) {
  return <span className={`bl-hex ${tone}`}><b>{value}</b><small>{label}</small></span>;
}
const Ava = ({ name, tone = '' }) => <span className={`xr-ava ${tone}`} aria-hidden="true"><b>{initial(name)}</b></span>;

/** Des cartes entières, avec leur nombre, leur nom et leur prix. */
function Cards({ items, prices, onOpen, max = 12, small = false }) {
  const m = getMatcher();
  const ids = items.map(i => i.cardId);
  if (!items.length) return <p className="xr-none">{t('echanges.aucune_carte')}</p>;
  return (
    <div className={`xr-cards ${small ? 'small' : ''}`}>
      {items.slice(0, max).map(({ cardId, quantity }) => {
        const card = m.getCardData(cardId);
        if (!card) return null;
        const name = displayName(card);
        const price = unitPrice(prices, cardId);
        return (
          <button key={cardId} type="button" title={name} aria-label={name} onClick={() => onOpen(cardId, ids)}>
            <span className="bm-img"><img src={thumbSrc(cardId)} alt="" loading="lazy" onError={e => handleImageError(e, cardId)} />{quantity > 1 && <em>{quantity}</em>}</span>
            {!small && <><b>{name}</b>{price != null && <small>{euro(price)}</small>}</>}
          </button>
        );
      })}
      {items.length > max && <span className="xr-more">+ {items.length - max}</span>}
    </div>
  );
}

const worth = (prices, items) => items.reduce((s, i) => s + (unitPrice(prices, i.cardId) || 0) * i.quantity, 0);

/**
 * Prêts et échanges, PC et téléphone (`mobile`) : un résumé en tête, puis une vitrine par
 * prêt, par emprunt et par échange possible. Les outils (nouvel échange, emprunt, personnes,
 * ma liste, historique) s'ouvrent en panneau sur PC, en plein écran sur téléphone.
 */
export default function ExchangeRoom({ collection, org, scannedCards, wishlist, defaultLanguage, onOpen, notify, mobile = false }) {
  const { people, decks } = org;
  const { prices } = usePrices();
  const [keep, setKeep] = useState(readKeep);
  const files = useListFiles({ org, scannedCards, wishlist, keep, notify });
  const b = useLoansBoard({ org, collection, scannedCards, wishlist, keep, ver: files.ver, prices });
  const [view, setView] = useState(null); // { kind: 'calc' | 'borrow' | 'history' | 'people' | 'list', … }
  const [calc, setCalc] = useState(EMPTY_CALC);
  const [newName, setNewName] = useState('');
  const fileRef = useRef(null);
  const close = () => setView(null);
  useBackHandler(mobile && !!view, () => { close(); return true; });

  const openCalc = (next) => { setCalc({ ...EMPTY_CALC, ...next }); setView({ kind: 'calc' }); };
  const importFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await files.importFile(file);
  };

  const cardsOf = (l) => (isBorrow(l) ? l.items || [] : itemsOf(b.lentByLoan.get(l.id) || []));
  const loans = [...b.lentOut, ...b.borrows].sort((x, y) => lateDays(y) - lateDays(x));
  const late = loans.filter(lateDays);
  const deals = b.withMatch.length + b.pending.length;
  const first = loans.find(l => cardsOf(l).length);
  const star = first ? { id: cardsOf(first)[0].cardId, tag: t('echanges.ruban', { place: isBorrow(first) ? t('echanges.a_name', { name: b.nameOf(first.personId) }) : t('echanges.chez_name', { name: b.nameOf(first.personId) }), days: t('echanges.jours', { n: daysSince(first.startedAt) }) }) }
    : b.withMatch[0] ? { id: (b.withMatch[0].m.forMe[0] || b.withMatch[0].m.forThem[0]).cardId, tag: t('echanges.possible') } : null;
  const news = [
    late.length > 0 && (late.length === 1
      ? (isBorrow(late[0]) ? t('echanges.tu_dois_rendre', { name: b.nameOf(late[0].personId) }) : t('echanges.a_depasse', { name: b.nameOf(late[0].personId) }))
      : t('echanges.retours_en_retard', { n: late.length })),
    b.withMatch[0]?.m.forMe.length > 0 && t('echanges.a_des_cartes_que_tu_cherches', { name: b.withMatch[0].src.name || t('echanges.ami'), n: count(b.withMatch[0].m.forMe) }),
  ];
  const personState = (p) => {
    const mine = loans.filter(l => l.personId === p.id);
    if (mine.some(lateDays)) return ['bad', t('echanges.en_retard')];
    const deal = b.withMatch.find(r => r.src.personId === p.id);
    if (deal) return ['ok', t('echanges.n_possibles', { n: count(deal.m.forMe) + count(deal.m.forThem) })];
    const here = mine.filter(isBorrow).reduce((n, l) => n + loanSize(l), 0);
    if (here) return ['', t('echanges.n_chez_toi', { n: here })];
    const there = mine.reduce((n, l) => n + cardsOf(l).reduce((k, i) => k + i.quantity, 0), 0);
    return ['', there ? t('echanges.n_chez_lui', { n: there }) : t('echanges.rien_en_cours')];
  };

  const loanPanel = (l) => {
    const borrowed = isBorrow(l);
    const name = b.nameOf(l.personId);
    const items = cardsOf(l);
    const delay = lateDays(l);
    const total = items.reduce((n, i) => n + i.quantity, 0);
    const value = worth(prices, items);
    return (
      <section key={l.id} className={`xr-panel ${delay ? 'late' : ''}`}>
        <header>
          <Ava name={name} tone={delay ? 'bad' : ''} />
          <div className="bl-who">
            <h2>{borrowed ? t('echanges.a_name', { name }) : t('echanges.chez_name', { name })}</h2>
            {mobile && delay > 0 && <p className="xr-due">{t('echanges.en_retard_de', { n: delay })}</p>}
            <p>{[t('echanges.n_cartes', { n: total }), value > 0 && euro(value),
              borrowed && l.dueAt ? t('collection.a_rendre_le', { date: dayLabel(l.dueAt) }) : borrowed ? t('echanges.empruntees_le', { date: dateOf(l.startedAt) }) : t('echanges.pretees_le', { date: dateOf(l.startedAt) }),
              l.deckId && t('echanges.pour_le_deck', { name: decks.byId.get(l.deckId)?.name || t('echanges.supprime') })].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="xr-acts">
            {!mobile && delay > 0 && <span className="xr-late">{t('echanges.en_retard_de', { n: delay })}</span>}
            <button type="button" className="btn-secondary back" onClick={() => b.giveBack(l)}><Undo2 className="w-4 h-4" /> {borrowed ? t('echanges.j_ai_tout_rendu') : t('echanges.tout_est_rendu')}</button>
            {items.length > 0 && <button type="button" className="btn-secondary" onClick={() => openCalc(borrowed ? b.iKeep(l) : b.theyKeep(l))}>{borrowed ? t('echanges.je_les_garde') : t('echanges.les_garde_2', { name })}</button>}
            <button type="button" className="btn-ghost xr-del" aria-label={t('collection.supprimer')} title={t('echanges.note_par_erreur')} onClick={() => b.deleteLoan(l)}><Trash2 className="w-4 h-4" /></button>
          </div>
        </header>
        <Cards items={items} prices={prices} onOpen={onOpen} />
      </section>
    );
  };

  /** Deux côtés et la balance au milieu : échange possible ou échange enregistré. */
  const dealBody = (give, get) => {
    const a = worth(prices, give), z = worth(prices, get);
    const gap = Math.abs(a - z);
    const even = gap <= Math.max(1, Math.max(a, z) * 0.1);
    return (
      <div className="xr-deal">
        <div className="give"><h3>{t('echanges.tu_donnes')}</h3><Cards items={give} prices={prices} onOpen={onOpen} max={mobile ? 4 : 6} small={mobile} /></div>
        <span className={`xr-scale ${even ? 'ok' : ''}`}><b>{even ? t('echanges.equilibre') : a > z ? t('echanges.tu_donnes_plus') : t('echanges.tu_recois_plus')}</b><small>{t('echanges.ecart', { v: euro(gap) })}</small></span>
        <div><h3>{t('echanges.tu_recois_2')}</h3><Cards items={get} prices={prices} onOpen={onOpen} max={mobile ? 4 : 6} small={mobile} /></div>
      </div>
    );
  };

  const titles = { calc: t('collection.echange'), borrow: t('echanges.on_me_prete_des_cartes_2'), history: t('matchs.historique'), people: t('nav.personnes'), list: t('echanges.ma_liste') };
  const tool = view && (
    <div className="xr-tool">
      {view.kind === 'calc' && (
        <Calculator calc={calc} setCalc={setCalc} scannedCards={scannedCards} collection={collection} org={org} onOpen={onOpen} embedded
          onSaved={() => { close(); setCalc(EMPTY_CALC); notify?.(t('echanges.echange_enregistre_appliquez_le_quand_il'), 'success'); }} />
      )}
      {view.kind === 'borrow' && (
        <BorrowForm key={JSON.stringify(view.initial || null)} org={org} copies={collection.copies} initial={view.initial || null} title={null} className=""
          onSaved={() => { close(); notify?.(t('echanges.emprunt_enregistre'), 'success'); }} />
      )}
      {view.kind === 'history' && (
        <>
          <Trades key={view.tradeId || 'list'} scannedCards={scannedCards} collection={collection} org={org} defaultLanguage={defaultLanguage} onOpen={onOpen} initialOpenId={view.tradeId || null} hideCreate />
          <h3 className="xr-h">{t('echanges.prets_et_emprunts_rendus')}</h3>
          {!b.history.length && <p className="xr-none">{t('echanges.rien_pour_l_instant')}</p>}
          {b.history.map(l => (
            <div key={l.id} className="xr-line">
              <Ava name={b.nameOf(l.personId)} />
              <p><b>{b.nameOf(l.personId)}</b><small>{[isBorrow(l) && t('echanges.emprunte'), t('echanges.n_cartes', { n: loanSize(l) }), `${dateOf(l.startedAt)} → ${dateOf(l.returnedAt)}`, l.closedBy === 'trade' && t('echanges.devenu_un_echange')].filter(Boolean).join(' · ')}</small></p>
              <button type="button" className="btn-ghost" aria-label={t('collection.supprimer')} onClick={() => b.deleteLoan(l)}><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </>
      )}
      {view.kind === 'people' && (
        <>
          <form className="xr-add" onSubmit={e => { e.preventDefault(); if (newName.trim()) { people.save({ name: newName.trim(), note: '' }); setNewName(''); } }}>
            <input className="input-field" value={newName} onChange={e => setNewName(e.target.value)} placeholder={t('echanges.ajouter_une_personne')} aria-label={t('echanges.ajouter_une_personne')} />
            <button className="btn-secondary" aria-label={t('collection.ajouter')} disabled={!newName.trim()}><UserPlus className="w-4 h-4" /></button>
          </form>
          {people.items.map(p => {
            const busy = b.active.some(l => l.personId === p.id);
            return (
              <div key={p.id} className="xr-line">
                <Ava name={p.name} />
                <p><input className="input-field" value={p.name} onChange={e => people.save({ ...p, name: e.target.value })} aria-label={t('cartes.nom')} /><small>{personState(p)[1]}</small></p>
                <button type="button" className="btn-ghost" disabled={busy} title={busy ? t('echanges.a_encore_des_cartes_pretees') : t('collection.supprimer')} aria-label={`${t('collection.supprimer')} ${p.name}`}
                  onClick={() => { people.remove(p.id); offerUndo({ message: t('echanges.retire_e_de_la_liste', { name: p.name }), run: () => people.save(p) }); }}><Trash2 className="w-4 h-4" /></button>
              </div>
            );
          })}
        </>
      )}
      {view.kind === 'list' && (
        <>
          <label className="xr-label">{t('echanges.mon_nom_dans_la_liste')}
            <input className="input-field" value={files.name} onChange={e => files.setName(e.target.value.slice(0, 40))} placeholder={t('echanges.votre_prenom')} />
          </label>
          <button type="button" className="btn-secondary" onClick={files.exportList}>{t('echanges.exporter_ma_liste')}</button>
          <p className="xr-none">{t('echanges.votre_liste_contient_vos_doubles_et')}</p>
          <Doubles scannedCards={scannedCards} onOpen={onOpen} onThreshold={setKeep} />
        </>
      )}
    </div>
  );

  if (mobile && tool) {
    return (
      <div className="xr mob">
        <header className="xr-toolbar"><h2>{titles[view.kind]}</h2><button type="button" className="btn-ghost" aria-label={t('collection.fermer')} onClick={close}><X /></button></header>
        {tool}
      </div>
    );
  }

  return (
    <div className={`xr ${mobile ? 'mob' : ''}`}>
      <input ref={fileRef} type="file" accept=".json,.rmsceau,application/json" hidden onChange={importFile} />
      <section className="xr-hero">
        {star && !mobile && (
          <button type="button" className="xr-star" onClick={() => onOpen(star.id)} aria-label={displayName(getMatcher().getCardData(star.id) || { id: star.id })}>
            <img src={fullImageSrc(star.id)} alt="" onError={e => handleImageError(e, star.id)} /><span>{star.tag}</span>
          </button>
        )}
        <div className="xr-sum">
          {!mobile && <p className="xr-eye">{t('echanges.prets_et_echanges')}</p>}
          <h1>{b.lentCount ? t('echanges.cartes_chez_tes_amis', { n: b.lentCount }) : t('echanges.toutes_tes_cartes_sont_la')}</h1>
          {news.some(Boolean) && <p className="xr-news">{news[0] && <em>{news[0]}</em>} {news[1]}</p>}
          <div className="bl-kpis">
            <Gem value={b.lentCount} label={t('echanges.pretees', { n: b.lentCount })} />
            <Gem value={b.borrowCount} label={t('echanges.empruntees', { n: b.borrowCount })} />
            <Gem value={late.length} label={t('echanges.en_retard_2')} tone={late.length ? 'bad' : ''} />
            <Gem value={deals} label={t('echanges.possibles', { n: deals })} tone="ok" />
            {!mobile && b.lentValue?.priced > 0 && <Gem value={estimateText(b.lentValue)} label={t('echanges.pretes')} />}
          </div>
        </div>
        <div className="xr-people">
          <header><h3>{t('nav.personnes')}</h3><button type="button" className="btn-ghost" onClick={() => setView({ kind: 'people' })}>{t('echanges.gerer')}</button></header>
          <div>
            {people.items.slice(0, mobile ? 4 : 5).map(p => {
              const [tone, text] = personState(p);
              return <span key={p.id} className="xr-who"><Ava name={p.name} tone={tone} /><b>{p.name}</b><small className={tone}>{text}</small></span>;
            })}
            {!people.items.length && <p className="xr-none">{t('echanges.ajoute_tes_amis')}</p>}
          </div>
          <div className="xr-acts">
            <button type="button" className="btn-primary" onClick={() => openCalc({})}>{t('collection.nouvel_echange')}</button>
            <button type="button" className="btn-secondary" onClick={() => setView({ kind: 'borrow', initial: null })}>{t('echanges.j_emprunte')}</button>
            <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>{t('echanges.importer_un_sceau')}</button>
            <button type="button" className="btn-ghost" onClick={() => setView({ kind: 'list' })}>{t('echanges.ma_liste')}</button>
            <button type="button" className="btn-ghost" onClick={() => setView({ kind: 'history' })}>{t('matchs.historique')}</button>
          </div>
        </div>
      </section>

      {loans.map(loanPanel)}

      {b.pending.map(tr => (
        <section key={tr.id} className="xr-panel">
          <header>
            <Ava name={tr.personId ? b.nameOf(tr.personId) : ''} />
            <div className="bl-who"><h2>{t('echanges.echange_avec', { name: tr.personId ? b.nameOf(tr.personId) : t('collection.sans_nom') })}</h2><p>{t('echanges.enregistre_a_appliquer')}</p></div>
            <div className="xr-acts"><button type="button" className="btn-secondary" onClick={() => setView({ kind: 'history', tradeId: tr.id })}>{t('echanges.ouvrir_et_appliquer')}</button></div>
          </header>
          {dealBody(tr.given || [], tr.received || [])}
        </section>
      ))}

      {b.withMatch.map(({ src, m }) => {
        const name = src.name || t('echanges.ami');
        return (
          <section key={`${src.kind}:${src.id}`} className="xr-panel">
            <header>
              <Ava name={name} tone="ok" />
              <div className="bl-who"><h2>{t('echanges.echange_possible_avec', { name })}</h2><p>{t('echanges.vos_doubles_correspondent')} · {sourceDate(src)}</p></div>
              <div className="xr-acts">
                {m.forMe.length > 0 && <button type="button" className="btn-ghost" onClick={() => setView({ kind: 'borrow', initial: { personId: src.personId, name: src.name, items: m.forMe } })}><Hand className="w-4 h-4" /> {t('echanges.juste_emprunter')}</button>}
                <button type="button" className="btn-secondary" onClick={() => openCalc({ personId: b.personFor(src), given: m.forThem, received: m.forMe })}><ArrowLeftRight className="w-4 h-4" /> {t('echanges.preparer_l_echange')}</button>
              </div>
            </header>
            {dealBody(m.forThem, m.forMe)}
            <TradeProposal source={src} matches={m} />
          </section>
        );
      })}

      {!loans.length && !deals && <EmptyState icon={ArrowLeftRight} title={t('echanges.aucun_echange_en_cours')} hint={t('echanges.importez_le_sceau_ou_la_liste')} actionLabel={t('echanges.importer_un_sceau')} onAction={() => fileRef.current?.click()} />}
      {b.noMatch.length > 0 && <p className="xr-none">{t('echanges.rien_a_echanger_pour_l_instant', { names: b.noMatch.map(r => r.src.name || t('echanges.ami')).join(', ') })}</p>}
      <p className="xr-none">{t('echanges.pour_preter_fiche_d_une_carte')}</p>

      {!mobile && tool && <Sheet open wide title={titles[view.kind]} onClose={close}>{tool}</Sheet>}
    </div>
  );
}
