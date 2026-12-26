import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Package, Pencil, Search } from 'lucide-react';

import { BinderCover } from './BinderObject.jsx';
import BoxEditor from './BoxEditor.jsx';
import BoxLibrary, { Hex } from './BoxLibrary.jsx';
import BoxMosaic from './BoxMosaic.jsx';
import OpenBinder from './OpenBinder.jsx';
import StoreCards from './StoreCards.jsx';
import { useDialog } from '../common/Dialog.jsx';
import EmptyState from '../common/EmptyState.jsx';
import { useBackHandler } from '../../lib/backButton.js';
import { binderBook } from '../../lib/binder.js';
import { boxSummary, cardMatches, groupCopies, moveCopies } from '../../lib/boxes.js';
import { displayName } from '../../lib/cardLocale.js';
import { onRequest, requestOpen, takeRequest } from '../../lib/navRequest.js';
import { estimateText, unitPrice, usePrices } from '../../lib/prices.js';
import { setPrefs } from '../../lib/uiPrefs.js';
import { offerUndo } from '../../lib/undo.js';
import { t } from '../../lib/i18n.js';

const LOOSE = 'unplaced';

/** Le contenu d'un rangement : mosaïque, ou classeur ouvert si des pages ont été scannées. */
function Content({ item, boxes, copies, collection, prices, mobile, startQuery, onBack, onOpen, onEdit, onStore, onScan }) {
  const { box } = item;
  const loose = box.id === LOOSE;
  const inside = useMemo(() => (loose ? item.copies : copies.filter(c => !c.deleted && c.boxId === box.id)), [loose, item, copies, box.id]);
  const book = useMemo(() => (loose ? null : binderBook(box, inside)), [loose, box, inside]);
  // l'ordre d'un classeur ne se devine pas : le classeur ouvert n'existe qu'après un scan de page
  const canOpen = !!book?.placed;
  const [view, setView] = useState(canOpen ? 'book' : 'mosaic');
  const [query, setQuery] = useState(startQuery);
  const [sort, setSort] = useState('v'); // 'v' valeur | 'num' extension et numéro
  const [picked, setPicked] = useState(null); // Set de cartes cochées, ou null
  const open = canOpen && view === 'book';

  const tiles = useMemo(() => {
    const slots = new Map();
    for (const c of inside) if (c.binderPage > 0) slots.set(c.cardId, [...(slots.get(c.cardId) || []), [c.binderPage, c.binderSlot]]);
    const list = groupCopies(inside).map(g => ({ ...g, slots: slots.get(g.cardData.id), v: prices ? g.copies.reduce((n, c) => n + (unitPrice(prices, c.cardId, !!c.foil, undefined, !!c.promo) || 0), 0) : 0 }));
    return sort === 'v' ? list.sort((a, b) => b.v - a.v) : list;
  }, [inside, prices, sort]);
  const shown = useMemo(() => tiles.filter(g => cardMatches(g.cardData, query, displayName(g.cardData))), [tiles, query]);
  const found = useMemo(() => (query.trim().length > 1 ? (d) => cardMatches(d, query, displayName(d)) : null), [query]);

  const openCard = (id) => {
    const ids = open ? [...new Set(book.pages.flatMap(p => p.cells.map(c => c.copies[0]?.cardId).filter(Boolean)))] : shown.map(g => g.cardData.id);
    const i = Math.max(0, ids.indexOf(id));
    onOpen(id, ids.slice(Math.max(0, i - 30), i + 31));
  };
  const move = (to) => {
    const ids = tiles.filter(g => picked.has(g.cardData.id)).flatMap(g => g.ids);
    const target = boxes.byId.get(to);
    const undo = moveCopies(collection, copies, ids, to || null);
    offerUndo({ message: target ? t('boites.exemplaire_s_range_s_dans', { n: ids.length, name: target.name }) : t('boites.sorties', { n: ids.length }), run: undo });
    setPicked(null);
  };

  const search = (
    <label className="bl-find">
      <Search className="w-4 h-4" aria-hidden="true" />
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('boites.chercher_ici')} aria-label={t('boites.chercher_ici')} spellCheck={false} />
    </label>
  );
  const edit = <button type="button" className="btn-ghost br-edit" onClick={onEdit} aria-label={t('boites.modifier')}>{mobile ? <Pencil className="w-5 h-5" /> : t('boites.modifier')}</button>;

  return (
    <div className={`bx-room ${open ? 'wood' : ''}`}>
      <header className="br-head">
        <button type="button" className="btn-secondary br-back" onClick={onBack}><ChevronLeft size={17} /> {t('boites.etagere')}</button>
        {!loose && !open && <BinderCover box={box} kind={item.kind} named={false} className="br-cover" />}
        <div className="br-name">
          <h1>{box.name}</h1>
          <p>{open ? (book.loose.length ? t('boites.sans_page_n', { n: book.loose.length }) : t('boites.tout_a_sa_place')) : box.brand || (loose ? t('boites.sans_rangement') : item.kind === 'binder' ? t('boites.classeur') : t('boites.boite'))}</p>
        </div>
        {!open && (
          <div className="bl-kpis">
            <Hex value={item.n} label={t('collection.cartes')} />
            <Hex value={estimateText(item)} label={t('boites.valeur')} tone="ok" />
            {!mobile && <Hex value={tiles.length} label={t('boites.differentes')} />}
          </div>
        )}
        {!loose && mobile && edit}
        <div className="br-acts">
          {open && !mobile && search}
          {canOpen && (
            <div className="br-seg" role="group" aria-label={t('boites.affichage')}>
              <button type="button" aria-pressed={!open} onClick={() => setView('mosaic')}>{t('boites.mosaique')}</button>
              <button type="button" aria-pressed={open} onClick={() => { setView('book'); setPicked(null); }}>{t('boites.classeur_ouvert')}</button>
            </div>
          )}
          {!loose && !mobile && edit}
          {!loose && item.kind === 'binder' && <button type="button" className={open ? 'btn-primary' : 'btn-secondary'} onClick={onScan}>{t('boites.scanner_une_page')}</button>}
          {!loose && !open && <button type="button" className="btn-primary" onClick={onStore}>{t('boites.mettre_des_cartes')}</button>}
        </div>
      </header>

      {inside.length > 0 && !(open && !mobile) && (
        <div className="br-tools">
          {search}
          {!open && (picked ? (
            <>
              <select className="br-select" value="" disabled={!picked.size} aria-label={t('boites.deplacer_vers')} onChange={e => move(e.target.value === LOOSE ? null : e.target.value)}>
                <option value="" disabled>{t('boites.deplacer_n', { n: picked.size })}</option>
                {!loose && <option value={LOOSE}>{t('boites.hors_de_tout_rangement')}</option>}
                {boxes.items.filter(b => b.id !== box.id).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <button type="button" className="btn-ghost" onClick={() => setPicked(null)}>{t('collection.annuler')}</button>
            </>
          ) : (
            <>
              <select className="br-select" value={sort} onChange={e => setSort(e.target.value)} aria-label={t('collection.trier')}>
                <option value="v">{t('nav.valeur')}</option>
                <option value="num">{t('cartes.extension_et_numero')}</option>
              </select>
              <button type="button" className="btn-ghost" onClick={() => setPicked(new Set())}>{t('boites.selectionner')}</button>
            </>
          ))}
        </div>
      )}

      {open ? <OpenBinder box={box} pages={book.pages} single={mobile} found={found} onOpen={openCard} />
        : shown.length ? (
          <BoxMosaic tiles={shown} onOpen={openCard} picked={picked}
            onPick={id => setPicked(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; })} />
        ) : tiles.length ? <p className="bl-none">{t('boites.aucune_carte_trouvee')}</p>
          : <EmptyState icon={Package} title={t('echanges.rangement_vide')} hint={t('boites.vide_aide')} actionLabel={loose ? undefined : t('boites.mettre_des_cartes')} onAction={onStore} />}
    </div>
  );
}

/**
 * Les boîtes et classeurs, PC et téléphone (`mobile`) : l'étagère, le contenu d'un
 * rangement, l'ajout d'un classeur et l'ajout de cartes. `onOpen(id, list)` : fiche carte.
 */
export default function BoxRoom({ org, collection, onOpen, mobile = false, startBox = null }) {
  const { ask } = useDialog();
  const { boxes } = org;
  const { copies } = collection;
  const { prices } = usePrices();
  const [openId, setOpenId] = useState(() => takeRequest('box')?.id || startBox); // id d'une boîte, ou LOOSE
  const [selectedId, setSelectedId] = useState(null);
  const [startQuery, setStartQuery] = useState('');
  const [editor, setEditor] = useState(null); // null | { item } (item absent : création)
  const [storeId, setStoreId] = useState(null);
  const summary = useMemo(() => boxSummary(copies, boxes.items, prices), [copies, boxes.items, prices]);
  const byId = (id) => summary.items.find(i => i.box.id === id) || null;
  const item = openId === LOOSE ? { box: { id: LOOSE, name: t('boites.cartes_a_placer') }, kind: null, ...summary.unplaced } : byId(openId);
  const store = byId(storeId);

  const back = useCallback(() => { setOpenId(null); setStartQuery(''); }, []);
  useBackHandler(!!item, () => { back(); return true; });
  // recherche générale : ouvrir la boîte choisie
  useEffect(() => onRequest((r) => { if (r.kind === 'box') { takeRequest('box'); setOpenId(r.id); } }), []);

  const scan = (id) => {
    const b = boxes.byId.get(id);
    setPrefs({ gridBinder: true, ...(b?.pageRows > 0 && b?.pageCols > 0 ? { gridMode: 'fixed', gridRows: b.pageRows, gridCols: b.pageCols } : {}) });
    requestOpen({ kind: 'scanPage', id });
  };
  const saveBox = (fields) => {
    const b = boxes.save(editor.item ? { ...editor.item.box, ...fields } : { ...fields, note: '' });
    setSelectedId(b.id);
    setEditor(null);
  };
  const removeBox = async () => {
    const { box } = editor.item;
    if (!(await ask({ title: t('echanges.supprimer', { name: box.name }), message: t('echanges.ses_cartes_redeviennent_sans_emplacement'), confirmLabel: t('collection.supprimer'), destructive: true }))) return;
    collection.clearLocation('boxId', box.id);
    boxes.remove(box.id);
    setEditor(null);
    back();
  };
  // une carte glissée depuis « Cartes à placer » : tous ses exemplaires sans rangement
  const dropOn = (boxId) => (cardId) => {
    const ids = summary.unplaced.copies.filter(c => c.cardId === cardId).map(c => c.id);
    if (!ids.length) return;
    const undo = moveCopies(collection, copies, ids, boxId);
    offerUndo({ message: t('boites.exemplaire_s_range_s_dans', { n: ids.length, name: boxes.byId.get(boxId)?.name || '' }), run: undo });
    setSelectedId(boxId);
  };

  return (
    <div className={`boxroom ${mobile ? 'mob' : 'pc'}`}>
      {item ? (
        <Content key={item.box.id} item={item} boxes={boxes} copies={copies} collection={collection} prices={prices} mobile={mobile} startQuery={startQuery}
          onBack={back} onOpen={onOpen} onEdit={() => setEditor({ item })} onStore={() => setStoreId(item.box.id)} onScan={() => scan(item.box.id)} />
      ) : (
        <BoxLibrary summary={summary} copies={copies} selectedId={selectedId} onSelect={setSelectedId}
          onOpen={(id, q = '') => { setStartQuery(q); setOpenId(id); }} onEdit={b => setEditor({ item: byId(b.id) })} onStore={b => setStoreId(b.id)}
          onCreate={() => setEditor({})} onOpenUnplaced={() => setOpenId(LOOSE)} onDropCards={mobile ? null : dropOn} />
      )}
      {editor && <BoxEditor box={editor.item?.box} kind={editor.item?.kind || 'binder'} onSave={saveBox} onDelete={removeBox} onClose={() => setEditor(null)} />}
      {store && (
        <StoreCards box={store.box} kind={store.kind} count={store.n} copies={copies} collection={collection}
          onScan={() => { setStoreId(null); scan(store.box.id); }} onClose={() => setStoreId(null)} />
      )}
    </div>
  );
}
