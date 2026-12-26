import React, { useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Plus } from 'lucide-react';
import { motionOk } from '../../lib/motion.js';
import useRecords from '../../hooks/useRecords.js';
import { usePrices } from '../../lib/prices.js';
import { useSealedCatalog, sealedLangGroups, productInLang } from '../../lib/sealedCatalog.js';
import { normalizeSealed, migrateSealed, exitOne, openSourceLabel, sealedUnitValue } from '../../lib/sealed.js';
import { vaultSummary, screenModel, entryShown, sortEntries, adjustQtyRecord, adjustPreorder, receivePreorder, toggleWanted, productRecord } from '../../lib/sealedVault.js';
import { t } from '../../lib/i18n.js';
import { offerUndo } from '../../lib/undo.js';
import SealedPanel from './SealedPanel.jsx';
import MessagerBand from './MessagerBand.jsx';
import SealedChapter from './SealedChapter.jsx';
import { setName, groupName, typeName, groupColor, typeColor, setTint } from './sealedLabels.js';
import SealedForm from './SealedForm.jsx';
import SealedCodex from './SealedCodex.jsx';
import ExitsHistory from './ExitsHistory.jsx';
import BreakSealSheet from './BreakSealSheet.jsx';
import { groupKey } from '../../lib/cardsBrowser.js';
import { useBackHandler } from '../../lib/backButton.js';

/** L'élément qui défile autour de `el` (la page des scellés elle-même ou un parent). */
const scrollerOf = (el) => { for (let n = el; n; n = n.parentElement) if (/auto|scroll/.test(getComputedStyle(n).overflowY)) return n; return null; };

const LOOSE = '__loose__';
const VIEW_KEY = 'rm-sealed-view';
const readView = () => { try { return localStorage.getItem(VIEW_KEY) === 'type' ? 'type' : 'ext'; } catch { return 'ext'; } };

/**
 * Page des produits scellés (écran A PC, écran D téléphone avec `mobile`).
 * Props : onOpenScan(item, label) (« Briser le sceau » = ancien « Ouvrir »), notify, onOpenProduct(idProduct) (fiche, lot D ;
 * sans elle, le nom d'un produit ouvre le formulaire de modification), onOpenCard(cardId, liste) (fiche d'une carte d'un deck).
 */
export default function SealedVault({ onOpenScan, notify, onOpenProduct, onOpenCard, mobile = false, scannedCards = [], wishlist = null }) {
  const { items, save, remove } = useRecords('sealed');
  const { items: exits, save: saveExit, remove: removeExit } = useRecords('sealed_exits');
  const { prices } = usePrices();
  const { catalog } = useSealedCatalog();
  const [mode, setMode] = useState('all');
  const [sort, setSort] = useState('set');
  const [query, setQuery] = useState('');
  const [view, setViewState] = useState(readView);
  const [typeSet, setTypeSet] = useState({});
  const setView = (v) => { setViewState(v); setPicked(null); try { localStorage.setItem(VIEW_KEY, v); } catch { /* stockage indisponible */ } };
  const [form, setForm] = useState(null); // { initial, quick } | null
  const [picked, setPicked] = useState(null);
  const [breaking, setBreaking] = useState(null); // ligne `sealed` dont on brise le sceau
  const [codex, setCodex] = useState(null); // idProduct de la fiche ouverte
  useBackHandler(!!codex, () => setCodex(null));
  // Une fiche s'ouvre en haut ; au retour, la liste reprend où elle en était.
  const rootRef = useRef(null);
  const listTop = useRef(0);
  const openCodex = useCallback((id) => { listTop.current = scrollerOf(rootRef.current)?.scrollTop || 0; setCodex(id); }, []);
  useLayoutEffect(() => { const s = scrollerOf(rootRef.current); if (s) s.scrollTop = codex ? 0 : listTop.current; }, [codex]);
  const ownedCounts = useMemo(() => {
    const m = new Map();
    for (const s of scannedCards) if (s.cardData) m.set(groupKey(s.cardData), (m.get(groupKey(s.cardData)) || 0) + (s.quantity || 0));
    return m;
  }, [scannedCards]);

  // Migration douce : rattache au catalogue les produits saisis avant le catalogue.
  useEffect(() => { for (const rec of migrateSealed(items, catalog)) save(rec); }, [items, catalog, save]);

  const model = useMemo(() => screenModel(catalog, items, prices, { mode, query, typeSet }), [catalog, items, prices, mode, query, typeSet]);
  const totals = useMemo(() => vaultSummary(catalog, items, prices, Date.now(), 30), [catalog, items, prices]);
  const summary = { value: totals.totals.value, change: totals.change, products: model.ownedLines, refs: model.refs, total: model.total };
  const loose = useMemo(() => model.loose.map(s => ({
    id: `item:${s.id}`, loose: true, lines: [s], qty: s.status === 'preorder' ? 0 : s.qty | 0, pre: s.status === 'preorder' ? s.qty | 0 : 0, owned: true,
    unit: sealedUnitValue(s, prices), change: null, wanted: !!s.wanted,
    product: { kind: s.kind, set: s.set, name: s.name, nameFr: null, badges: [] },
  })), [model.loose, prices]);
  const looseShown = useMemo(() => loose.filter(e => entryShown(e, mode, query)), [loose, mode, query]);

  const edit = useCallback((e) => {
    if (e.id && !e.loose) { if (onOpenProduct) onOpenProduct(e.id); else openCodex(e.id); return; }
    const line = e.lines.find(l => !l.wanted) || e.lines[0];
    setForm({ initial: line || productRecord(e.product, e.id) });
  }, [onOpenProduct, openCodex]);
  const onQty = (e, d) => {
    const rec = e.loose
      ? (d > 0 ? { ...e.lines[0], qty: Math.min(9999, (e.lines[0].qty | 0) + 1) } : (e.lines[0].qty > 0 ? { ...e.lines[0], qty: e.lines[0].qty - 1 } : null))
      : adjustQtyRecord(e.lines, d, e.product, e.id);
    if (rec) save(rec);
  };
  const removeWithUndo = (id, message) => {
    const rec = items.find(s => s.id === id);
    remove(id);
    if (rec) offerUndo({ message, run: () => save(rec) });
  };
  const removeExitWithUndo = (x) => { removeExit(x.id); offerUndo({ message: t('collection.ex_retiree', { name: x.name }), run: () => saveExit(x) }); };
  const onWant = (e) => {
    const r = toggleWanted(e.lines, e.product, e.id);
    if (r.save) save(r.save);
    else if (r.remove) removeWithUndo(r.remove, t('collection.retiree_des_souhaits', { nom: e.product.nameFr || e.product.name }));
  };
  // « Je l'ai » : le formulaire s'ouvre sur le prix payé, sans lui le gain n'est jamais calculé.
  const onOwn = (e) => { const r = adjustQtyRecord(e.lines, 1, e.product, e.id); if (r) setForm({ initial: r, quick: true }); };
  const onPreorder = (e, d) => {
    const r = adjustPreorder(e.lines, d, e.product, e.id);
    if (r?.save) save(r.save);
    else if (r?.remove) removeWithUndo(r.remove, t('collection.ch_pre_annulee', { name: e.product.nameFr || e.product.name }));
  };
  const onReceive = (e) => {
    const before = e.lines.filter(l => l.status === 'preorder');
    for (const rec of receivePreorder(e.lines)) save(rec);
    offerUndo({ message: t('collection.ch_pre_en_stock', { name: e.product.nameFr || e.product.name }), run: () => before.forEach(l => save(l)) });
  };
  const onBreak = (e) => {
    const line = e.lines.filter(l => l.status !== 'preorder' && l.qty > 0).sort((x, y) => y.qty - x.qty)[0];
    if (line) setBreaking(line);
  };
  const confirmBreak = (opts) => {
    const line = breaking;
    const r = exitOne(line, opts);
    if (!r) { setBreaking(null); return; }
    save(r.item);
    const exit = saveExit(r.exit);
    setBreaking(null);
    offerUndo({ message: t('collection.bk_sorti', { name: line.name }), run: () => { save(line); removeExit(exit.id); } });
    if (opts.scan) onOpenScan?.(r.item, openSourceLabel(line));
  };
  const sheet = breaking && (
    <BreakSealSheet item={breaking} index={Math.max(1, items.filter(s => !s.deleted && s.cmProductId === breaking.cmProductId).findIndex(s => s.id === breaking.id) + 1)}
      onClose={() => setBreaking(null)} onConfirm={confirmBreak} />
  );
  const handlers = { onQty, onWant, onOwn, onPreorder, onReceive, onBreak, onOpenProduct: edit };

  // Chapitres de la vue courante : { key, id, kicker, title, color, ...groupe }
  const chapters = useMemo(() => {
    const rep = (g) => (g.all.find(e => e.product.tcgId) || g.all.find(e => e.product.kind === 'booster' || e.product.kind === 'display') || g.all[0])?.id;
    const mk = (g, extra) => ({ ...g, ...extra, rep: extra.rep ?? rep(g), id: `sx-${extra.key}` });
    if (view === 'type') {
      return model.types.map(g => mk(g, { key: g.key, kicker: t('collection.ch_kick_type'), title: typeName(g.key), color: typeColor(g.key), onFilter: (f) => setTypeSet(s => ({ ...s, [g.key]: f })), filter: typeSet[g.key] || '' }));
    }
    return [
      ...model.sets.map(g => mk(g, { key: g.key, kicker: t('collection.ch_kick_ext', { code: g.key }), title: setName(g.key), color: setTint(g.key), set: g.key })),
      ...model.outs.map(g => mk(g, { key: g.key, kicker: t('collection.ch_kick_hors'), title: groupName(g.key), color: groupColor(g.key) })),
      ...model.legacy.map(g => mk(g, { key: g.key, kicker: t('collection.ch_kick_ancien'), title: groupName(g.key), color: groupColor(g.key) })),
    ];
  }, [model, view, typeSet]);
  const visible = chapters.filter(c => (c.sections ? c.sections.length : c.products.length) > 0);
  const portal = (c) => ({ soon: c.soon, key: c.key, label: c.title, color: c.color, rep: c.rep, set: c.set, owned: c.owned, total: c.total, pct: c.pct, emblem: c.key.length <= 3 ? c.key : undefined });
  const groups = useMemo(() => (view === 'type'
    ? [{ key: 'types', label: t('collection.ch_types'), portals: chapters.map(portal) }]
    : [
      { key: 'sets', label: t('collection.ch_extensions'), portals: chapters.filter(c => c.set).map(portal) },
      { key: 'outs', label: t('collection.ch_hors_extension'), portals: chapters.filter(c => model.outs.some(o => o.key === c.key)).map(portal) },
      { key: 'legacy', label: t('collection.ch_anciennes'), portals: chapters.filter(c => model.legacy.some(o => o.key === c.key)).map(portal) },
    ]), [chapters, view, model]);
  const keys = [...visible.map(c => c.key), ...(looseShown.length ? [LOOSE] : [])];
  const sel = picked && keys.includes(picked) ? picked : (keys[0] || null);
  // Un tri ou un filtre « Souhaits » / « Précommandes » mélange les extensions : une seule liste à plat.
  const flat = mode !== 'exits' && (sort !== 'set' || mode === 'wanted' || mode === 'preorder');
  const flatList = flat ? sortEntries([...visible.flatMap(c => c.sections ? c.sections.flatMap(s => s.products) : c.products), ...looseShown], sort) : [];
  const select = (key) => {
    setPicked(key);
    if (flat || mode === 'exits') { flushSync(() => { setSort('set'); if (mode !== 'owned') setMode('all'); }); }
    if (!mobile) document.getElementById(`sx-${key}`)?.scrollIntoView({ behavior: motionOk() ? 'smooth' : 'auto', block: 'start' });
  };
  const shown = mobile ? visible.filter(c => c.key === sel) : visible;
  const showLoose = looseShown.length > 0 && (!mobile || sel === LOOSE);

  const submit = (raw) => {
    const rec = raw.cmProductId ? { ...raw, cmProductId: Number(productInLang(catalog, raw.cmProductId, raw.lang)) } : raw; // le prix suit la langue choisie
    save(rec); setForm(null); notify?.(t('collection.enregistrer'));
  };
  const del = () => { removeWithUndo(form.initial.id, t('collection.produit_supprime')); setForm(null); };

  const codexProduct = codex ? catalog[codex] : null;
  const langs = useMemo(() => sealedLangGroups(catalog), [catalog]);
  const codexVariants = codex ? (langs.variantsOf[codex] || []) : [];
  const codexIds = new Set([String(codex), ...codexVariants.map(x => String(x.id))]);
  const codexLines = codex ? items.filter(s => !s.deleted && codexIds.has(String(s.cmProductId))) : [];
  const codexEntry = { id: codex, product: codexProduct, lines: codexLines };
  const setTarget = (value) => {
    const targetPrice = normalizeSealed({ targetPrice: value }).targetPrice;
    const line = codexLines.find(l => !l.wanted) || codexLines[0];
    if (line) save({ ...line, targetPrice });
    else if (targetPrice) save(productRecord(codexProduct, codex, { qty: 0, wanted: true, targetPrice }));
  };

  if (codexProduct) {
    return (
      <div ref={rootRef} className={`vault${mobile ? ' is-mobile' : ''}`}>
        {form && <SealedForm key={form.initial?.id || 'new'} catalog={catalog} initial={form.initial} onSave={submit} onCancel={() => setForm(null)} quick={form.quick} onDelete={form.initial?.id && !form.quick ? del : undefined} />}
        <SealedCodex key={codex} id={codex} product={codexProduct} variants={codexVariants} lines={codexLines} prices={prices} ownedCounts={ownedCounts} wishlist={wishlist} onOpenCard={onOpenCard}
          onBack={() => setCodex(null)} onAdd={(pid) => setForm({ initial: productRecord(catalog[pid] || codexProduct, pid), quick: true })} onEdit={(l, quick) => setForm({ initial: l, quick })}
          onWant={() => onWant(codexEntry)} onPreorder={() => onPreorder(codexEntry, 1)}
          onBreak={(l) => setBreaking(l)} onTarget={setTarget} />
        {sheet}
      </div>
    );
  }

  return (
    <div ref={rootRef} className={`vault${mobile ? ' is-mobile' : ''}`}>
      <SealedPanel summary={summary} view={view} onView={setView} groups={groups.map(g => ({ ...g, portals: g.portals.filter(p => p.total > 0) })).filter(g => g.portals.length)} sel={sel} onSelect={select} mobile={mobile} />
      <MessagerBand items={items} prices={prices} catalog={catalog} />
      <div className="vault-bar">
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('collection.ch_rechercher')} aria-label={t('collection.ch_rechercher')} />
        <div className="vault-seg" role="group" aria-label={t('collection.ch_vue')}>
          {[['all', t('collection.ch_tout')], ['owned', t('collection.ch_possedes')], ['wanted', t('collection.ch_souhaits')], ['preorder', t('collection.ch_precommandes')], ['exits', t('collection.ch_historique')]]
            .map(([k, label]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>{label}</button>)}
        </div>
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label={t('collection.ch_trier')}>
          <option value="set">{t('collection.ch_tri_defaut')}</option>
          <option value="price-desc">{t('collection.ch_tri_prix_desc')}</option>
          <option value="price-asc">{t('collection.ch_tri_prix_asc')}</option>
          <option value="change">{t('collection.ch_tri_variation')}</option>
          <option value="name">{t('collection.ch_tri_nom')}</option>
        </select>
        <button type="button" className="vault-add" aria-label={t('collection.ajouter_un_produit_scelle')} onClick={() => setForm({ initial: null })}><Plus size={16} aria-hidden="true" /><span className="lbl">{t('collection.ajouter_un_produit_scelle')}</span></button>
      </div>
      {form && <SealedForm key={form.initial?.id || 'new'} catalog={catalog} initial={form.initial} onSave={submit} onCancel={() => setForm(null)} quick={form.quick} onDelete={form.initial?.id && !form.quick ? del : undefined} />}
      {sheet}
      <main className="vault-main">
        {mode === 'exits' && <ExitsHistory exits={exits} query={query} onRemove={removeExitWithUndo} />}
        {flat && flatList.length > 0 && <SealedChapter id="sx-flat" kicker="" title={t('collection.ch_n_produits', { n: flatList.length })} color="rgb(var(--p-gold-400))" products={flatList} {...handlers} />}
        {!flat && mode !== 'exits' && shown.map(({ key, ...c }) => <SealedChapter key={key} {...c} {...handlers} />)}
        {!flat && mode !== 'exits' && showLoose && <SealedChapter loose id={`sx-${LOOSE}`} kicker="" title={t('collection.ch_hors_catalogue')} color="rgb(var(--p-slate-400))" products={looseShown} {...handlers} />}
        {mode !== 'exits' && (flat ? !flatList.length : !shown.length && !showLoose) && <div className="vault-empty">{t('collection.ch_aucun_resultat')}</div>}
      </main>
    </div>
  );
}
