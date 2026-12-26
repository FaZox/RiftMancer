import React, { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { BackButton, BoosterImage } from '../CollectionParts.jsx';
import QuestDetail from './QuestDetail.jsx';
import QuestOrders from './QuestOrders.jsx';
import QuestBudget from './QuestBudget.jsx';
import QuestPath from './QuestPath.jsx';
import { QuestArt, QuestPoster, totalPair } from './QuestParts.jsx';
import { BudgetBar, FreeQuestSheet, PickCardSheet } from './QuestForms.jsx';
import { allCards } from '../../../lib/catalog.js';
import { displayName, getLocalizedName } from '../../../lib/cardLocale.js';
import { hasFinishPrice, priceChange, unitPrice } from '../../../lib/prices.js';
import { motionOk } from '../../../lib/motion.js';
import { useBackHandler } from '../../../lib/backButton.js';
import { offerUndo } from '../../../lib/undo.js';
import { t } from '../../../lib/i18n.js';
import {
  budgetLeft, budgetPlan, championQuests, champions, deals, forCards, freeQuest, illustratorQuest, illustrators, keptOrders, listQuest, loadQuestPrefs, orderedThisMonth, orderKeys, ownedTotals, pendingOrders,
  purchasePlan, questCovers, questSets, questState, questTotal, saveQuestPrefs, setQuests, spentThisMonth,
} from '../../../lib/quests.js';

function Section({ id, title, hint = null, children, pair = false }) {
  return (
    <section className="mt-9 scroll-mt-4" aria-label={title} id={id}>
      <h2 className="font-display text-[20px] font-bold text-rift-100">{title}</h2>
      {hint && <p className="text-[13px] text-rift-400">{hint}</p>}
      <div className={`qz-wall ${pair ? 'pair' : ''}`}>{children}</div>
    </section>
  );
}

const selectCls = 'h-11 px-3 bg-rift-800 border border-rift-600 text-[14px] text-rift-100 w-full';

/**
 * « Quêtes » : goals to start or go further in a collection (PC and phone, `mobile`). One set at a time for the path,
 * the types and the finishes; champion, illustrator, trophy and free quests beside. The budget applies to
 * every quest: what to buy first, and how far it goes. `lockedSet`: « Quêtes » tab of a set page, with that set only,
 * under the page's own `header`; `onOpenAll` opens the full view. Choices are kept on this device (lib/quests.js).
 */
export default function QuestsView({ mobile = false, initialSet = null, lockedSet = null, header = null, onOpenAll = null, scannedCards, copies, ownedByCard, wishlist, prices, onOpen, onReceive, onBack }) {
  const catalog = useMemo(() => allCards(), []);
  const [prefs, setPrefs] = useState(() => { const p = loadQuestPrefs(); return initialSet ? { ...p, set: initialSet } : p; });
  const patch = (p) => setPrefs(cur => ({ ...cur, ...p }));
  useEffect(() => { saveQuestPrefs(prefs); }, [prefs]);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null); // 'trophy' | { free }
  useBackHandler(mobile && !!openId, () => setOpenId(null));

  const ownedFoil = useMemo(() => {
    const m = new Map();
    for (const s of scannedCards) if (s.foil) m.set(s.cardData.id, (m.get(s.cardData.id) || 0) + s.quantity);
    return m;
  }, [scannedCards]);
  const tools = useMemo(() => {
    const marketOf = (c, foil = false) => (prices ? unitPrice(prices, c.id, foil) : null);
    const priceOf = (c, foil = false) => { const p = marketOf(c, foil); return p == null ? null : Math.max(p, prefs.floor); };
    const orders = pendingOrders(prefs.orders, { owned: ownedByCard, ownedFoil });
    return { priceOf, marketOf, orders, ctx: { owned: ownedByCard, ownedFoil, priceOf, ordered: orderKeys(orders) }, hasFoil: (c) => !prices || hasFinishPrice(prices, c.id, true) };
  }, [prices, ownedByCard, ownedFoil, prefs.floor, prefs.orders]);
  const spent = spentThisMonth(copies) + orderedThisMonth(prefs.orders, copies);
  const purse = budgetLeft(prefs, copies); // postage included
  const budget = forCards(purse, prefs.shipping);

  // Sets: overall completion now and with everything the budget finishes, counted as on their own pages
  const totals = useMemo(() => ownedTotals(catalog, ownedByCard), [catalog, ownedByCard]);
  const sets = useMemo(() => {
    const list = questSets(catalog).map(s => {
      const g = setQuests(s.cards, tools);
      const plan = budgetPlan(g.path, [...g.types, ...g.finishes], tools.ctx, budget, prefs.maxCards);
      const { owned, total } = totals.sets.get(s.code);
      const coming = s.cards.filter(c => !((ownedByCard.get(c.id) || 0) > 0) && (tools.ctx.ordered.has(c.id) || tools.ctx.ordered.has(`${c.id}|foil`))).length;
      return { ...s, plan, from: owned / total, to: (owned + coming + plan.buy.length) / total };
    });
    const best = Math.max(0, ...list.map(s => s.to - s.from));
    return list.map(s => ({ ...s, best: best > 0 && s.to - s.from === best }));
  }, [catalog, tools, budget, prefs.maxCards, ownedByCard, totals]);
  const set = sets.find(s => s.code === (lockedSet || prefs.set)) || sets.find(s => s.best) || sets[0];

  const champs = useMemo(() => champions(catalog), [catalog]);
  const artists = useMemo(() => illustrators(catalog), [catalog]);

  const setCards = set?.cards;
  const groups = useMemo(() => {
    const own = setCards ? setQuests(setCards, tools) : { path: [], types: [], finishes: [] };
    const inSet = (q) => q.items.length > 0 && (!lockedSet || q.items.every(i => i.card.set === lockedSet));
    return {
      ...own,
      champion: lockedSet ? [] : championQuests(catalog, prefs.champion, tools.priceOf),
      artist: lockedSet ? [] : [illustratorQuest(catalog, prefs.artist)].filter(Boolean),
      trophy: prefs.trophy ? [listQuest('trophy', t('collection.q_carte_trophee'), [prefs.trophy], catalog)].filter(inSet) : [],
      free: prefs.free.filter(f => !lockedSet || f.sets?.includes(lockedSet)).map(f => freeQuest(catalog, f, { hasFoil: tools.hasFoil, extra: (c) => ({ nameFr: getLocalizedName(c, 'French') }) })),
    };
  }, [setCards, catalog, tools, lockedSet, prefs.champion, prefs.artist, prefs.trophy, prefs.free]);
  // First of all: everything the budget finishes together in this set
  const plan = set?.plan;
  const planQuest = useMemo(() => (plan?.buy.length ? listQuest('budget', t('collection.q_plan_titre'), plan.buy.map(m => m.card.id), catalog) : null), [plan, catalog]);
  const all = [...Object.values(groups).flat(), ...(planQuest ? [planQuest] : [])];
  const falls = useMemo(() => (prices && setCards ? deals(setCards, { owned: ownedByCard, priceOf: tools.marketOf, changeOf: (c) => priceChange(prices, c.id, 7) }) : []), [prices, setCards, ownedByCard, tools]);

  const covers = useMemo(() => questCovers(Object.values(groups).flat(), set?.code), [groups, set?.code]);
  const totalOf = (q, state) => (q.id === 'budget' ? (set.to > set.from ? set : null) : questTotal(q, state, totals, ownedByCard));
  const view = (q) => { const state = questState(q, tools.ctx); return { quest: q, state, total: totalOf(q, state), plan: purchasePlan(state, q.id === 'trophy' ? null : budget, prefs.maxCards), cover: covers.get(q.id) }; };
  const card = (q, { big = false, medal = null } = {}) => <QuestPoster key={q.id} {...view(q)} big={big} medal={medal} onOpen={() => setOpenId(q.id)} />;
  // The big painting: the quest closest to its end, else the legends
  const typeViews = groups.types.map(view);
  const near = typeViews.filter(v => !v.state.done && v.state.pct > 0).sort((a, b) => b.state.pct - a.state.pct)[0] || typeViews.find(v => !v.state.done) || typeViews[0];
  const heroArt = covers.get('legends') || covers.get('start');

  const removeFree = (def) => {
    setOpenId(null);
    setPrefs(p => ({ ...p, free: p.free.filter(f => f.id !== def.id) }));
    offerUndo({ message: t('collection.q_quete_supprimee', { name: def.name }), run: () => setPrefs(p => ({ ...p, free: [...p.free, def] })) });
  };
  const saveFree = (def) => {
    setPrefs(p => ({ ...p, free: p.free.some(f => f.id === def.id) ? p.free.map(f => (f.id === def.id ? def : f)) : [...p.free, def] }));
    setForm(null); setOpenId(`free:${def.id}`);
  };

  // Orders: marked by the user, received ones join the collection (which takes them off the list)
  const order = (buy, foil) => {
    const at = Date.now(); const before = prefs.orders;
    patch({ orders: [...keptOrders(prefs.orders, tools.ctx), ...buy.map(m => ({ id: m.card.id, foil, price: m.price || 0, at }))] });
    offerUndo({ message: t('collection.q_commandees_message', { n: buy.length }), run: () => patch({ orders: before }) });
    if (openId === 'budget') setOpenId(null);
  };
  const cancelOrder = (o) => {
    const before = prefs.orders;
    patch({ orders: before.filter(x => !(x.id === o.id && x.foil === o.foil)) });
    offerUndo({ message: t('collection.q_commande_annulee'), run: () => patch({ orders: before }) });
  };
  const byId = useMemo(() => new Map(catalog.map(c => [c.id, c])), [catalog]);
  const onWay = tools.orders.map(o => ({ ...o, card: byId.get(o.id) })).filter(o => o.card);

  const opened = openId === 'orders' ? (onWay.length ? { orders: onWay } : undefined) : openId === 'deals' ? { deals: falls } : all.find(q => q.id === openId);
  const freeDef = openId?.startsWith('free:') ? prefs.free.find(f => `free:${f.id}` === openId) : null;
  const wide = mobile ? 'px-[14px] pb-6' : 'px-8 pb-16';

  const forms = (
    <>
      {form === 'trophy' && <PickCardSheet catalog={catalog} priceOf={tools.marketOf} onClose={() => setForm(null)} onPick={(id) => { patch({ trophy: id }); setForm(null); setOpenId('trophy'); }} />}
      {form?.free && <FreeQuestSheet initial={form.free} sets={sets} catalog={catalog} hasFoil={tools.hasFoil} onClose={() => setForm(null)} onSave={saveFree} />}
    </>
  );

  const detail = () => {
    if (opened.orders) {
      return (
        <div className="flex-1 min-h-0 overflow-y-auto" key={openId}>
          <div className={`qz ${mobile ? 'tel' : ''} ${wide} pt-4`}>
            <QuestOrders mobile={mobile} orders={onWay} onReceive={(list) => onReceive(list.map(o => ({ cardId: o.id, foil: o.foil })))} onCancel={cancelOrder} onOpen={onOpen} onBack={() => setOpenId(null)} />
          </div>
        </div>
      );
    }
    const q = opened.deals ? null : opened;
    const actions = freeDef ? (
      <>
        <button type="button" className="btn-secondary" onClick={() => setForm({ free: freeDef })}>{t('collection.q_modifier')}</button>
        <button type="button" className="btn-ghost" onClick={() => removeFree(freeDef)}>{t('collection.q_supprimer')}</button>
      </>
    ) : openId === 'trophy' ? (
      <button type="button" className="btn-secondary" onClick={() => setForm('trophy')}>{t('collection.q_changer_de_carte')}</button>
    ) : null;
    return (
      <div className="flex-1 min-h-0 overflow-y-auto" key={openId}>
        <div className={`qz ${mobile ? 'tel' : ''} ${wide} pt-4`}>
          <QuestDetail mobile={mobile} cover={q ? covers.get(q.id) || heroArt : falls[0]?.card} quest={q} total={q ? totalOf(q, questState(q, tools.ctx)) : null} falls={opened.deals} state={q ? questState(q, tools.ctx) : null} budget={budget} max={prefs.maxCards} floor={prefs.floor} onOrder={order} wishlist={wishlist} prices={prices} ownedByCard={ownedByCard}
            subtitle={['trophy', 'champion', 'championLuxe', 'artist'].includes(openId) || freeDef ? null : set?.name}
            monthly={prefs.monthly ? forCards(prefs.budget, prefs.shipping) : null}
            budgetBar={openId === 'budget' ? null : <BudgetBar prefs={prefs} patch={patch} mobile={mobile} spent={spent} />} actions={actions} onOpen={onOpen} onBack={() => setOpenId(null)} />
        </div>
      </div>
    );
  };

  // The list stays mounted behind an opened quest (scroll position kept)
  return (
    <>
    {opened && detail()}
    <div className={opened ? 'hidden' : 'flex-1 min-h-0 overflow-y-auto'}>
      {header || (mobile
        ? <div className="mh"><button type="button" className="bk" onClick={onBack} aria-label={t('collection.retour')}>‹</button><h2>{t('collection.q_quetes')}</h2></div>
        : <div className="px-8 pt-4"><BackButton onClick={onBack} /></div>)}
      <div className={`qz ${mobile ? 'tel' : ''}`}>
      <div className="qz-hero">
        {heroArt && <div className="qz-sky" aria-hidden="true" key={heroArt.id}><QuestArt card={heroArt} large /></div>}
        {!lockedSet && <>
        <h1 className={`font-display font-bold text-rift-100 ${mobile ? 'text-[26px]' : 'text-[40px]'}`}>{t('collection.q_parcours', { name: set?.name || '' })}</h1>
        <p className="mt-1 mb-4 text-[14px] text-rift-200">{t('collection.q_intro')}</p>
        {/* Extension : avancée de chacune avec le budget */}
        <div role="group" aria-label={t('collection.extension')} className={`mt-5 flex gap-3 ${mobile ? 'overflow-x-auto pb-1' : 'flex-wrap'}`}>
          {sets.map(s => (
            <button key={s.code} type="button" aria-pressed={s.code === set?.code} onClick={() => patch({ set: s.code })}
              className={`flex-shrink-0 flex items-center gap-3 p-2.5 pr-4 min-h-[72px] border text-left ${s.code === set?.code ? 'border-gold-400 bg-gold-500/15' : 'border-rift-600 bg-rift-800 hover:border-gold-500/50'}`}>
              <BoosterImage code={s.code} width={34} tilt={false} />
              <span>
                <b className="block text-[14px] text-rift-100">{s.name}</b>
                <span className="block text-[13px] text-rift-300">{totalPair(s).avant}{s.to > s.from && <span className="text-gold-400"> → {totalPair(s).apres}</span>}</span>
                {s.best && budget != null && <span className="block text-[12px] text-state-ok">{t('collection.q_avance_le_plus')}</span>}
              </span>
            </button>
          ))}
        </div>
        </>}

        {plan && <QuestBudget mobile={mobile} plan={plan} budget={purse} covers={covers} total={planQuest && totalOf(planQuest, null)} orders={onWay.length} noPrices={!prices}
          bar={<BudgetBar prefs={prefs} patch={patch} mobile={mobile} spent={spent} />} onOpenQuest={setOpenId} />}

        <QuestPath mobile={mobile} steps={groups.path.map(view)} prestige={groups.finishes.map(view)} onOpenQuest={setOpenId}
          onPrestige={() => document.getElementById('qz-prestige')?.scrollIntoView({ behavior: motionOk() ? 'smooth' : 'auto' })} />
      </div>

      <div className={wide}>
        <Section title={t('collection.q_galerie', { name: set?.name || '' })} hint={t('collection.q_galerie_aide')}>
          {near && card(near.quest, { big: true })}
          {groups.types.filter(q => q.id !== near?.quest.id).map(q => card(q))}
        </Section>
        {groups.finishes.length > 0 && <Section id="qz-prestige" title={`💎 ${t('collection.q_prestige')}`} hint={t('collection.q_prestige_aide')}>{groups.finishes.map(q => card(q))}</Section>}

        <div className={mobile ? '' : 'grid grid-cols-2 gap-x-10'}>
        {!lockedSet && <Section pair title={t('collection.q_mon_champion')} hint={t('collection.q_toutes_extensions')}>
          <label className="block self-start"><span className="sr-only">{t('collection.q_choisir_un_champion')}</span>
            <select className={selectCls} value={prefs.champion || ''} onChange={e => patch({ champion: e.target.value || null })}>
              <option value="">{t('collection.q_choisir_un_champion')}</option>
              {champs.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </label>
          {groups.champion.map(q => card(q))}
        </Section>}
        {!lockedSet && artists.length > 0 && (
          <Section pair title={t('collection.q_par_illustrateur')} hint={t('collection.q_toutes_extensions')}>
            <label className="block self-start"><span className="sr-only">{t('collection.q_choisir_un_illustrateur')}</span>
              <select className={selectCls} value={prefs.artist || ''} onChange={e => patch({ artist: e.target.value || null })}>
                <option value="">{t('collection.q_choisir_un_illustrateur')}</option>
                {artists.map(a => <option key={a.name} value={a.name}>{a.name} ({a.n})</option>)}
              </select>
            </label>
            {groups.artist.map(q => card(q))}
          </Section>
        )}

        <Section pair title={t('collection.q_bonnes_affaires')} hint={t('collection.q_bonnes_affaires_aide', { name: set?.name || '' })}>
          {falls.length ? (
            <button type="button" onClick={() => setOpenId('deals')} className="qz-po">
              <span className="ly"><QuestArt card={falls[0].card} /></span>
              <span className="tx">
                <b className="block font-display text-[15px] leading-tight text-rift-100">{t('collection.q_cartes_en_baisse', { n: falls.length })}</b>
                <span className="block mt-0.5 text-[12px] text-rift-300">{falls.slice(0, 3).map(f => displayName(f.card)).join(' · ')}</span>
              </span>
            </button>
          ) : <p className="text-[13px] text-rift-400">{t('collection.q_aucune_baisse')}</p>}
        </Section>

        {/* Only one trophy for the whole collection: chosen in the full view */}
        {(!lockedSet || groups.trophy.length > 0) && <Section pair title={t('collection.q_carte_trophee')} hint={t('collection.q_trophee_aide')}>
          {groups.trophy.length ? groups.trophy.map(q => card({ ...q, title: displayName(q.items[0].card) }, { medal: '🏆' }))
            : <button type="button" className="btn-secondary justify-self-start" onClick={() => setForm('trophy')}><Plus className="w-4 h-4" aria-hidden="true" /> {t('collection.q_choisir_une_carte')}</button>}
        </Section>}

        <Section pair title={t('collection.q_quetes_libres')} hint={t('collection.q_libre_aide')}>
          {groups.free.map(q => card(q))}
          <button type="button" className="btn-secondary justify-self-start self-start" onClick={() => setForm({ free: { id: null, name: '', sets: set ? [set.code] : [], d: [], t: [], r: [], text: '', foil: false, baseOnly: true } })}>
            <Plus className="w-4 h-4" aria-hidden="true" /> {t('collection.q_nouvelle_quete')}
          </button>
        </Section>
        </div>
        {onOpenAll && <button type="button" className={`btn-secondary mt-9 ${mobile ? 'w-full !min-h-[44px]' : ''}`} onClick={onOpenAll}>{t('collection.q_toutes_les_quetes')} →</button>}
      </div>
      </div>
    </div>
    {forms}
    </>
  );
}
