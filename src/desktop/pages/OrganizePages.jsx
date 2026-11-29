import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Trash2, Undo2, UserPlus, Users, History } from 'lucide-react';
import CardTile from '../../components/collection/CardTile.jsx';
import CardTileAtelier from '../../components/cards/CardTile.jsx';
import CardZoom from '../../components/collection/CardZoom.jsx';
import { groupTiles } from '../../components/organize/OrganizeTab.jsx';
import BinderPages from '../../components/organize/BinderPages.jsx';
import ShelfItem from '../../components/organize/ShelfItem.jsx';
import StoreCardsSheet from '../../components/organize/StoreCardsSheet.jsx';
import BoxFormFields from '../../components/organize/BoxFormFields.jsx';
import { binderPages } from '../../lib/binder.js';
import { boxSummary, groupCopies } from '../../lib/boxes.js';
import useReliquary from '../../components/collection/useReliquary.jsx';
import { displayName } from '../../lib/cardLocale.js';
import FriendsView from '../../components/friends/FriendsView.jsx';
import { usePrices, unitPrice, euro } from '../../lib/prices.js';
import { offerUndo } from '../../lib/undo.js';
import Dialog, { useDialog } from '../../components/common/Dialog.jsx';
import { tx, locale } from '../../lib/i18n.js';

const dateFr = (ts) => new Date(ts).toLocaleDateString(locale());
const GRID = { gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' };

/** Page frame shared by the « Organiser » pages: title, columns, card zoom. */
function Page({ title, sub, children, zoom, setZoom, c }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <header className="flex-shrink-0 px-8 pt-7 pb-4 border-b border-gold-500/15">
        <h1 className="h-title text-[28px] leading-none">{title}</h1>
        {sub && <p className="text-sm text-rift-400 mt-2">{sub}</p>}
      </header>
      <div className="flex-1 min-h-0 flex">{children}</div>
      {zoom && (
        <CardZoom cardId={zoom} stacks={c.collection.stacks} byCard={c.wishlist.byCard}
          onSetWanted={c.wishlist.setWanted} wishlist={c.wishlist} onAddCopy={c.handleAddCopy} onClose={() => setZoom(null)} />
      )}
    </div>
  );
}

// ─── Boxes: the « Étagère » (maquette maquettes/parties/boites.html, design 1) ──
/** Création / modification d'une boîte (nom, type Boîte / Classeur, couleur). */
function BoxDialog({ box, boxes, onClose, onSaved }) {
  const [name, setName] = useState(box?.name || '');
  const [kind, setKind] = useState(box?.kind || 'box');
  const [color, setColor] = useState(box?.color || 'red');
  const save = () => {
    if (!name.trim()) return;
    const fields = { name: name.trim(), kind, color: kind === 'binder' ? color : null };
    const b = boxes.save(box ? { ...box, ...fields } : { ...fields, note: '' });
    onSaved?.(b);
    onClose();
  };
  return (
    <Dialog open onCancel={onClose} onConfirm={save} confirmLabel={box ? tx('Enregistrer') : tx('Créer')}
      title={box ? tx('Modifier le rangement') : tx('Nouvelle boîte')}>
      <BoxFormFields name={name} setName={setName} kind={kind} setKind={setKind} color={color} setColor={setColor} />
    </Dialog>
  );
}

export function BoxesPage({ c }) {
  const { ask } = useDialog();
  const { boxes } = c.org;
  const copies = c.collection.copies;
  const { prices } = usePrices();
  const zoom = useReliquary({ stacks: c.collection.stacks, wishlist: c.wishlist, onAddCopy: c.handleAddCopy, onAddCopies: c.handleAddCopies, onRemoveCopy: c.handleRemoveCopy, onUpdateCard: c.handleUpdateCard, org: c.org, defaultLanguage: c.batchDefaults.language });
  const [openId, setOpenId] = useState(null); // box id, or 'unplaced'
  const [sort, setSort] = useState('num'); // 'num' | 'v'
  const [boxForm, setBoxForm] = useState(null); // null | {} (création) | { box } (édition)
  const [storeOpen, setStoreOpen] = useState(false);
  const nameRef = useRef(null);

  const summary = useMemo(() => boxSummary(copies, boxes.items, prices), [copies, boxes.items, prices]);
  const open = openId && openId !== 'unplaced' ? boxes.byId.get(openId) || null : null;
  const openItem = openId === 'unplaced'
    ? { box: { id: 'unplaced', name: tx('Sans emplacement') }, kind: null, n: summary.unplaced.n, value: summary.unplaced.value, sets: 0, preview: [] }
    : summary.items.find(i => i.box.id === openId) || null;

  // Content of the opened storage: its copies as tiles, sorted
  const binder = useMemo(
    () => (open ? binderPages(copies.filter(x => x.boxId === open.id)) : { pages: [], loose: [] }),
    [open, copies],
  );
  const contentTiles = useMemo(() => {
    if (!openId) return [];
    const cs = openId === 'unplaced' ? summary.unplaced.copies : (binder.pages.length ? binder.loose : copies.filter(x => x.boxId === openId));
    const ts = groupCopies(cs).map(t => ({ ...t, v: prices ? (unitPrice(prices, t.cardData.id) || 0) * t.n : 0 }));
    return sort === 'v' ? [...ts].sort((a, b) => b.v - a.v) : ts;
  }, [openId, summary, binder, copies, prices, sort]);

  const openCard = useCallback((id) => {
    const i = contentTiles.findIndex(t => t.cardData.id === id);
    if (i < 0) { zoom.open(id); return; }
    const list = contentTiles.slice(Math.max(0, i - 30), i + 31).map(t => t.cardData.id);
    zoom.open(id, { list });
  }, [contentTiles, zoom]);

  const removeOpen = async () => {
    if (!open) return;
    if (!(await ask({ title: tx('Supprimer « {name} » ?', { name: open.name }), message: tx('Ses cartes redeviennent « sans emplacement ».'), confirmLabel: tx('Supprimer'), destructive: true }))) return;
    c.collection.clearLocation('boxId', open.id);
    boxes.remove(open.id);
    setOpenId(null);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <header className="flex-shrink-0 px-8 pt-7 pb-4 border-b border-gold-500/15 flex items-center gap-4">
        <h1 className="h-title text-[26px] leading-none flex items-baseline gap-3">{tx('Boîtes')}
          <small className="font-body text-[13px] font-normal text-rift-400">
            {tx('{n} rangements · {m} exemplaires sans emplacement', { n: boxes.items.length, m: summary.unplaced.n })}
          </small>
        </h1>
        <span className="flex-1" />
        <button type="button" className="btn-primary h-9 px-4 text-sm" onClick={() => setBoxForm({})}>＋ {tx('Nouvelle boîte')}</button>
      </header>
      <div className="shelfp flex-1 min-h-0 overflow-y-auto" data-help="boxes.shelf">
        <div className="shelfwall">
          {summary.items.map(it => (
            <ShelfItem key={it.box.id} item={it} open={openId === it.box.id}
              onOpen={() => setOpenId(openId === it.box.id ? null : it.box.id)} />
          ))}
          <ShelfItem unplaced open={openId === 'unplaced'}
            item={{ box: { id: 'unplaced', name: tx('Sans emplacement') }, kind: null, n: summary.unplaced.n, value: summary.unplaced.value, sets: 0, preview: [] }}
            onOpen={() => setOpenId(openId === 'unplaced' ? null : 'unplaced')} />
          <div className="bxnew" role="button" tabIndex={0} onClick={() => setBoxForm({})}
            onKeyDown={(e) => { if (e.key === 'Enter') setBoxForm({}); }}>
            <div><div style={{ fontSize: 28 }}>＋</div>{tx('Nouvelle boîte')}<br /><small>{tx('ex. Classeur rouge')}</small></div>
          </div>
        </div>
        {summary.items.length === 0 && summary.unplaced.n === 0 && (
          <div className="content"><p className="py-10 text-center text-rift-400">{tx('Aucune boîte. Crée-en une pour ranger tes cartes.')}</p></div>
        )}
        {openItem && (
          <div className="content">
            <div className="cbar">
              {open ? (
                <input ref={nameRef} className="name" value={open.name} aria-label={tx('Nom de la boîte')}
                  onChange={e => boxes.save({ ...open, name: e.target.value })} />
              ) : (
                <h3 className="cempty" style={{ margin: 0 }}>{tx('Sans emplacement')}</h3>
              )}
              <span className="chipg">{openItem.n} {tx('exemplaires')} · {euro(openItem.value)}</span>
              <span className="grow" />
              {open && (
                <>
                  <select className="sel" value={sort} onChange={e => setSort(e.target.value)} aria-label={tx('Trier')}>
                    <option value="num">{tx('Extension et numéro')}</option>
                    <option value="v">{tx('Valeur')}</option>
                  </select>
                  <button type="button" className="btn" onClick={() => nameRef.current?.focus()}>{tx('Renommer')}</button>
                  <button type="button" className="btn" onClick={() => setBoxForm({ box: open })}>{tx('Type / couleur')}</button>
                  <button type="button" className="btn w" onClick={removeOpen}><Trash2 className="w-3.5 h-3.5" /> {tx('Supprimer la boîte')}</button>
                </>
              )}
              {!open && (
                <button type="button" className="btn" data-help="boxes.store" onClick={() => setStoreOpen(true)}>＋ {tx('Ranger des cartes ici')}</button>
              )}
            </div>
            <p className="hint">{tx('Tu peux aussi ranger depuis le zoom d’une carte (Ma collection → emplacement) ou avec « Ranger dans » au Scanner.')}</p>
            {open && openItem.kind === 'binder' && binder.pages.length > 0 && (
              <>
                <BinderPages pages={binder.pages} onOpen={openCard} />
                {contentTiles.length > 0 && <h3 className="font-display text-[15px] font-bold text-gold-400 pt-3 mb-2">{tx('Sans page')}</h3>}
              </>
            )}
            <div className="cgrid">
              {contentTiles.map(t => (
                <div key={t.cardData.id}>
                  <CardTileAtelier card={t.cardData} name={displayName(t.cardData)} owned={t.n} label={false} width={110} onOpen={openCard} />
                  <div className="nm" title={displayName(t.cardData)}>{displayName(t.cardData)}</div>
                </div>
              ))}
            </div>
            {contentTiles.length === 0 && <p className="py-10 text-center text-rift-500">{tx('Rangement vide.')}</p>}
          </div>
        )}
      </div>
      {zoom.element}
      {boxForm && <BoxDialog box={boxForm.box || null} boxes={boxes} onClose={() => setBoxForm(null)}
        onSaved={(b) => setOpenId(b.id)} />}
      {storeOpen && open && (
        <StoreCardsSheet open box={open} copies={copies} collection={c.collection} notify={c.showNotification}
          onClose={() => setStoreOpen(false)} />
      )}
    </div>
  );
}

// ─── Loans: who has what on the left, people and history on the right ──────
export function LoansPage({ c }) {
  const { people, loans, decks } = c.org;
  const copies = c.collection.copies;
  const [zoom, setZoom] = useState(null);
  const [newName, setNewName] = useState('');
  const active = loans.items.filter(l => !l.returnedAt).sort((a, b) => b.startedAt - a.startedAt);
  const history = loans.items.filter(l => l.returnedAt).sort((a, b) => b.returnedAt - a.returnedAt).slice(0, 40);
  const lentByLoan = useMemo(() => {
    const m = new Map();
    for (const x of copies) if (x.loanId) m.set(x.loanId, [...(m.get(x.loanId) || []), x]);
    return m;
  }, [copies]);
  const byPerson = new Map();
  for (const l of active) byPerson.set(l.personId, [...(byPerson.get(l.personId) || []), l]);
  const giveBack = (loan) => { c.collection.clearLocation('loanId', loan.id); loans.save({ ...loan, returnedAt: Date.now() }); };
  const lentTotal = active.reduce((n, l) => n + (lentByLoan.get(l.id)?.length || 0), 0);

  return (
    <Page title={tx('Prêts')} sub={tx('{lentTotal} carte{v1} prêtée{v2} en ce moment', { lentTotal, v1: lentTotal > 1 ? 's' : '', v2: lentTotal > 1 ? 's' : '' })} zoom={zoom} setZoom={setZoom} c={c}>
      <section className="flex-1 min-w-0 overflow-y-auto px-8 py-6 space-y-5">
        <p className="text-sm text-rift-400">{tx('Pour prêter des cartes : Collection → Tableau → colonne « Emplacement » → « Prêter ». Pour prêter un deck entier : ouvrez le deck → « Prêter le deck ».')}</p>
        {byPerson.size === 0 && <p className="py-16 text-center text-rift-500">{tx('Aucun prêt en cours.')}</p>}
        {[...byPerson].map(([pid, list]) => {
          const person = people.byId.get(pid);
          const total = list.reduce((n, l) => n + (lentByLoan.get(l.id)?.length || 0), 0);
          return (
            <div key={pid} className="panel p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-gold-400">{person?.name || tx('Personne supprimée')} <span className="font-body text-sm font-normal text-rift-400">· {total} {tx('carte')}{total > 1 ? 's' : ''}</span></h2>
              {list.map(l => (
                <div key={l.id} className="space-y-2">
                  <div className="flex items-center gap-3 text-sm text-rift-300">
                    <span className="mr-auto">{l.deckId && <strong className="text-sky-300">{tx('Deck «')} {decks.byId.get(l.deckId)?.name || tx('supprimé')} » · </strong>}{tx('prêté le')} {dateFr(l.startedAt)}</span>
                    <button onClick={() => giveBack(l)} className="btn-secondary h-9 px-4 text-sm !text-[#7fd6a4]"><Undo2 className="w-4 h-4" /> {tx('Rendu')}</button>
                  </div>
                  <div className="grid gap-3" style={GRID}>
                    {groupTiles(lentByLoan.get(l.id) || []).map(t => <CardTile key={t.cardData.id} cardData={t.cardData} badge={t.n} onOpen={setZoom} />)}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </section>
      <aside className="w-[380px] flex-shrink-0 border-l border-rift-600/40 overflow-y-auto p-5 space-y-6">
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-gold-400 flex items-center gap-2"><Users className="w-5 h-5" /> {tx('Personnes')}</h2>
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (newName.trim()) { people.save({ name: newName.trim(), note: '' }); setNewName(''); } }}>
            <input value={newName} onChange={e => setNewName(e.target.value)} placeholder={tx('Ajouter une personne')} className="input-field h-10 flex-1" />
            <button aria-label={tx('Ajouter')} disabled={!newName.trim()} className="btn-secondary h-10 px-3" title={tx('Ajouter')}><UserPlus className="w-4 h-4" /></button>
          </form>
          {people.items.map(p => {
            const busy = active.some(l => l.personId === p.id);
            return (
              <div key={p.id} className="flex items-center gap-2 h-10 px-3 bg-rift-800/50 border border-rift-600/40">
                <input value={p.name} onChange={e => people.save({ ...p, name: e.target.value })} aria-label={tx('Nom')} className="flex-1 bg-transparent text-rift-100 focus:outline-none" />
                <button disabled={busy} title={busy ? tx('A encore des cartes prêtées') : tx('Supprimer')} aria-label={`Supprimer ${p.name}`}
                  onClick={() => { people.remove(p.id); offerUndo({ message: tx('{name} retiré(e) de la liste', { name: p.name }), run: () => people.save(p) }); }}
                  className="text-rift-500 hover:text-[#ff8a80] disabled:opacity-30"><Trash2 className="w-4 h-4" /></button>
              </div>
            );
          })}
        </section>
        {history.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-display text-lg font-bold text-gold-400 flex items-center gap-2"><History className="w-5 h-5" /> {tx('Historique')}</h2>
            {history.map(l => (
              <p key={l.id} className="text-sm text-rift-300 border-b border-rift-700/60 pb-2">
                <strong className="text-rift-100">{people.byId.get(l.personId)?.name || '—'}</strong>
                {l.deckId ? tx(' · deck « {v0} »', { v0: decks.byId.get(l.deckId)?.name || tx('supprimé') }) : ''} · {l.cardIds?.length || 0} {tx('carte')}{(l.cardIds?.length || 0) > 1 ? 's' : ''}
                <span className="block text-xs text-rift-500">{tx('du')} {dateFr(l.startedAt)} {tx('au')} {dateFr(l.returnedAt)}</span>
              </p>
            ))}
          </section>
        )}
      </aside>
    </Page>
  );
}

// ─── Trades: doubles on the left, recorded trades on the right ─────────────
export function TradesPage({ c }) {
  const [zoom, setZoom] = useState(null);
  return (
    <Page title={tx('Échanges et amis')} sub={tx('Les listes de vos amis, les échanges possibles et l’historique')} zoom={zoom} setZoom={setZoom} c={c}>
      <div className="flex-1 min-w-0 flex flex-col pt-4">
        <FriendsView scannedCards={c.scannedCards} collection={c.collection} org={c.org} wishlist={c.wishlist}
          defaultLanguage={c.batchDefaults.language} onOpen={setZoom} notify={c.showNotification} wide />
      </div>
    </Page>
  );
}
