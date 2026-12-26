import React, { useMemo, useRef, useState } from 'react';
import { Heart, Search, SearchX } from 'lucide-react';
import CardTile from '../../components/cards/CardTile.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import HexPortal from '../../components/common/HexPortal.jsx';
import { useDialog } from '../../components/common/Dialog.jsx';
import { BackButton, BoosterImage, BigButton } from '../../components/collection/CollectionParts.jsx';
import { allCards } from '../../lib/catalog.js';
import { compareCollector } from '../../lib/catalogOrder.js';
import { setProgress, nextMilestone, setArt } from '../../lib/collectionStats.js';
import { estimateText, stacksValue } from '../../lib/prices.js';
import { displayName } from '../../lib/cardLocale.js';
import { rarityIcon, domainIcon } from '../../lib/symbols.js';
import { DOMAIN_COLORS, rarityLabel, domainLabel } from '../../data/sampleCards.js';
import { thumbSrc } from '../../lib/nativeAssets.js';
import { motionOk } from '../../lib/motion.js';
import { offerUndo } from '../../lib/undo.js';
import QuestsView from '../../components/collection/quests/QuestsView.jsx';
import { questSets } from '../../lib/quests.js';
import { t } from '../../lib/i18n.js';

const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'showcase'];
const DOMAINS = ['fury', 'calm', 'mind', 'body', 'chaos', 'order'];
const num = (c) => String(c.collectorNumber || '').replace(/\/.*/, '');

function Bar({ icon, label, value, total, color = '#e8c973' }) {
  return (
    <div className="flex items-center gap-2 text-[12px]">
      <span className="w-5 h-5 flex items-center justify-center flex-shrink-0">{icon}</span>
      <span className="w-[74px] truncate text-rift-300">{label}</span>
      <span className="flex-1 h-1.5 bg-[#18263c]"><span className="block h-full" style={{ width: `${total ? (100 * value) / total : 0}%`, background: color }} /></span>
      <span className="w-14 text-right font-mono text-rift-400">{value}/{total}</span>
    </div>
  );
}

/** Set page « Atlas »: booster, milestone, bars, completion ribbon, filters and the grid with empty cells for what is missing. */
export default function CollectionSetPage({ code, scannedCards, ownedByCard, wishlist, prices, copies, initialTab = 'cards', onReceiveCards, onOpen, onOpenQuests, onBack }) {
  const [tab, setTab] = useState(initialTab); // cards | quests
  const { ask } = useDialog();
  const catalog = useMemo(() => allCards(), []);
  const cards = useMemo(() => catalog.filter(c => c.set === code).sort(compareCollector), [catalog, code]);
  const info = useMemo(() => setProgress(ownedByCard, cards)[0] || { code, name: code, owned: 0, total: 0, pct: 0, byRarity: {}, byDomain: {} }, [ownedByCard, cards, code]);
  const art = setArt(code, cards);
  const value = useMemo(() => (prices ? stacksValue(prices, scannedCards.filter(s => s.cardData.set === code)) : null), [prices, scannedCards, code]);
  const miles = nextMilestone(info.owned, info.total);
  const missingN = info.total - info.owned;
  const hasQuests = useMemo(() => questSets(catalog).some(s => s.code === code), [catalog, code]);

  const [seg, setSeg] = useState('all'); // all | owned | missing
  const [rars, setRars] = useState(() => new Set());
  const [doms, setDoms] = useState(() => new Set());
  const [q, setQ] = useState('');
  const [flash, setFlash] = useState(null);
  const [tip, setTip] = useState(null);
  const gridRef = useRef(null);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return cards.filter(c => {
      const has = ownedByCard.has(c.id);
      if (seg === 'owned' && !has) return false;
      if (seg === 'missing' && has) return false;
      if (rars.size && !rars.has(c.rarity)) return false;
      if (doms.size && !(c.domains?.length ? c.domains : [c.domain]).some(d => doms.has(d))) return false;
      if (t && !`${displayName(c)} ${displayName(c, 'English')} ${c.code || ''} ${num(c)}`.toLowerCase().includes(t)) return false;
      return true;
    });
  }, [cards, ownedByCard, seg, rars, doms, q]);
  const ids = useMemo(() => shown.map(c => c.id), [shown]);

  const toggle = (setter) => (v) => setter(s => { const n = new Set(s); if (n.has(v)) n.delete(v); else n.add(v); return n; });
  const goTo = (id) => {
    setSeg('all'); setRars(new Set()); setDoms(new Set()); setQ('');
    setTimeout(() => {
      const el = gridRef.current?.querySelector(`[data-cardid="${CSS.escape(id)}"]`);
      el?.scrollIntoView({ behavior: motionOk() ? 'smooth' : 'auto', block: 'center' });
      setFlash(id); setTimeout(() => setFlash(null), 1500);
    }, 30);
  };
  const wishMissing = async () => {
    const toAdd = cards.filter(c => !ownedByCard.has(c.id) && !wishlist.byCard.has(c.id));
    if (!toAdd.length) return;
    if (await ask({ title: t('collection.ajouter_aux_souhaits_2'), message: t('collection.carte_s_manquante_s_ajoutee_s', { n: toAdd.length }), confirmLabel: t('collection.ajouter') })) {
      toAdd.forEach(c => wishlist.setWanted(c.id, 1));
      offerUndo({ message: t('cartes.carte_ajoutee_aux_souhaits', { n: toAdd.length }), run: () => toAdd.forEach(c => wishlist.setWanted(c.id, 0)) });
    }
  };
  const onRibbonKey = (e, i) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); e.currentTarget.nextElementSibling?.focus(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.currentTarget.previousElementSibling?.focus(); }
    else if (e.key === 'Enter') goTo(cards[i].id);
  };

  const pill = (on) => `h-8 px-3 text-[13px] font-semibold border ${on ? 'border-gold-400 bg-gold-500/15 text-gold-400' : 'border-rift-600 text-rift-300 hover:border-gold-500/50'}`;
  const header = (
      <header className="relative overflow-hidden px-8 pt-16 pb-6">
        {art && <img src={thumbSrc(art.id)} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover opacity-[.14] blur-md scale-110 pointer-events-none" style={{ WebkitMask: 'linear-gradient(90deg, #000, transparent 85%)', mask: 'linear-gradient(90deg, #000, transparent 85%)' }} />}
        <div className="absolute top-4 left-8 z-10"><BackButton onClick={onBack} /></div>
        <div className="relative grid grid-cols-[150px_minmax(0,1fr)_170px_320px] gap-8 items-center">
          <div className="flex justify-center"><BoosterImage code={code} width={132} shine /></div>
          <div className="min-w-0">
            <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-gold-500">{t('collection.extension')} · {code}</p>
            <h1 className="font-display text-[42px] leading-tight font-bold text-rift-100">{info.name}</h1>
            <p className="mt-1 text-[14px] text-rift-300">
              {t('collection.set_cartes', { n: info.total })} · {t('collection.set_possedees', { n: info.owned })} · {t('collection.set_manquantes', { n: missingN })}
              {value?.priced > 0 && <> · <span className="text-state-ok">{estimateText(value)} {t('collection.de_valeur')}</span></>}
            </p>
            <p className="mt-2 text-[14px] font-semibold text-gold-400">
              {miles ? `⬢ ${t('collection.set_palier', { p: Math.round(miles.pct * 100), n: miles.missing })}` : `✦ ${t('collection.extension_complete')}`}
            </p>
          </div>
          <HexPortal pct={info.pct} art={art?.id} size={150} complete={info.pct >= 1}>
            <b className="font-display text-[38px] font-bold text-rift-100 leading-none">{Math.round(info.pct * 100)}%</b>
            <small className="text-[12px] text-rift-300 tracking-[0.1em] uppercase mt-1">{t('collection.complete')}</small>
          </HexPortal>
          <div className="space-y-1.5" aria-label={t('collection.set_par_rarete')}>
            {RARITIES.filter(r => info.byRarity[r]).map(r => (
              <Bar key={r} icon={rarityIcon(r) ? <img src={rarityIcon(r)} alt="" className="w-4 h-4 object-contain" /> : '◆'} label={rarityLabel(r)} value={info.byRarity[r][0]} total={info.byRarity[r][1]} />
            ))}
            <div className="h-1" />
            {DOMAINS.filter(d => info.byDomain[d]).map(d => (
              <Bar key={d} icon={domainIcon(d) ? <img src={domainIcon(d)} alt="" className="w-4 h-4" /> : '◆'} label={domainLabel(d)} value={info.byDomain[d][0]} total={info.byDomain[d][1]} color={DOMAIN_COLORS[d].hex} />
            ))}
          </div>
        </div>
        {hasQuests && (
          <div className="seg relative mt-6 w-[360px]" role="group" aria-label={t('collection.q_vue_extension')}>
            <button type="button" aria-pressed={tab === 'cards'} onClick={() => setTab('cards')}>{t('collection.q_onglet_cartes')}</button>
            <button type="button" aria-pressed={tab === 'quests'} onClick={() => setTab('quests')}>⬢ {t('collection.q_quetes')}</button>
          </div>
        )}
      </header>
  );

  if (tab === 'quests' && hasQuests) {
    return <QuestsView onReceive={onReceiveCards} lockedSet={code} header={header} scannedCards={scannedCards} copies={copies} ownedByCard={ownedByCard} wishlist={wishlist} prices={prices} onOpen={onOpen} onOpenAll={onOpenQuests} onBack={() => setTab('cards')} />;
  }
  return (
    <div className="flex-1 min-h-0 overflow-y-auto pb-16">
      {header}

      {/* Completion ribbon */}
      <div className="relative px-8">
        <div role="list" aria-label={t('collection.set_ruban')} className="relative h-7 flex bg-rift-800/60" onMouseLeave={() => setTip(null)}>
          {cards.map((c, i) => {
            const has = ownedByCard.has(c.id);
            const bg = has ? (c.rarity === 'showcase' ? 'linear-gradient(#fff, #b78cff)' : '#e8c973') : '#1b2b44';
            return (
              <button key={c.id} role="listitem" type="button" tabIndex={i === 0 ? 0 : -1} aria-label={`${num(c)} ${displayName(c)} ${has ? t('collection.possedee') : t('collection.manquante')}`}
                className="flex-1 min-w-0 border-r border-rift-900/60 hover:brightness-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
                style={{ background: bg }} onMouseEnter={() => setTip(i)} onFocus={() => setTip(i)} onClick={() => goTo(c.id)} onKeyDown={(e) => onRibbonKey(e, i)} />
            );
          })}
          {[0.25, 0.5, 0.75].map(p => <span key={p} className="absolute top-0 bottom-0 w-px bg-white/30 pointer-events-none" style={{ left: `${p * 100}%` }} aria-hidden="true" />)}
          {tip != null && cards[tip] && (
            <div className="absolute bottom-9 z-30 w-[150px] p-2 bg-rift-800 border border-gold-500/50 text-[12px] pointer-events-none" style={{ left: `clamp(0px, calc(${((tip + 0.5) / cards.length) * 100}% - 75px), calc(100% - 150px))` }}>
              <img src={thumbSrc(cards[tip].id)} alt="" className="w-full h-auto mb-1" />
              <p className="text-rift-100 truncate">{displayName(cards[tip])}</p>
              <p className="text-rift-400">#{num(cards[tip])} · {ownedByCard.has(cards[tip].id) ? t('collection.possedee') : t('collection.manquante')}</p>
            </div>
          )}
        </div>
      </div>

      {/* Sticky toolbar */}
      <div className="sticky top-0 z-20 mt-4 px-8 py-3 bg-rift-900/95 backdrop-blur border-b border-gold-500/20 flex items-center gap-3 flex-wrap">
        <div className="seg w-[360px]" role="group" aria-label={t('valeur.afficher')}>
          {[['all', t('collection.ch_toutes'), info.total], ['owned', t('cartes.possedees'), info.owned], ['missing', t('cartes.manquantes'), missingN]].map(([v, l, n]) => (
            <button key={v} type="button" aria-pressed={seg === v} onClick={() => setSeg(v)}>{l} <span className="opacity-70 font-normal">{n}</span></button>
          ))}
        </div>
        <div className="flex gap-1" role="group" aria-label={t('cartes.rarete')}>
          {RARITIES.filter(r => info.byRarity[r]).map(r => (
            <button key={r} type="button" aria-pressed={rars.has(r)} onClick={() => toggle(setRars)(r)} title={rarityLabel(r)} aria-label={rarityLabel(r)} className={`${pill(rars.has(r))} !px-2`}>
              {rarityIcon(r) ? <img src={rarityIcon(r)} alt="" className="w-4 h-4 object-contain" /> : rarityLabel(r)}
            </button>
          ))}
        </div>
        <div className="flex gap-1" role="group" aria-label={t('collection.domaines')}>
          {DOMAINS.filter(d => info.byDomain[d]).map(d => (
            <button key={d} type="button" aria-pressed={doms.has(d)} onClick={() => toggle(setDoms)(d)} title={domainLabel(d)} aria-label={domainLabel(d)} className={`${pill(doms.has(d))} !px-2`}>
              {domainIcon(d) ? <img src={domainIcon(d)} alt="" className={`w-4 h-4 ${doms.has(d) ? '' : 'opacity-60'}`} /> : domainLabel(d)}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 h-8 px-2.5 bg-rift-800 border border-rift-600 focus-within:border-gold-500/60 w-[240px]">
          <Search className="w-4 h-4 text-gold-500" aria-hidden="true" />
          <span className="sr-only">{t('matchs.chercher')}</span>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('collection.set_chercher', { name: info.name })} className="flex-1 min-w-0 bg-transparent text-[13px] text-rift-100 placeholder:text-rift-500 outline-none" />
        </label>
        {missingN > 0 && <BigButton onClick={wishMissing} className="ml-auto !h-8 !text-[13px]"><Heart className="w-3.5 h-3.5" aria-hidden="true" /> {t('collection.set_ajouter_manquantes', { n: missingN })}</BigButton>}
      </div>

      {/* Grid */}
      <div ref={gridRef} className="px-8 pt-5 grid gap-x-4 gap-y-5 justify-start" style={{ gridTemplateColumns: 'repeat(auto-fill, 124px)' }}>
        {shown.map(c => {
          const own = ownedByCard.get(c.id) || 0;
          return (
            <CardTile key={c.id} card={c} name={displayName(c)} owned={own} missing={!own} wished={wishlist.byCard.has(c.id)} width={124} flash={flash === c.id}
              caption={`#${num(c)}`} onOpen={(id) => onOpen(id, { list: ids })} onAdd={(id) => onOpen(id, { list: ids, forge: true })} onWish={(id) => wishlist.setWanted(id, wishlist.byCard.has(id) ? 0 : 1)} />
          );
        })}
        {!shown.length && <div className="col-span-full"><EmptyState icon={SearchX} title={t('collection.aucune_carte_ne_correspond')} /></div>}
      </div>
    </div>
  );
}
