import React, { useMemo, useRef, useState } from 'react';
import { Heart, Plus, ScanLine, Upload } from 'lucide-react';
import CardTile from '../../components/cards/CardTile.jsx';
import HexPortal from '../../components/common/HexPortal.jsx';
import useTilt from '../../components/common/useTilt.js';
import { useDialog } from '../../components/common/Dialog.jsx';
import { BigButton, ShelfPack, ProgressRing, Sparkline, Shelf, Medallion } from '../../components/collection/CollectionParts.jsx';
import { allCards, isBaseCard } from '../../lib/catalog.js';
import { compareCollector } from '../../lib/catalogOrder.js';
import { setProgress, masterpiece, collectionSummary, recentAdds, setArt, valueOnDay, lastDays } from '../../lib/collectionStats.js';
import { estimateText, unitPrice, priceRef, euro, valueHistory, stacksValue } from '../../lib/prices.js';
import { displayName } from '../../lib/cardLocale.js';
import { thumbSrc } from '../../lib/nativeAssets.js';
import { setColor, domainColor } from '../../lib/setColors.js';
import { t, locale } from '../../lib/i18n.js';
import { requestOpen } from '../../lib/navRequest.js';
import { MomentsButtons } from '../../components/moments/MomentsEntry.jsx';
import { parseCollectionCsv } from '../../lib/csvImport.js';

const nf = (n) => Math.round(n).toLocaleString(locale());
const DUST = Array.from({ length: 26 }, (_, i) => ({ left: 4 + ((i * 53) % 22), top: 55 + ((i * 37) % 45), dur: 4 + ((i * 29) % 50) / 10, delay: -((i * 31) % 80) / 10 }));

function Masterpiece({ card, price, onOpen }) {
  const tilt = useTilt(9);
  if (!card) return <div />;
  return (
    <div className="rf-masterpiece relative w-[205px]" data-cardid={card.id} style={{ '--dom': domainColor(card) }}>
      <div {...tilt} className="rf-holo rf-holo-on relative" style={{ boxShadow: '0 12px 40px rgba(0,0,0,.6), 0 0 36px rgba(200,170,110,.35)' }}>
        <button type="button" onClick={() => onOpen(card.id)} className="block w-full" aria-label={displayName(card)}>
          <img src={thumbSrc(card.id)} alt="" className="block w-full h-auto" draggable={false} />
        </button>
      </div>
      <p className="absolute -bottom-3 left-1/2 -translate-x-1/2 z-[4] whitespace-nowrap px-3 py-[3px] bg-gold-500 text-rift-900 text-[12px] font-bold uppercase tracking-[.12em] hex-cut-sm">
        ★ {t('collection.piece_maitresse')}{price != null ? ` · ${euro(price)}` : ''}
      </p>
    </div>
  );
}

/** Empty collection: three ways to add the first cards. */
function FirstCards({ onAddCopies }) {
  const { ask } = useDialog();
  const fileRef = useRef(null);
  const [error, setError] = useState(false);
  const importCsv = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(false);
    const { entries, unknown, copies } = parseCollectionCsv(await file.text());
    if (!entries.length) { setError(true); return; }
    const message = t('collection.carte_s_reconnue_s_ligne_s', { cards: t('collection.carte_reconnue', { n: copies }), lines: t('collection.ligne_ignoree', { n: unknown.length }) });
    if (!await ask({ title: t('nav.importer_un_csv'), message, confirmLabel: t('collection.ajouter') })) return;
    // onAddCopies takes at most 99 copies per call
    for (const { quantity, ...entry } of entries) {
      for (let left = quantity; left > 0; left -= 99) onAddCopies({ ...entry, quantity: Math.min(99, left), source: 'csv' });
    }
  };
  const go = (id) => requestOpen({ kind: 'page', id });
  return (
    <section className="px-10 py-8 text-center">
      <h2 className="font-display text-[20px] font-bold text-gold-400">{t('collection.ajoute_tes_premieres_cartes')}</h2>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-primary" onClick={() => go('scan')}><ScanLine className="w-4 h-4" aria-hidden="true" /> {t('collection.scanner_mes_cartes')}</button>
        {onAddCopies && <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}><Upload className="w-4 h-4" aria-hidden="true" /> {t('nav.importer_un_csv')}</button>}
        <button type="button" className="btn-secondary" onClick={() => go('cards')}><Plus className="w-4 h-4" aria-hidden="true" /> {t('collection.ajouter_une_carte')}</button>
      </div>
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={importCsv} />
      {error && <p role="status" className="mt-3 text-[14px] text-state-bad">{t('collection.aucune_carte_reconnue_dans_ce_fichier')}</p>}
    </section>
  );
}

/** « Salle du trésor »: masterpiece, medallions, set portals, value curve, then the shelves. */
export default function CollectionTreasure({ scannedCards, ownedByCard, copies, wishlist, prices, history, onOpen, onOpenSet, onOpenJournal, onOpenStats, onOpenQuests, onSearch, onAddCopies }) {
  const { ask } = useDialog();
  const catalog = useMemo(() => allCards(), []);
  const progress = useMemo(() => setProgress(ownedByCard, catalog), [ownedByCard, catalog]);
  const priceFor = (cd, s) => (prices ? unitPrice(prices, cd.id, !!s?.foil, priceRef(), !!s?.promo) : null);
  const master = useMemo(() => masterpiece(scannedCards, priceFor), [scannedCards, prices]); // eslint-disable-line react-hooks/exhaustive-deps
  const masterPrice = master && prices ? unitPrice(prices, master.id, false) ?? unitPrice(prices, master.id, true) : null;
  const pts = useMemo(() => lastDays(valueHistory(history), 30), [history]);
  const coverage = useMemo(() => (prices ? stacksValue(prices, scannedCards) : null), [prices, scannedCards]);
  const value = coverage?.priced ? coverage.value : null;
  const summary = useMemo(() => collectionSummary(scannedCards, {
    catalogSize: catalog.length, value, copies,
    valueAt: pts.length ? (t) => valueOnDay(pts, t) : null,
  }), [scannedCards, catalog, value, copies, pts]);
  const nSets = progress.filter(s => s.owned > 0).length;
  const byId = useMemo(() => new Map(catalog.map(c => [c.id, c])), [catalog]);

  const recentIds = useMemo(() => {
    const seen = new Set(); const out = [];
    for (const d of recentAdds(copies, { days: 30 })) for (const c of d.cards) if (!seen.has(c.cardId) && byId.has(c.cardId)) { seen.add(c.cardId); out.push(c.cardId); }
    return out.slice(0, 40);
  }, [copies, byId]);

  const missingToWish = async () => {
    const toAdd = catalog.filter(c => isBaseCard(c) && !ownedByCard.has(c.id) && !wishlist.byCard.has(c.id));
    if (!toAdd.length) return;
    if (await ask({ title: t('collection.ajouter_aux_souhaits_2'), message: t('collection.carte_s_manquante_s_ajoutee_s_2', { n: toAdd.length }), confirmLabel: t('collection.ajouter') })) toAdd.forEach(c => wishlist.setWanted(c.id, 1));
  };

  const shelfOf = (code) => catalog.filter(c => c.set === code && ownedByCard.has(c.id)).sort(compareCollector);
  const tileProps = (list) => ({
    onOpen: (id) => onOpen(id, { list }), onAdd: (id) => onOpen(id, { list, forge: true }), onWish: (id) => wishlist.setWanted(id, wishlist.byCard.has(id) ? 0 : 1),
  });

  const started = progress.filter(s => s.owned > 0);
  const petites = started.filter(s => s.owned < 8);
  // une seule petite extension garde sa rangée normale
  const grandes = petites.length > 1 ? started.filter(s => s.owned >= 8) : started;
  const petitesIds = petites.flatMap(s => shelfOf(s.code)).map(c => c.id);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pb-16">
      {/* Hero */}
      <div className="rf-hero relative grid grid-cols-[205px_minmax(0,1fr)_360px] gap-10 pt-[34px] pr-[34px] pb-[30px] pl-10 min-h-[420px] items-center border-b border-gold-500/15">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ background: 'radial-gradient(420px 300px at 22% 55%, #e8c97333, transparent 70%), radial-gradient(600px 260px at 80% 0, #3a8fd922, transparent 70%)' }} />
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
          {DUST.map((d, i) => <i key={i} className="rf-dust absolute rounded-full bg-gold-400" style={{ left: `${d.left}%`, top: `${d.top}%`, width: 3, height: 3, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s` }} />)}
        </div>
        <Masterpiece card={master} price={masterPrice} onOpen={(id) => onOpen(id, { list: [id] })} />
        <div className="relative z-[1] min-w-0">
          <p className="rf-eyebrow text-[12px] uppercase tracking-[0.2em] text-gold-400">{t('collection.ta_collection')}</p>
          <h1 className="rf-foil font-display text-[34px] tracking-[.03em] font-bold text-rift-100 mt-1 mb-0.5">{t('collection.cartes_extensions', { n: nf(summary.total), s: t('collection.extension_2', { n: nSets }) })}</h1>
          <p className="mt-2 text-[14px] text-rift-300">
            {summary.addedWeek > 0 && t('collection.exemplaires_ajoutes_cette_semaine', { n: summary.addedWeek })}
            {!coverage?.unpriced && summary.valueSinceMonday != null && summary.valueSinceMonday !== 0 && <>{summary.addedWeek > 0 && ' · '}<span className={summary.valueSinceMonday > 0 ? 'text-state-ok' : 'text-state-bad'}>{t('collection.variation_de_la_valeur_totale_depuis', { v: `${summary.valueSinceMonday > 0 ? '+' : '−'}${euro(Math.abs(summary.valueSinceMonday))}` })}</span><span className="block text-[12px] text-rift-500">{t('collection.cette_variation_peut_inclure_des_ajouts')}</span></>}
          </p>
          <div className="mt-5 flex gap-4 flex-wrap">
            <Medallion value={nf(summary.total)} label={t('nav.cartes')} />
            <Medallion value={nf(summary.different)} label={t('collection.differentes')} />
            <Medallion value={estimateText(coverage)} label={t('nav.valeur')} green />
            <Medallion value={`${Math.round(summary.pct * 100)}%`} label={t('collection.complete_2')} />
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <BigButton className="rf-cta" onClick={onOpenQuests}>⬢ {t('collection.q_quetes')} →</BigButton>
            <MomentsButtons />
          </div>
        </div>
        <div className="relative z-[1] min-w-0 self-stretch flex flex-col justify-between gap-[14px]">
          <div className="flex items-center">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.15em] text-rift-500 mr-auto">{t('collection.extensions')}</h2>
            {onOpenStats && <button type="button" onClick={onOpenStats} className="min-h-[28px] px-1 text-[12px] font-semibold text-gold-400 hover:underline mr-3">{t('nav.statistiques')}</button>}
            <button type="button" onClick={missingToWish} className="min-h-[28px] px-1 text-[12px] font-semibold text-[#ff8ab8] hover:underline flex items-center gap-1"><Heart className="w-3.5 h-3.5" aria-hidden="true" /> {t('collection.manquantes_souhaits')}</button>
          </div>
          <div className="flex flex-col items-center gap-2 -mx-4">
            {[progress.slice(0, 3), progress.slice(3, 6)].map((row, ri) => (
            <div key={ri} className="flex gap-[10px]">
            {row.map(s => {
              const missing = s.total - s.owned;
              return (
                <div key={s.code} className="group relative w-[100px] flex flex-col items-center gap-[3px]">
                  <HexPortal pct={s.pct} art={setArt(s.code, catalog)?.id} size={84} complete={s.pct >= 1} onClick={() => onOpenSet(s.code)} color={setColor(s.code)}
                    title={t('collection.manquantes', { name: s.name, owned: s.owned, total: s.total, missing })}>
                    <b className="font-display text-[19px] font-bold text-rift-100 leading-none">{Math.round(s.pct * 100)}%</b>
                    <small className="text-[12px] text-rift-300 mt-0.5">{s.owned}/{s.total}</small>
                  </HexPortal>
                  <b className={`rf-setname text-[12px] font-semibold whitespace-nowrap ${s.pct >= 1 ? 'text-gold-400' : 'text-rift-300'}`} style={{ '--sc': setColor(s.code) }}>{s.name}</b>
                  <div className="absolute bottom-[calc(100%+4px)] left-1/2 -translate-x-1/2 z-10 px-2.5 py-1.5 bg-rift-800 border border-gold-500/40 text-[12px] whitespace-nowrap text-rift-300 opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity" aria-hidden="true">
                    {s.pct >= 1 ? <em className="not-italic text-gold-400">✦ {t('collection.extension_complete')}</em> : <><em className="not-italic text-gold-400">{t('meta.manquantes_3', { n: missing })}</em> · ♥ {t('collection.ajouter_aux_souhaits_3')}</>}
                  </div>
                </div>
              );
            })}
            </div>
          ))}
          </div>
          {pts.length > 1 && (
            <div className="rf-glass-in rf-spark pt-1">
              <p className="text-[12px] font-bold uppercase tracking-[0.15em] text-rift-500 mb-1">{t('nav.valeur')} · 30 {t('collection.j')}</p>
              <Sparkline points={pts} width={340} height={44} />
              <p className="text-[12px] text-state-ok mt-0.5">{euro(pts[0].v)} → {euro(pts.at(-1).v)}</p>
            </div>
          )}
        </div>
      </div>

      {scannedCards.length === 0 && <FirstCards onAddCopies={onAddCopies} />}

      {/* Shelves */}
      {recentIds.length > 0 && (
        <Shelf title={t('collection.derniers_ajouts')} meta={t('collection.cette_semaine_2', { n: summary.addedWeek })} onSeeAll={onOpenJournal}
          lead={<span className="w-[60px] h-[60px] grid place-items-center text-[20px] text-state-ok flex-shrink-0" aria-hidden="true">✦</span>}>
          {recentIds.map(id => <CardTile key={id} card={byId.get(id)} name={displayName(byId.get(id))} width={118} {...tileProps(recentIds)} />)}
        </Shelf>
      )}
      {grandes.map(s => {
        const list = shelfOf(s.code);
        const ids = list.map(c => c.id);
        return (
          <Shelf key={s.code} title={s.name} meta={`${s.owned} / ${s.total}`} onSeeAll={() => onOpenSet(s.code)}
            lead={<><ProgressRing pct={s.pct} size={60} /><ShelfPack code={s.code} /></>}>
            {list.slice(0, 80).map(c => <CardTile key={c.id} card={c} name={displayName(c)} owned={ownedByCard.get(c.id)} width={118} foil={false} {...tileProps(ids)} />)}
          </Shelf>
        );
      })}
      {petites.length > 1 && (
        <Shelf title={t('collection.extensions_commencees')} meta={t('collection.extension_2', { n: petites.length })}>
          {petites.flatMap(s => shelfOf(s.code)).map(c => <CardTile key={c.id} card={c} name={displayName(c)} owned={ownedByCard.get(c.id)} width={118} foil={false} {...tileProps(petitesIds)} />)}
        </Shelf>
      )}
    </div>
  );
}
